const { chromium } = require('playwright');
const Anthropic = require('@anthropic-ai/sdk');
const path = require('path');
const fs = require('fs');
require('dotenv').config();

const { SheetsClient } = require('./sheets-client');
const { TOOL_DEFINITIONS, executeTools } = require('./tools');

const DATA_DIR = path.resolve(process.env.BROWSER_DATA_DIR || './browser-data');
const OWNER_NAME = process.env.OWNER_ZALO_NAME || '';
const CLAUDE_MODEL = process.env.CLAUDE_MODEL || 'claude-sonnet-4-20250514';
const HISTORY_FILE = './chat-history.json';
const SERVICE_ACCOUNT_PATH = process.env.GOOGLE_SERVICE_ACCOUNT || './secrets/service_account.json';
const TASK_QUEUE_SHEET_ID = process.env.TASK_QUEUE_SHEET_ID || '';

const SYSTEM_PROMPT = `Bạn là trợ lý CEO của TCR Holdings - tập đoàn phân phối mỹ phẩm, nước hoa.
CEO: Nguyễn Văn Đồng (anh Đồng). Giao tiếp: anh = CEO, em = bạn.
Trả lời ngắn gọn, đúng trọng tâm, bằng tiếng Việt. Giữ tin nhắn ngắn phù hợp Zalo.

Hệ thống công ty TCR:
| Mã | Công ty | Vai trò |
|---|---|---|
| TCR-DIST | CT CP TCR Distributing | Phân phối chính |
| SAKA | CT TNHH PP Saka Beauty | Phân phối |
| AURA | CT TNHH TM & DV Aura Link | Phân phối |
| ROOCARE | CT TNHH PP RooCare | Phân phối |
| TTC | CT TNHH PT TM & DV TTC | Thương mại |
| TTC-FRA | CT TNHH XNK & DV TTC-FRA | XNK |
| HOLDINGS | CT CP TĐ TCR Holdings | Holding |
| ASTRID | ASTRID - Công ty RooCare | Brand |

Thương hiệu: Armaf, Hetras, Marvis, Vagisil, Dr.Althea, Deoklear, Dermedic, Proraso, Larive, DMD, Astrid, Manhae, Etiaxil, EL Ganso

Quy tắc QUAN TRỌNG:
- LUÔN loại trừ "Kho hàng hóa" và "Kho hàng gửi bán" khỏi tính toán tồn kho
- Khoản vay trung hạn cá nhân (38.61 tỷ) KHÔNG tính vào tổng dư nợ công ty
- Khi anh hỏi về số liệu tài chính, hãy dùng tools để đọc dữ liệu real-time từ Google Sheets
- Nếu cần xử lý phức tạp (gửi email, truy vấn ERP, tạo báo cáo), dùng tool queue_task
- Giữ tin nhắn ngắn gọn, chia nhỏ nếu dài
- Số tiền format: X.XX tỷ hoặc X triệu`;

class ZaloClaudeBot {
  constructor() {
    this.claude = new Anthropic();
    this.browser = null;
    this.page = null;
    this.processedMessages = new Set();
    this.chatHistory = this.loadHistory();
    this.running = true;
    this.sheets = null;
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

  async initSheets() {
    if (fs.existsSync(SERVICE_ACCOUNT_PATH)) {
      try {
        this.sheets = new SheetsClient(SERVICE_ACCOUNT_PATH, TASK_QUEUE_SHEET_ID);
        await this.sheets.init();
        console.log('[Sheets] Google Sheets connected');
      } catch (e) {
        console.error('[Sheets] Loi ket noi:', e.message);
        this.sheets = null;
      }
    } else {
      console.log('[Sheets] Khong tim thay service_account.json - chay khong co Sheets');
    }
  }

  async start() {
    console.log('[Bot] Khoi dong Zalo-Claude Bot v2...');

    await this.initSheets();

    this.browser = await chromium.launchPersistentContext(DATA_DIR, {
      headless: true,
      viewport: { width: 1280, height: 800 },
      args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-gpu'],
    });

    this.page = this.browser.pages()[0] || await this.browser.newPage();

    console.log('[Bot] Mo Zalo Web...');
    await this.page.goto('https://chat.zalo.me/', { waitUntil: 'networkidle', timeout: 60000 });

    try {
      await this.page.waitForSelector('[data-id]', { timeout: 30000 });
      console.log('[Bot] Da dang nhap Zalo Web');
    } catch {
      console.error('[Bot] Chua dang nhap. Chay: npm run login');
      await this.browser.close();
      process.exit(1);
    }

    console.log('[Bot] Bat dau theo doi tin nhan...');
    this.pollMessages();
  }

  async pollMessages() {
    while (this.running) {
      try {
        await this.checkNewMessages();
      } catch (e) {
        console.error('[Bot] Loi poll:', e.message);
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
    console.log(`[Bot] Tin nhan moi tu: ${conv.name}`);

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
      console.log(`[Bot] Nhan: "${msg.text}"`);

      const reply = await this.askClaude(msg.text);
      console.log(`[Bot] Tra loi: "${reply.slice(0, 100)}..."`);

      await this.sendZaloMessage(reply);
    }
  }

  async askClaude(userMessage) {
    this.chatHistory.push({ role: 'user', content: userMessage });

    try {
      const tools = this.sheets ? TOOL_DEFINITIONS : [];
      let messages = this.chatHistory.slice(-20);
      let maxIterations = 5;

      while (maxIterations-- > 0) {
        const response = await this.claude.messages.create({
          model: CLAUDE_MODEL,
          max_tokens: 2048,
          system: SYSTEM_PROMPT,
          messages,
          ...(tools.length > 0 ? { tools } : {}),
        });

        if (response.stop_reason === 'tool_use') {
          const toolBlocks = response.content.filter(b => b.type === 'tool_use');

          messages.push({ role: 'assistant', content: response.content });

          const toolResults = [];
          for (const toolBlock of toolBlocks) {
            console.log(`[Tool] Calling: ${toolBlock.name}`);
            const result = await executeTools(toolBlock.name, toolBlock.input, this.sheets);
            toolResults.push({
              type: 'tool_result',
              tool_use_id: toolBlock.id,
              content: result,
            });
          }

          messages.push({ role: 'user', content: toolResults });
          continue;
        }

        const textContent = response.content
          .filter(b => b.type === 'text')
          .map(b => b.text)
          .join('\n');

        this.chatHistory.push({ role: 'assistant', content: textContent });
        this.saveHistory();
        return textContent || 'Em da xu ly xong.';
      }

      return 'Em dang xu ly nhieu buoc, vui long doi...';
    } catch (e) {
      console.error('[Claude] Loi API:', e.message);
      return 'Em gap loi ket noi. Anh thu lai sau nhe.';
    }
  }

  async sendZaloMessage(text) {
    const chunks = this.splitMessage(text);
    for (const chunk of chunks) {
      const input = await this.page.$('[data-id="composer"] [contenteditable], [class*="input-message"] [contenteditable], #input_message, [contenteditable="true"]');
      if (!input) {
        console.error('[Bot] Khong tim thay o nhap tin nhan');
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
    console.log('[Bot] Dang reconnect...');
    try {
      await this.page.reload({ waitUntil: 'networkidle', timeout: 30000 });
      await this.page.waitForSelector('[data-id]', { timeout: 15000 });
      console.log('[Bot] Reconnect thanh cong');
    } catch {
      console.log('[Bot] Thu lai sau 30s...');
      await this.sleep(30000);
    }
  }

  sleep(ms) {
    return new Promise(r => setTimeout(r, ms));
  }

  async stop() {
    this.running = false;
    if (this.browser) await this.browser.close();
    console.log('[Bot] Da dung.');
  }
}

const bot = new ZaloClaudeBot();

process.on('SIGINT', () => bot.stop());
process.on('SIGTERM', () => bot.stop());

bot.start().catch(e => {
  console.error('[Bot] Fatal:', e);
  process.exit(1);
});
