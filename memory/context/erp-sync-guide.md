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
| /v1/orders | page + page_size (max 100/page) | Returns `items` array + `summary` with totals |
| /v1/customers | page + limit | |
| /v1/suppliers | page (20/page) | |
| /v1/inventory | page + page_size (200 OK) | 9027 records |
| /v1/stores | - | 10 stores |
| /v1/purchase-orders | page (20/page) | |
| /v1/categories | page + limit | |
| /v1/users | page + limit | |
| /v1/roles | - | |
| /v1/promotions | - | |

## Endpoints KHÔNG hoạt động (404)
reports/revenue, reports/sales, dashboard, analytics, debts, accounting, invoices, receipts, payments, warehouses, stock-transfers

## Quy tắc quan trọng
- **WHITELIST**: Chỉ tính tồn kho ở các kho vận hành sau:
  - 4 team: Sỉ, Ecom, MT, GT (cả HCM và HN)
  - Kho tổng HCM/HN (holdings)
  - Kho giữ 20% HCM/HN
  - 3 kho đi đường: Aura, Saka, TCR
- **LUÔN loại trừ "Kho hàng hóa" và "Kho hàng gửi bán"** khỏi mọi tính toán
- Kho thanh lý, MKT, kế toán, adjustment, inactive: KHÔNG tính
- API inventory chỉ trả số lượng (unit_in_stock), KHÔNG có giá trị tiền
- Giá trị tính = NXT giá vốn bình quân (scratchpad/nxt_sku_cost.json) × tồn kho ERP
- Chi tiết whitelist: memory/context/erp-warehouse-list.json → filter_guide.inventory_whitelist

## Cache Files
- `erp-data-cache.json` - Summary cache (trong repo), updated 2026-12-23
- `scratchpad/erp_cache_20261211.json` - Full raw data 48.7MB
- `scratchpad/erp_orders_20261223.json` - 2982 đơn hàng (1500 items fetched, API summary complete)
- `scratchpad/erp_inventory_20261223.json` - 9027 tồn kho (all fetched)
- `scratchpad/erp_orders_all.json` - 2307 đơn hàng (old, from 12-16)
- `scratchpad/erp_inventory_full.json` - 8810 tồn kho (old, from 12-16)

## Lịch sử Sync
| Ngày | Records | Ghi chú |
|------|---------|---------|
| 2026-12-01 | First sync | curl + Playwright test |
| 2026-12-09 | 8674 inventory | Full inventory sync |
| 2026-12-11 | Full sync | 2307 orders, 2229 products, 5000+ customers, 1000+ suppliers |
| 2026-12-20 | 8861 inventory | Inventory refresh |
| 2026-12-21 | Recalc | Whitelist kho: 77.38 tỷ (ops) + 1.77 tỷ (transit ERP). Loại thanh lý, MKT, kế toán |
| 2026-12-23 | Full sync v5 | 2339 products, 2982 orders (85.77 tỷ), 5406 customers, 2654 suppliers, 9027 inventory, 46 POs |
