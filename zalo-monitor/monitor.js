const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
require('dotenv').config();

const { ClaudeBridge } = require('./claude-bridge');
const { SelfCoder } = require('./self-coder');
const { ConversationWatcher } = require('./conversation-watcher');
const { CommandHandler } = require('./command-handler');

const DATA_DIR = path.resolve(process.env.BROWSER_DATA_DIR || './browser-data');
const OWNER_NAME = process.env.OWNER_ZALO_NAME || '';
const BOT_MODE = process.env.BOT_MODE || 'both';
const MONITOR_INTERVAL = (parseInt(process.env.MONITOR_INTERVAL_MIN) || 5) * 60 * 1000;
const HISTORY_FILE = './chat-history.json';
const LOG_FILE = './monitor-log.json';
const VERBOSE = process.argv.includes('--verbose');

let sheetsTools = null;
try {
  const SA_PATH = process.env.GOOGLE_SERVICE_ACCOUNT || './secrets/service_account.json';
  const TASK_QUEUE_ID = process.env.TASK_QUEUE_SHEET_ID || '';
  if (fs.existsSync(SA_PATH)) {
    const { SheetsClient, SHEET_IDS } = require('../zalo-claude-bot/sheets-client');
    const sheetsClient = new SheetsClient(SA_PATH, TASK_QUEUE_ID);
    const { TOOL_DEFINITIONS, executeTools } = require('../zalo-claude-bot/tools');
    sheetsTools = TOOL_DEFINITIONS.map(t => ({
      ...t,
      _handler: async (input) => {
        const result = await executeTools(t.name, input, sheetsClient);
        return JSON.parse(result);
      },
    }));
    console.log('[Sheets] Tools loaded from zalo-claude-bot');
  }
} catch (e) {
  console.log('[Sheets] Không load được:', e.message);
}

class ZaloMonitor {
  constructor() {
    this.bridge = new ClaudeBridge();
    this.selfCoder = new SelfCoder(this.bridge);
    this.watcher = new ConversationWatcher(this.bridge);
    this.commander = new CommandHandler(this.bridge, this.selfCoder, this.watcher, sheetsTools);

    this.browser = null;
    this.page = null;
    this.processedMessages = new Set();
    this.running = true;
    this.lastMonitorScan = 0;
    this.log = this._loadLog();
  }

  async start() {
    console.log('╔══════════════════════════════════════════╗');
    console.log('║   ZALO MONITOR v2.0 - TCR IT Agent       ║');
    console.log('║   Mode:', BOT_MODE.padEnd(33), '║');
    console.log('╚══════════════════════════════════════════╝\n');

    this.browser = await chromium.launchPersistentContext(DATA_DIR, {
      headless: true,
      viewport: { width: 1280, height: 800 },
      args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-gpu'],
    });

    this.page = this.browser.pages()[0] || await this.browser.newPage();

    console.log('[Monitor] Mở Zalo Web...');
    await this.page.goto('https://chat.zalo.me/', { waitUntil: 'networkidle', timeout: 60000 });

    try {
      await this.page.waitForSelector('[data-id]', { timeout: 30000 });
      console.log('[Monitor] Đã đăng nhập Zalo Web ✓');
    } catch {
      console.error('[Monitor] Chưa đăng nhập. Chạy: npm run login');
      await this.browser.close();
      process.exit(1);
    }

    console.log('[Monitor] Bắt đầu giám sát...\n');
    this._poll();
  }

  async _poll() {
    while (this.running) {
      try {
        if (['command', 'both'].includes(BOT_MODE)) {
          await this._checkOwnerMessages();
        }

        if (['monitor', 'both'].includes(BOT_MODE)) {
          const now = Date.now();
          if (now - this.lastMonitorScan > MONITOR_INTERVAL) {
            await this._monitorScan();
            this.lastMonitorScan = now;
          }
        }
      } catch (e) {
        console.error('[Monitor] Lỗi poll:', e.message);
        if (VERBOSE) console.error(e.stack);
        await this._reconnect();
      }
      await this._sleep(3000);
    }
  }

  async _checkOwnerMessages() {
    const unread = await this.page.evaluate(() => {
      const results = [];
      for (const c of document.querySelectorAll('[data-id]')) {
        const badge = c.querySelector('.conv-badge, [class*="badge"], [class*="unread"]');
        if (badge && badge.textContent.trim()) {
          const name = c.querySelector('[class*="truncate"], [class*="name"], .conv-name-text');
          results.push({
            id: c.getAttribute('data-id'),
            name: name ? name.textContent.trim() : '',
            unread: parseInt(badge.textContent.trim()) || 0,
          });
        }
      }
      return results;
    });

    for (const conv of unread) {
      if (OWNER_NAME && !conv.name.includes(OWNER_NAME)) continue;
      if (conv.unread > 0) {
        await this._handleOwnerConversation(conv);
      }
    }
  }

  async _handleOwnerConversation(conv) {
    console.log(`[CEO] Tin nhắn từ: ${conv.name}`);

    const convElement = await this.page.$(`[data-id="${conv.id}"]`);
    if (!convElement) return;
    await convElement.click();
    await this._sleep(1500);

    const messages = await this.page.evaluate(() => {
      const msgs = document.querySelectorAll('[data-id][class*="msg"], [class*="message-view"], [id*="msg"]');
      const results = [];
      for (const m of msgs) {
        const text = m.querySelector('[class*="content"], [class*="text"], .message-content');
        const isOwn = m.classList.contains('me') ||
          m.querySelector('[class*="my-msg"], [class*="self"]') !== null ||
          m.closest('[class*="me"]') !== null;
        if (text && text.textContent.trim() && !isOwn) {
          results.push({
            id: m.getAttribute('data-id') || m.id || text.textContent.slice(0, 20),
            text: text.textContent.trim(),
          });
        }
      }
      return results.slice(-3);
    });

    const newMessages = messages.filter(m => !this.processedMessages.has(m.id));
    if (newMessages.length === 0) return;

    for (const msg of newMessages) {
      this.processedMessages.add(msg.id);
      console.log(`[CEO] → "${msg.text}"`);

      const { reply, classification } = await this.commander.handle(msg.text);
      console.log(`[Bot] ← "${reply.slice(0, 100)}${reply.length > 100 ? '...' : ''}"`);

      this._logEntry({
        type: 'command',
        from: conv.name,
        message: msg.text,
        classification,
        reply: reply.slice(0, 500),
      });

      await this._sendReply(reply);
    }
  }

  async _monitorScan() {
    if (VERBOSE) console.log('[Monitor] Scanning conversations...');

    const result = await this.watcher.scanConversations(this.page);

    if (result.alerts.length > 0) {
      console.log(`[Monitor] ${result.alerts.length} cảnh báo mới`);
      for (const a of result.alerts) {
        console.log(`  ⚠️  [${a.type}] ${a.conversation}: ${a.preview || a.keyword || `${a.count} tin nhắn`}`);
      }

      this._logEntry({
        type: 'monitor_scan',
        conversations: result.conversations,
        alerts: result.alerts,
      });
    } else if (VERBOSE) {
      console.log(`[Monitor] ${result.conversations} cuộc trò chuyện, không có cảnh báo`);
    }
  }

  async _sendReply(text) {
    const chunks = this._splitMessage(text);
    for (const chunk of chunks) {
      const input = await this.page.$('[data-id="composer"] [contenteditable], [class*="input-message"] [contenteditable], #input_message, [contenteditable="true"]');
      if (!input) {
        console.error('[Bot] Không tìm thấy ô nhập tin nhắn');
        return;
      }
      await input.click();
      await this.page.keyboard.type(chunk, { delay: 10 });
      await this._sleep(300);
      await this.page.keyboard.press('Enter');
      await this._sleep(500);
    }
  }

  _splitMessage(text, maxLen = 500) {
    if (text.length <= maxLen) return [text];
    const chunks = [];
    const lines = text.split('\n');
    let current = '';
    for (const line of lines) {
      if ((current + '\n' + line).length > maxLen && current) {
        chunks.push(current.trim());
        current = line;
      } else {
        current += (current ? '\n' : '') + line;
      }
    }
    if (current.trim()) chunks.push(current.trim());
    return chunks;
  }

  async _reconnect() {
    console.log('[Monitor] Reconnecting...');
    try {
      await this.page.reload({ waitUntil: 'networkidle', timeout: 30000 });
      await this.page.waitForSelector('[data-id]', { timeout: 15000 });
      console.log('[Monitor] Reconnected ✓');
    } catch {
      console.log('[Monitor] Thử lại sau 30s...');
      await this._sleep(30000);
    }
  }

  _logEntry(entry) {
    entry.timestamp = new Date().toISOString();
    this.log.push(entry);
    if (this.log.length > 500) this.log = this.log.slice(-500);
    try {
      fs.writeFileSync(LOG_FILE, JSON.stringify(this.log.slice(-100), null, 2));
    } catch {}
  }

  _loadLog() {
    try {
      if (fs.existsSync(LOG_FILE)) return JSON.parse(fs.readFileSync(LOG_FILE, 'utf8'));
    } catch {}
    return [];
  }

  _sleep(ms) {
    return new Promise(r => setTimeout(r, ms));
  }

  async stop() {
    this.running = false;
    if (this.browser) await this.browser.close();
    console.log('\n[Monitor] Đã dừng.');
  }
}

const monitor = new ZaloMonitor();
process.on('SIGINT', () => monitor.stop());
process.on('SIGTERM', () => monitor.stop());

monitor.start().catch(e => {
  console.error('[Monitor] Fatal:', e);
  process.exit(1);
});
