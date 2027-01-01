const TOOL_DEFINITIONS = [
  {
    name: 'get_bank_balance',
    description: 'Đọc số dư ngân hàng mới nhất từ Google Sheets. Trả về số dư từng tài khoản và tổng.',
    input_schema: {
      type: 'object',
      properties: {},
      required: []
    }
  },
  {
    name: 'get_receivables',
    description: 'Đọc tổng công nợ phải thu khách hàng, bao gồm nợ quá hạn.',
    input_schema: {
      type: 'object',
      properties: {},
      required: []
    }
  },
  {
    name: 'get_payables',
    description: 'Đọc tổng công nợ phải trả nhà cung cấp.',
    input_schema: {
      type: 'object',
      properties: {},
      required: []
    }
  },
  {
    name: 'get_revenue',
    description: 'Đọc doanh thu tháng hiện tại theo kênh bán hàng.',
    input_schema: {
      type: 'object',
      properties: {},
      required: []
    }
  },
  {
    name: 'get_loans',
    description: 'Đọc tổng dư nợ vay ngân hàng. Không bao gồm khoản vay trung hạn cá nhân.',
    input_schema: {
      type: 'object',
      properties: {},
      required: []
    }
  },
  {
    name: 'queue_task',
    description: 'Đặt lệnh xử lý tác vụ phức tạp (gửi email, truy vấn ERP, tạo báo cáo). Task sẽ được Claude session xử lý trong vài phút.',
    input_schema: {
      type: 'object',
      properties: {
        task_type: {
          type: 'string',
          enum: ['send_email', 'erp_query', 'create_report', 'other'],
          description: 'Loại tác vụ cần xử lý'
        },
        description: {
          type: 'string',
          description: 'Mô tả chi tiết tác vụ cần thực hiện'
        },
        priority: {
          type: 'string',
          enum: ['normal', 'urgent'],
          description: 'Mức độ ưu tiên'
        }
      },
      required: ['task_type', 'description']
    }
  },
  {
    name: 'get_treasury_summary',
    description: 'Đọc tổng hợp nhanh tất cả chỉ số tài chính: số dư, công nợ, doanh thu, vay.',
    input_schema: {
      type: 'object',
      properties: {},
      required: []
    }
  }
];

async function executeTools(toolName, toolInput, sheetsClient) {
  try {
    switch (toolName) {
      case 'get_bank_balance':
        return JSON.stringify(await sheetsClient.getBankBalance());

      case 'get_receivables':
        return JSON.stringify(await sheetsClient.getReceivables());

      case 'get_payables':
        return JSON.stringify(await sheetsClient.getPayables());

      case 'get_revenue':
        return JSON.stringify(await sheetsClient.getRevenue());

      case 'get_loans':
        return JSON.stringify(await sheetsClient.getLoans());

      case 'queue_task': {
        const result = await sheetsClient.writeTaskQueue({
          task_type: toolInput.task_type,
          description: toolInput.description,
          priority: toolInput.priority || 'normal'
        });
        return JSON.stringify(result);
      }

      case 'get_treasury_summary': {
        const [balance, receivables, payables, revenue, loans] = await Promise.all([
          sheetsClient.getBankBalance(),
          sheetsClient.getReceivables(),
          sheetsClient.getPayables(),
          sheetsClient.getRevenue(),
          sheetsClient.getLoans()
        ]);
        return JSON.stringify({ balance, receivables, payables, revenue, loans });
      }

      default:
        return JSON.stringify({ error: `Unknown tool: ${toolName}` });
    }
  } catch (err) {
    return JSON.stringify({ error: err.message });
  }
}

module.exports = { TOOL_DEFINITIONS, executeTools };
