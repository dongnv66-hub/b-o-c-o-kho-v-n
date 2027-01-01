const Anthropic = require('@anthropic-ai/sdk');

const SYSTEM_PROMPT = `Bạn là AI Agent IT của TCR Holdings. Bạn có khả năng:
1. MONITOR: Giám sát, phân tích tin nhắn Zalo
2. COMMAND: Nhận và thực thi lệnh từ CEO
3. SELF-CODE: Tự viết code, tạo script, sửa file
4. ANALYZE: Phân tích dữ liệu tài chính, ERP, kho vận

CEO: Nguyễn Văn Đồng (anh Đồng). Giao tiếp: anh = CEO, em = bạn.
Trả lời ngắn gọn, đúng trọng tâm, bằng tiếng Việt.

Hệ thống TCR:
- TCR-DIST: Phân phối chính | SAKA: Phân phối | AURA: Phân phối
- ROOCARE: Phân phối | TTC: Thương mại | TTC-FRA: XNK
- HOLDINGS: Holding | ASTRID: Brand RooCare
Thương hiệu: Armaf, Hetras, Marvis, Vagisil, Dr.Althea, Deoklear, Dermedic, Proraso, Larive, DMD, Astrid

LUÔN loại trừ "Kho hàng hóa" và "Kho hàng gửi bán" khỏi tính toán tồn kho.
Khoản vay trung hạn cá nhân (38.61 tỷ) KHÔNG tính vào tổng dư nợ công ty.`;

class ClaudeBridge {
  constructor(options = {}) {
    this.client = new Anthropic();
    this.model = options.model || process.env.CLAUDE_MODEL || 'claude-sonnet-4-20250514';
    this.history = [];
    this.maxHistory = 30;
  }

  async ask(message, { tools = [], systemExtra = '', maxIterations = 5 } = {}) {
    this.history.push({ role: 'user', content: message });
    if (this.history.length > this.maxHistory) {
      this.history = this.history.slice(-this.maxHistory);
    }

    const system = systemExtra ? `${SYSTEM_PROMPT}\n\n${systemExtra}` : SYSTEM_PROMPT;
    let messages = [...this.history];

    while (maxIterations-- > 0) {
      const params = {
        model: this.model,
        max_tokens: 4096,
        system,
        messages,
      };
      if (tools.length > 0) params.tools = tools;

      const response = await this.client.messages.create(params);

      if (response.stop_reason === 'tool_use') {
        const toolResults = [];
        for (const block of response.content) {
          if (block.type !== 'tool_use') continue;
          const handler = tools.find(t => t.name === block.name)?._handler;
          let result;
          if (handler) {
            try {
              result = JSON.stringify(await handler(block.input));
            } catch (e) {
              result = JSON.stringify({ error: e.message });
            }
          } else {
            result = JSON.stringify({ error: `No handler for ${block.name}` });
          }
          toolResults.push({ type: 'tool_result', tool_use_id: block.id, content: result });
        }
        messages.push({ role: 'assistant', content: response.content });
        messages.push({ role: 'user', content: toolResults });
        continue;
      }

      const text = response.content
        .filter(b => b.type === 'text')
        .map(b => b.text)
        .join('\n');

      this.history.push({ role: 'assistant', content: text });
      return text || 'Đã xử lý xong.';
    }

    return 'Em đang xử lý nhiều bước, vui lòng đợi...';
  }

  async classify(message) {
    const response = await this.client.messages.create({
      model: this.model,
      max_tokens: 200,
      system: `Phân loại tin nhắn CEO gửi. Trả về JSON:
{"type":"command|question|chat|code_request|monitor_config","intent":"mô tả ngắn","urgency":"high|normal|low"}
Chỉ trả JSON, không giải thích.`,
      messages: [{ role: 'user', content: message }],
    });
    try {
      const text = response.content[0].text.trim();
      const match = text.match(/\{[\s\S]*\}/);
      return match ? JSON.parse(match[0]) : { type: 'chat', intent: message, urgency: 'normal' };
    } catch {
      return { type: 'chat', intent: message, urgency: 'normal' };
    }
  }

  async analyzeConversation(messages) {
    const response = await this.client.messages.create({
      model: this.model,
      max_tokens: 500,
      system: `Phân tích cuộc trò chuyện Zalo. Trả về JSON:
{"summary":"tóm tắt 1 dòng","sentiment":"positive|negative|neutral","alerts":["cảnh báo nếu có"],"action_needed":true/false,"priority":"high|normal|low"}
Chỉ trả JSON.`,
      messages: [{ role: 'user', content: `Tin nhắn:\n${messages.join('\n')}` }],
    });
    try {
      const text = response.content[0].text.trim();
      const match = text.match(/\{[\s\S]*\}/);
      return match ? JSON.parse(match[0]) : null;
    } catch {
      return null;
    }
  }

  async generateCode(request, context = '') {
    const response = await this.client.messages.create({
      model: this.model,
      max_tokens: 4096,
      system: `Bạn là AI code generator. Viết code Node.js chạy được ngay.
Trả về JSON: {"filename":"tên_file.js","code":"...code...","description":"mô tả ngắn","run_command":"node tên_file.js"}
Chỉ trả JSON.${context ? '\n\nContext:\n' + context : ''}`,
      messages: [{ role: 'user', content: request }],
    });
    try {
      const text = response.content[0].text.trim();
      const match = text.match(/\{[\s\S]*\}/s);
      return match ? JSON.parse(match[0]) : null;
    } catch {
      return null;
    }
  }

  clearHistory() {
    this.history = [];
  }
}

module.exports = { ClaudeBridge, SYSTEM_PROMPT };
