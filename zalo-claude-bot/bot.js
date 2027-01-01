const { chromium } = require('playwright');
const Anthropic = require('@anthropic-ai/sdk');
const path = require('path');
const fs = require('fs');
require('dotenv').config();

const DATA_DIR = path.resolve(process.env.BROWSER_DATA_DIR || './browser-data');
const OWNER_NAME = process.env.OWNER_ZALO_NAME || '';
const CLAUDE_MODEL = process.env.CLAUDE_MODEL || 'claude-sonnet-4-20250514';
const HISTORY_FILE = './chat-history.json';

const SYSTEM_PROMPT = `Bạn là trợ lý CEO của TCR Holdings - tập đoàn phân phối mỹ phẩm, nước hoa.
CEO: Nguyễn Văn Đồng (anh Đồng). Giao tiếp: anh = CEO, em = bạn.
Trả lời ngắn gọn, đúng trọng tâm, bằng tiếng Việt.

Hệ thống công ty TCR:
- TCR Distributing (phân phối chính)
- Saka Beauty, Aura Link, RooCare (phân phối)
- TTC (thương mại), TTC-FRA (XNK)
- TCR Holdings (holding), ASTRID (brand)

Thương hiệu: Armaf, Hetras, Marvis, Vagisil, Dr.Althea, Deoklear, Dermedic, Proraso, Larive, DMD, Astrid, Manhae, Etiaxil, EL Ganso

Quy tắc:
- LUÔN loại trừ "Kho hàng hóa" và "Kho hàng gửi bán" khỏi tính toán tồn kho
- Khoản vay trung hạn cá nhân (38.61 tỷ) KHÔNG tính vào tổng dư nợ công ty
- Trả lời ngắn, phù hợp với nhắn tin Zalo (không quá dài)
- Nếu cần tra dữ liệu chi tiết, nói anh mở Claude app để em xử lý`;

class ZaloClaudeBot {
  constructor() {
    this.claude = new Anthropic();
    this.browser = null;
    this.page = null;
    this.processedMessages = new Set();
    this.chatHistory = this.loadHistory();
    this.running = true;
  }

  loadHistory() {
    try {
      if (fs.existsSync(HISTORY_FILE)) {
        const data = JSON.parse(fs.readFileSync(HISTORY_FILE, 'utf8'));
        if (data.messages && data.messages.length > 40) {
          data.messages = data.messages.slice(-40);
        }
        return data.messages || [];
      }
    } catch {}
    return [];
  }

  saveHistory() {
    try {
      fs.writeFileSync(HISTORY_FILE, JSON.stringify({ messages: this.chatHistory.slice(-40) }, null, 2));
    } catch {}
  }

  async start() {
    console.log('[Bot] Khởi động Zalo-Claude Bot...');

    this.browser = await chromium.launchPersistentContext(DATA_DIR, {
      headless: true,
      viewport: { width: 1280, height: 800 },
      args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-gpu'],
    });

    this.page = this.browser.pages()[0] || await this.browser.newPage();

    console.log('[Bot] Mở Zalo Web...');
    await this.page.goto('https://chat.zalo.me/', { waitUntil: 'networkidle', timeout: 60000 });

    try {
      await this.page.waitForSelector('[data-id]', { timeout: 30000 });
      console.log('[Bot] ✅ Đã đăng nhập Zalo Web');
    } catch {
      console.error('[Bot] ❌ Chưa đăng nhập. Chạy: npm run login');
      await this.browser.close();
      process.exit(1);
    }

    console.log('[Bot] Bắt đầu theo dõi tin nhắn...');
    this.pollMessages();
  }

  async pollMessages() {
    while (this.running) {
      try {
        await this.checkNewMessages();
      } catch (e) {
        console.error('[Bot] Lỗi poll:', e.message);
        await this.reconnect();
      }
      await this.sleep(3000);
    }
  }

  async checkNewMessages() {
    const unread = await this.page.evaluate(() => {
      const convos = document.querySelectorAll('[data-id]');
      const results = [];
      for (const c of convos) {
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
        await this.handleConversation(conv);
      }
    }
  }

  async handleConversation(conv) {
    console.log(`[Bot] Tin nhắn mới từ: ${conv.name}`);

    const convElement = await this.page.$(`[data-id="${conv.id}"]`);
    if (!convElement) return;
    await convElement.click();
    await this.sleep(1500);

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
      console.log(`[Bot] Nhận: "${msg.text}"`);

      const reply = await this.askClaude(msg.text);
      console.log(`[Bot] Trả lời: "${reply.slice(0, 100)}..."`);

      await this.sendZaloMessage(reply);
    }
  }

  async askClaude(userMessage) {
    this.chatHistory.push({ role: 'user', content: userMessage });

    try {
      const response = await this.claude.messages.create({
        model: CLAUDE_MODEL,
        max_tokens: 1024,
        system: SYSTEM_PROMPT,
        messages: this.chatHistory.slice(-20),
      });

      const reply = response.content[0].text;
      this.chatHistory.push({ role: 'assistant', content: reply });
      this.saveHistory();
      return reply;
    } catch (e) {
      console.error('[Claude] Lỗi API:', e.message);
      return 'Em gặp lỗi kết nối Claude. Anh thử lại sau nhé.';
    }
  }

  async sendZaloMessage(text) {
    const chunks = this.splitMessage(text);
    for (const chunk of chunks) {
      const input = await this.page.$('[data-id="composer"] [contenteditable], [class*="input-message"] [contenteditable], #input_message, [contenteditable="true"]');
      if (!input) {
        console.error('[Bot] Không tìm thấy ô nhập tin nhắn');
        return;
      }
      await input.click();
      await this.page.keyboard.type(chunk, { delay: 10 });
      await this.sleep(300);
      await this.page.keyboard.press('Enter');
      await this.sleep(500);
    }
  }

  splitMessage(text, maxLen = 500) {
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

  async reconnect() {
    console.log('[Bot] Đang reconnect...');
    try {
      await this.page.reload({ waitUntil: 'networkidle', timeout: 30000 });
      await this.page.waitForSelector('[data-id]', { timeout: 15000 });
      console.log('[Bot] ✅ Reconnect thành công');
    } catch {
      console.log('[Bot] Thử lại sau 30s...');
      await this.sleep(30000);
    }
  }

  sleep(ms) {
    return new Promise(r => setTimeout(r, ms));
  }

  async stop() {
    this.running = false;
    if (this.browser) await this.browser.close();
    console.log('[Bot] Đã dừng.');
  }
}

const bot = new ZaloClaudeBot();

process.on('SIGINT', () => bot.stop());
process.on('SIGTERM', () => bot.stop());

bot.start().catch(e => {
  console.error('[Bot] Fatal:', e);
  process.exit(1);
});
