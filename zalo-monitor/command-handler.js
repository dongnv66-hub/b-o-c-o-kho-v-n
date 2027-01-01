class CommandHandler {
  constructor(bridge, selfCoder, watcher, sheetsTools) {
    this.bridge = bridge;
    this.selfCoder = selfCoder;
    this.watcher = watcher;
    this.sheetsTools = sheetsTools;
  }

  getAllTools() {
    const tools = [
      ...this.selfCoder.getTools(),
      ...this.watcher.getTools(),
    ];

    if (this.sheetsTools) {
      tools.push(...this.sheetsTools);
    }

    tools.push({
      name: 'execute_shell',
      description: 'Chạy lệnh shell trên VPS. CHỈ dùng cho lệnh an toàn (ls, cat, df, ps, node script).',
      input_schema: {
        type: 'object',
        properties: {
          command: { type: 'string', description: 'Lệnh shell cần chạy' },
        },
        required: ['command'],
      },
      _handler: async (input) => this._safeExec(input.command),
    });

    return tools;
  }

  async handle(message) {
    const classification = await this.bridge.classify(message);
    console.log(`[Cmd] Type: ${classification.type} | Intent: ${classification.intent} | Urgency: ${classification.urgency}`);

    const tools = this.getAllTools();

    let systemExtra = '';
    switch (classification.type) {
      case 'code_request':
        systemExtra = `CEO yêu cầu viết code. Dùng tool create_script để tạo, run_script để chạy.
Luôn tạo script trước, hỏi CEO có muốn chạy không. Nếu CEO nói "chạy luôn" thì chạy.`;
        break;
      case 'monitor_config':
        systemExtra = `CEO muốn cấu hình monitor. Dùng get_monitor_summary để xem trạng thái, get_alerts để xem cảnh báo.`;
        break;
      case 'command':
        systemExtra = `CEO ra lệnh trực tiếp. Thực hiện ngay, báo kết quả ngắn gọn.`;
        break;
    }

    const reply = await this.bridge.ask(message, { tools, systemExtra });
    return { reply, classification };
  }

  _safeExec(command) {
    const blocked = ['rm -rf /', 'mkfs', 'dd if=', ':(){', 'chmod 777 /', '> /dev/sda'];
    for (const b of blocked) {
      if (command.includes(b)) {
        return { error: 'Lệnh bị chặn vì lý do an toàn.' };
      }
    }

    const { execSync } = require('child_process');
    try {
      const output = execSync(command, { timeout: 15000, encoding: 'utf8', maxBuffer: 512 * 1024 });
      return { success: true, output: output.slice(0, 2000) };
    } catch (e) {
      return { success: false, error: (e.stderr || e.message).slice(0, 500) };
    }
  }
}

module.exports = { CommandHandler };
