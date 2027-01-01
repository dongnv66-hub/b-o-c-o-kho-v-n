const { google } = require('googleapis');
const fs = require('fs');

const SHEET_IDS = {
  BANK_BALANCE: '1LEESEnr6fqMepEQLqwxFLTBySQt8TyqYiNadCjRzSKs',
  RECEIVABLES: '1GKYFnfqhQYNT-DLcXOgNN75isdkBEk9lQE94_Z53DvA',
  PAYABLES: '17tc-u4M1kvQJfbbCx37r67Mhzy9fhM1x26BADujXkRw',
  REVENUE: '1n_0q_c4Sx_ODA8rmiPEhkQ-fPzi2CxE51Wld8VIedvc',
  LOANS: '1RBvJFXyBNim3VHG2Rlzs9WOqGUUg0hBR',
  INVENTORY: '1C_PJwuKQKjUfNZk1zUMs-G8TcLzrakawFX1_AswzSHQ',
};

const BANK_COLUMNS = [
  { col: 'C', name: 'VCB FRA' },
  { col: 'D', name: 'VCB TCR' },
  { col: 'E', name: 'Aura Link' },
  { col: 'F', name: 'Vietinbank FRA' },
  { col: 'G', name: 'SAKA' },
  { col: 'H', name: 'TTC' },
  { col: 'I', name: 'Roocare' },
  { col: 'J', name: 'HKD Tâm' },
  { col: 'K', name: 'HKD Tùng' },
  // L-S: personal accounts — skip
  { col: 'T', name: 'BIDV Đồng' },
  { col: 'U', name: 'Tiền mặt' },
  { col: 'V', name: 'TK quỹ TCR BIDV-Dương' },
  // W: closed — skip
  { col: 'X', name: 'VCB Dương' },
];

function parseVNNumber(str) {
  if (!str || typeof str !== 'string') return 0;
  const cleaned = str.replace(/\./g, '').replace(/,/g, '.').replace(/[^\d.\-]/g, '');
  const num = parseFloat(cleaned);
  return isNaN(num) ? 0 : num;
}

function colIndex(letter) {
  return letter.charCodeAt(0) - 'A'.charCodeAt(0);
}

class SheetsClient {
  constructor(keyFilePath, taskQueueSheetId) {
    const keyData = JSON.parse(fs.readFileSync(keyFilePath, 'utf8'));
    const auth = new google.auth.GoogleAuth({
      credentials: keyData,
      scopes: ['https://www.googleapis.com/auth/spreadsheets'],
    });
    this.sheets = google.sheets({ version: 'v4', auth });
    this.taskQueueSheetId = taskQueueSheetId || SHEET_IDS.BANK_BALANCE;
  }

  async init() {
    await this.sheets.spreadsheets.get({ spreadsheetId: SHEET_IDS.BANK_BALANCE, fields: 'spreadsheetId' });
  }

  async _getValues(spreadsheetId, range) {
    const res = await this.sheets.spreadsheets.values.get({ spreadsheetId, range });
    return res.data.values || [];
  }

  async _appendRow(spreadsheetId, range, values) {
    await this.sheets.spreadsheets.values.append({
      spreadsheetId,
      range,
      valueInputOption: 'USER_ENTERED',
      requestBody: { values: [values] },
    });
  }

  async getBankBalance() {
    const rows = await this._getValues(SHEET_IDS.BANK_BALANCE, 'Trang tính1!A:X');
    if (rows.length < 2) return { date: null, session: null, accounts: [], total: 0 };

    const lastRow = rows[rows.length - 1];
    const date = lastRow[0] || '';
    const session = lastRow[1] || '';

    const accounts = [];
    let total = 0;
    for (const { col, name } of BANK_COLUMNS) {
      const idx = colIndex(col);
      const balance = parseVNNumber(lastRow[idx] || '');
      accounts.push({ name, balance });
      total += balance;
    }

    return { date, session, accounts, total };
  }

  async getReceivables() {
    const meta = await this.sheets.spreadsheets.get({ spreadsheetId: SHEET_IDS.RECEIVABLES });
    const sheetNames = meta.data.sheets.map(s => s.properties.title);
    const latestTab = sheetNames[sheetNames.length - 1];

    const rows = await this._getValues(SHEET_IDS.RECEIVABLES, `'${latestTab}'!A:Z`);
    if (rows.length < 2) return { tab: latestTab, total: 0, overdue: 0, by_company: [] };

    const header = rows[0].map(h => (h || '').toLowerCase().trim());
    const nameIdx = header.findIndex(h => h.includes('khách hàng') || h.includes('tên'));
    const totalIdx = header.findIndex(h => h.includes('tổng') || h.includes('dư nợ') || h.includes('phải thu'));
    const overdueIdx = header.findIndex(h => h.includes('quá hạn'));

    let grandTotal = 0, grandOverdue = 0;
    const byCompany = [];

    for (let i = 1; i < rows.length; i++) {
      const row = rows[i];
      const name = nameIdx >= 0 ? (row[nameIdx] || '') : '';
      const amt = totalIdx >= 0 ? parseVNNumber(row[totalIdx] || '') : 0;
      const od = overdueIdx >= 0 ? parseVNNumber(row[overdueIdx] || '') : 0;
      if (amt === 0 && od === 0) continue;
      grandTotal += amt;
      grandOverdue += od;
      if (name) byCompany.push({ name, total: amt, overdue: od });
    }

    return { tab: latestTab, total: grandTotal, overdue: grandOverdue, by_company: byCompany };
  }

  async getPayables() {
    const meta = await this.sheets.spreadsheets.get({ spreadsheetId: SHEET_IDS.PAYABLES });
    const sheetNames = meta.data.sheets.map(s => s.properties.title);
    const latestTab = sheetNames[sheetNames.length - 1];

    const rows = await this._getValues(SHEET_IDS.PAYABLES, `'${latestTab}'!A:Z`);
    if (rows.length < 2) return { tab: latestTab, total: 0, by_supplier: [] };

    const header = rows[0].map(h => (h || '').toLowerCase().trim());
    const nameIdx = header.findIndex(h => h.includes('nhà cung cấp') || h.includes('ncc') || h.includes('tên'));
    const totalIdx = header.findIndex(h => h.includes('tổng') || h.includes('dư nợ') || h.includes('phải trả'));

    let grandTotal = 0;
    const bySupplier = [];

    for (let i = 1; i < rows.length; i++) {
      const row = rows[i];
      const name = nameIdx >= 0 ? (row[nameIdx] || '') : '';
      const amt = totalIdx >= 0 ? parseVNNumber(row[totalIdx] || '') : 0;
      if (amt === 0) continue;
      grandTotal += amt;
      if (name) bySupplier.push({ name, total: amt });
    }

    return { tab: latestTab, total: grandTotal, by_supplier: bySupplier };
  }

  async getRevenue() {
    const meta = await this.sheets.spreadsheets.get({ spreadsheetId: SHEET_IDS.REVENUE });
    const sheetNames = meta.data.sheets.map(s => s.properties.title);
    const latestTab = sheetNames[sheetNames.length - 1];

    const rows = await this._getValues(SHEET_IDS.REVENUE, `'${latestTab}'!A:Z`);
    if (rows.length < 2) return { month: latestTab, total: 0, orders: 0, by_channel: [] };

    const header = rows[0].map(h => (h || '').toLowerCase().trim());
    const channelIdx = header.findIndex(h => h.includes('kênh') || h.includes('channel'));
    const revenueIdx = header.findIndex(h => h.includes('doanh thu') || h.includes('revenue'));
    const ordersIdx = header.findIndex(h => h.includes('đơn') || h.includes('order'));

    let totalRevenue = 0, totalOrders = 0;
    const byChannel = [];

    for (let i = 1; i < rows.length; i++) {
      const row = rows[i];
      const channel = channelIdx >= 0 ? (row[channelIdx] || '') : '';
      const rev = revenueIdx >= 0 ? parseVNNumber(row[revenueIdx] || '') : 0;
      const ord = ordersIdx >= 0 ? parseVNNumber(row[ordersIdx] || '') : 0;
      if (rev === 0 && ord === 0) continue;
      totalRevenue += rev;
      totalOrders += ord;
      if (channel) byChannel.push({ channel, revenue: rev, orders: ord });
    }

    return { month: latestTab, total: totalRevenue, orders: totalOrders, by_channel: byChannel };
  }

  async getLoans() {
    const rows = await this._getValues(SHEET_IDS.LOANS, 'Sheet1!A:Z');
    if (rows.length < 2) return { total_limit: 0, total_outstanding: 0, loans: [] };

    const header = rows[0].map(h => (h || '').toLowerCase().trim());
    const bankIdx = header.findIndex(h => h.includes('ngân hàng') || h.includes('bank'));
    const limitIdx = header.findIndex(h => h.includes('hạn mức') || h.includes('limit'));
    const outIdx = header.findIndex(h => h.includes('dư nợ') || h.includes('outstanding'));

    let totalLimit = 0, totalOutstanding = 0;
    const loans = [];

    for (let i = 1; i < rows.length; i++) {
      const row = rows[i];
      const bank = bankIdx >= 0 ? (row[bankIdx] || '') : '';
      const limit = limitIdx >= 0 ? parseVNNumber(row[limitIdx] || '') : 0;
      const outstanding = outIdx >= 0 ? parseVNNumber(row[outIdx] || '') : 0;

      // Exclude personal mid-term loan (38.61 tỷ)
      if (bank.toLowerCase().includes('trung hạn') && bank.toLowerCase().includes('cá nhân')) continue;
      if (bank.toLowerCase().includes('trung hạn cn')) continue;

      if (limit === 0 && outstanding === 0) continue;
      totalLimit += limit;
      totalOutstanding += outstanding;
      loans.push({ bank, limit, outstanding });
    }

    return { total_limit: totalLimit, total_outstanding: totalOutstanding, loans };
  }

  async writeTaskQueue(task) {
    const timestamp = new Date().toISOString();
    const values = [
      timestamp,
      'Zalo CEO',
      task.description || '',
      task.task_type || 'other',
      task.description || '',
      task.priority || 'normal',
      'new',
      '',
      '',
    ];
    await this._appendRow(this.taskQueueSheetId, 'tasks!A:I', values);
    return { status: 'queued', timestamp };
  }
}

module.exports = { SheetsClient, parseVNNumber, SHEET_IDS };
