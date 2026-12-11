# ERP Sync Guide - TCR Holdings

## Kết nối ERP
- **URL**: https://erp.tcr.vn (frontend) / https://tcr-be-prod.fansipanlabs.com/v1/ (API)
- **Method**: Playwright `request.newContext()` API (không cần browser)
- **Token path**: `data.tokens.access_token` (Bearer token, TTL 15 phút)
- **Credentials**: Lưu riêng, không commit (xem scratchpad)

## Cách Sync
```javascript
const pw = require('playwright');
const api = await pw.request.newContext({ baseURL: 'https://tcr-be-prod.fansipanlabs.com' });
const loginRes = await api.post('/v1/auth/login', {
  data: { identifier: '<email>', password: '<password>', tenant_id: '<tenant_id>' }
});
const token = (await loginRes.json()).data?.tokens?.access_token;
const H = { Authorization: `Bearer ${token}` };
// GET requests: await api.get('/v1/endpoint', { headers: H });
```

## API Endpoints Hoạt Động
| Endpoint | Pagination | Ghi chú |
|----------|-----------|---------|
| /v1/products | page + page_size | KHÔNG dùng limit |
| /v1/orders | page + page_size | Returns `items` array |
| /v1/customers | page + limit | |
| /v1/suppliers | page (20/page) | |
| /v1/inventory | page + page_size | 8717 records |
| /v1/stores | - | 10 stores |
| /v1/purchase-orders | page (20/page) | |
| /v1/categories | page + limit | |
| /v1/users | page + limit | |
| /v1/roles | - | |
| /v1/promotions | - | |

## Endpoints KHÔNG hoạt động (404)
reports/revenue, reports/sales, dashboard, analytics, debts, accounting, invoices, receipts, payments, warehouses, stock-transfers

## Quy tắc quan trọng
- **LUÔN loại trừ "Kho hàng hóa" và "Kho hàng gửi bán"** khỏi mọi tính toán giá trị tồn kho
- API inventory chỉ trả số lượng (unit_in_stock), KHÔNG có giá trị tiền

## Cache Files
- `erp-data-cache.json` - Summary cache (trong repo)
- `scratchpad/erp_cache_20261211.json` - Full raw data 48.7MB
- `scratchpad/erp_orders_all.json` - 2307 đơn hàng
- `scratchpad/erp_inventory_full.json` - 8674 tồn kho

## Lịch sử Sync
| Ngày | Records | Ghi chú |
|------|---------|---------|
| 2026-12-01 | First sync | curl + Playwright test |
| 2026-12-09 | 8674 inventory | Full inventory sync |
| 2026-12-11 | Full sync | 2307 orders, 2229 products, 5000+ customers, 1000+ suppliers |
