const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

class SelfCoder {
  constructor(bridge, options = {}) {
    this.bridge = bridge;
    this.workspace = path.resolve(options.workspace || process.env.WORKSPACE_DIR || './workspace');
    this.allowSelfModify = options.allowSelfModify ?? (process.env.ALLOW_SELF_MODIFY === 'true');
    this.botDir = path.resolve(__dirname);
    this.history = [];

    if (!fs.existsSync(this.workspace)) {
      fs.mkdirSync(this.workspace, { recursive: true });
    }
  }

  async handleCodeRequest(request) {
    const result = await this.bridge.generateCode(request, this._getContext());
    if (!result) return { success: false, message: 'Không thể tạo code.' };

    const filePath = path.join(this.workspace, result.filename);
    fs.writeFileSync(filePath, result.code);

    this.history.push({
      time: new Date().toISOString(),
      request,
      file: filePath,
      description: result.description,
    });

    return {
      success: true,
      file: filePath,
      filename: result.filename,
      description: result.description,
      run_command: result.run_command,
      message: `Đã tạo: ${result.filename}\n${result.description}\nChạy: ${result.run_command}`,
    };
  }

  async executeCode(filename) {
    const filePath = path.join(this.workspace, filename);
    if (!fs.existsSync(filePath)) {
      return { success: false, output: `File không tồn tại: ${filename}` };
    }

    try {
      const output = execSync(`node "${filePath}"`, {
        cwd: this.workspace,
        timeout: 30000,
        encoding: 'utf8',
        maxBuffer: 1024 * 1024,
      });
      return { success: true, output: output.slice(0, 2000) };
    } catch (e) {
      return { success: false, output: (e.stderr || e.message).slice(0, 1000) };
    }
  }

  async modifySelf(request) {
    if (!this.allowSelfModify) {
      return { success: false, message: 'Self-modify bị tắt. Set ALLOW_SELF_MODIFY=true' };
    }

    const files = this._listBotFiles();
    const context = files.map(f => {
      const content = fs.readFileSync(path.join(this.botDir, f), 'utf8');
      return `=== ${f} ===\n${content.slice(0, 3000)}`;
    }).join('\n\n');

    const response = await this.bridge.generateCode(
      `Sửa code bot Zalo Monitor: ${request}`,
      `Các file hiện tại:\n${context}`
    );

    if (!response) return { success: false, message: 'Không thể tạo bản sửa.' };

    const targetFile = path.join(this.botDir, response.filename);
    const backupFile = targetFile + '.bak';

    if (fs.existsSync(targetFile)) {
      fs.copyFileSync(targetFile, backupFile);
    }

    fs.writeFileSync(targetFile, response.code);

    return {
      success: true,
      file: response.filename,
      description: response.description,
      backup: fs.existsSync(backupFile) ? backupFile : null,
      message: `Đã sửa: ${response.filename}\n${response.description}\nBackup: ${backupFile}`,
    };
  }

  listFiles() {
    if (!fs.existsSync(this.workspace)) return [];
    return fs.readdirSync(this.workspace).filter(f => f.endsWith('.js') || f.endsWith('.json'));
  }

  readFile(filename) {
    const filePath = path.join(this.workspace, filename);
    if (!fs.existsSync(filePath)) return null;
    return fs.readFileSync(filePath, 'utf8');
  }

  _listBotFiles() {
    return fs.readdirSync(this.botDir)
      .filter(f => f.endsWith('.js') && !f.includes('node_modules'));
  }

  _getContext() {
    const files = this.listFiles();
    if (files.length === 0) return '';
    return `Workspace files: ${files.join(', ')}`;
  }

  getTools() {
    return [
      {
        name: 'create_script',
        description: 'Tạo script mới trong workspace. Dùng khi CEO yêu cầu viết code, tạo tool, script tự động.',
        input_schema: {
          type: 'object',
          properties: {
            request: { type: 'string', description: 'Mô tả script cần tạo' },
          },
          required: ['request'],
        },
        _handler: async (input) => this.handleCodeRequest(input.request),
      },
      {
        name: 'run_script',
        description: 'Chạy script đã tạo trong workspace.',
        input_schema: {
          type: 'object',
          properties: {
            filename: { type: 'string', description: 'Tên file cần chạy' },
          },
          required: ['filename'],
        },
        _handler: async (input) => this.executeCode(input.filename),
      },
      {
        name: 'list_scripts',
        description: 'Liệt kê các script trong workspace.',
        input_schema: { type: 'object', properties: {}, required: [] },
        _handler: async () => ({ files: this.listFiles() }),
      },
      {
        name: 'read_script',
        description: 'Đọc nội dung script.',
        input_schema: {
          type: 'object',
          properties: {
            filename: { type: 'string', description: 'Tên file cần đọc' },
          },
          required: ['filename'],
        },
        _handler: async (input) => {
          const content = this.readFile(input.filename);
          return content ? { content: content.slice(0, 3000) } : { error: 'File not found' };
        },
      },
      {
        name: 'modify_bot',
        description: 'Tự sửa code bot. CHỈ dùng khi CEO yêu cầu rõ ràng sửa bot.',
        input_schema: {
          type: 'object',
          properties: {
            request: { type: 'string', description: 'Mô tả cần sửa gì' },
          },
          required: ['request'],
        },
        _handler: async (input) => this.modifySelf(input.request),
      },
    ];
  }
}

module.exports = { SelfCoder };
