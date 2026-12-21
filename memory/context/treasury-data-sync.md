# TCR Treasury App - Hướng dẫn Sync Dữ liệu

## App
- **URL**: https://claude.ai/artifact/HyhL3HvmM4TfUsJn7csv96
- **DB tool**: ArtifactData (action: get/list/query/set/update/batch)
- **Mọi read/write đều cần `url` ở trên**

## Tổng quan 14 Collections

| # | Collection | Docs | Nguồn | Delta? |
|---|-----------|------|-------|--------|
| 1 | `cash_daily` | ~5 | Thủ công | - |
| 2 | `receivables` | 255 | GSheet Công nợ KH | Có |
| 3 | `payables` | 12 | GSheet Công nợ NCC | Có |
| 4 | `loans` | 3 | Thủ công | - |
| 5 | `thresholds` | 15 | CFO agent | - |
| 6 | `metrics` | 6 | ERP + GSheet + thủ công | Có |
| 7 | `transactions` | 0 | Thủ công | - |
| 8 | `nhadat` | 2 | Thủ công (afnan, once) | - |
| 9 | `bb_debts` | 1 | Thủ công | - |
| 10 | `bb_payments` | 0 | Thủ công | - |
| 11 | `bb_inventory` | 0 | Thủ công | - |
| 12 | `pl_revenue` | 416 | GSheet Revenue | Có |
| 13 | `pl_config` | 1 | Snapshot (nút Chốt tổng TS) | - |
| 14 | `pl_pnl` | 22 | GSheet P&L 2026 | Có |

---

## DELTA SYNC: Chỉ đọc thay đổi

### 1. `receivables` — Công nợ khách hàng

**Nguồn**: GSheet `1GKYFnfqhQYNT-DLcXOgNN75isdkBEk9lQE94_Z53DvA`

**Cách delta**:
1. `get_spreadsheet` → tìm tab ngày mới nhất (format "DD.MM.YY - chi tiết.")
2. `get_values` range `A7:Q300`
3. Parse: 4 section (TCR row 7+, HOLDINGS ~230+, ASTRID, ROOCARE)
4. Columns: A=Mã KH, B=Tên, H=Dư nợ cuối kỳ (amount), I=Dư có, J=Nhóm KH, K=Nợ QH TCR, O=Tổng QH
5. Channel: "Nhóm khách Ecom"→Ecom, "Siêu thị MT"→MT, "sale"→Sỉ, "Online"→Online
6. Doc ID = mã KH lowercase. Batch update chỉ docs có amount thay đổi

**Khi nào sync**: Hàng ngày (sheet cập nhật mỗi ngày làm việc)

### 2. `payables` — Công nợ NCC

**Nguồn**: GSheet `17tc-u4M1kvQJfbbCx37r67Mhzy9fhM1x26BADujXkRw`

**Cách delta**:
1. 14 tabs NCC (Armaf, Marvis, Vagisil, Dr.Althea, Hetras, Dermedic, DEOKLEAR, LA RIVE, ASTRID, PRORASO, ONCE, AFNAN + 2 copy)
2. Mỗi tab < 100 rows → đọc lại toàn bộ tab, tính tổng invoiced/paid/balance
3. Doc ID = "ap_" + lowercase (ap_armaf, ap_marvis...)
4. Fields: `{name, currency, total_invoiced, total_paid, balance, invoices: [{month, date, invoice_no, amount, paid, note, shipping}]}`
5. Currency: Armaf=USD, Marvis/LaRive/Astrid/Once/Proraso=EUR, Vagisil=AUD, Afnan=AED

**Format mỗi tab**: Columns khác nhau! Xem từng tab header row.
- Armaf: C=Total, H-I=1st pay, K-L=2nd pay, N=Balance
- Marvis: J-K=Invoice, M=Paid1st, P=Paid2nd, T=Balance

**Khi nào sync**: 2 lần/tháng hoặc khi có invoice mới

### 3. `pl_revenue` — Doanh thu theo kênh

**Nguồn**: GSheet `1n_0q_c4Sx_ODA8rmiPEhkQ-fPzi2CxE51Wld8VIedvc`

**Cách delta**:
1. Chỉ đọc tháng HIỆN TẠI (tháng đang chạy)
2. Doc ID = "YYYY-MM_channel" (2026-12_si, 2026-12_ecom, 2026-12_mt, 2026-12_gt)
3. Fields: `{month, channel, revenue, orders, period}`
4. Update/set 4 docs tháng hiện tại

**Khi nào sync**: Hàng ngày (doanh thu cập nhật liên tục)

### 4. `pl_pnl` — Lãi lỗ theo kênh

**Nguồn**: GSheet `1B09Lv_wMoEub3hdKy3vwradQhtuD2vM3Lh4Ozzk3vC0`

**Cách delta**:
1. Chỉ đọc tháng MỚI NHẤT + update YTD
2. Doc ID: "b2b_MM" / "b2c_MM" / "b2b_ytd" / "b2c_ytd"
3. Fields: `{revenue, cogs, gross_profit, gross_margin, expenses, fixed_costs, variable_costs, other_income, net_profit, net_margin}`
4. P&L chốt xong ngày 10 hàng tháng → sync sau ngày 10

**Khi nào sync**: 1 lần/tháng (sau ngày 10)

### 5. `metrics` — Tồn kho & hàng vận chuyển

6 docs:

| doc_id | Nguồn | Delta |
|--------|-------|-------|
| `inventory_value` | ERP API | Sync ERP inventory → tính lại |
| `goods_in_transit` | Thủ công / GSheet | Khi có lô hàng mới |
| `supplier_credits` | Thủ công | Khi Armaf báo credit |
| `bank_loans_total` | Thủ công | Khi vay/trả nợ |
| `revenue_t11` | GSheet Revenue | Cố định |
| `revenue_t12` | GSheet Revenue | Hàng ngày |

**Tồn kho ERP - QUAN TRỌNG**:
- API: `tcr-be-prod.fansipanlabs.com/v1/inventory` (page + page_size)
- API chỉ trả `unit_in_stock` (SỐ LƯỢNG), KHÔNG có giá trị tiền
- Giá trị = NXT giá vốn bình quân T10/2026 (`scratchpad/nxt_sku_cost.json`) × tồn kho
- **WHITELIST kho** (chỉ tính các kho này):

| Nhóm | Mã kho (new) | Mã kho (old) |
|------|-------------|-------------|
| Sỉ Online | KHOHCM004, KHOHN003 | KHO003, KHO004 |
| Ecom | KHOHCM010, KHOHN009, KHOHCM023, KHOHN017 | KHO009, KHO010, KHO023, KHO017 |
| MT | KHOHCM006, KHOHN005 | KHO005, KHO006 |
| GT | KHOHCM008, KHOHN007 | KHO007, KHO008 |
| Kho tổng | KHOHCM002, KHOHN001 | KHO001, KHO002 |
| Kho 20% | KHOTONGHCM-20%, KHOTONGHN 20% | KHOV20HCM, KHOV20HN |
| Đi đường | KHODDAURA, KHODDSAKA, KHODDTCR | KHO018 |

- **KHÔNG tính**: kế toán (KHOHH, KHOCCDC, KHONVL, KHO.QT, KHOQT, KHOTONG, KHOHCM, KHOHN), thanh lý, MKT, adjustment, inactive, dev, test
- Chi tiết: `memory/context/erp-warehouse-list.json`

**Cách delta tồn kho**:
1. Login ERP → GET /v1/inventory?page=1&page_size=200 (loop all pages)
2. Filter: chỉ giữ warehouse_codes[0] trong whitelist
3. Match SKU với nxt_sku_cost.json → tính value
4. Update doc `inventory_value` với total mới

---

## KẾT NỐI ERP

```
Base URL: https://tcr-be-prod.fansipanlabs.com/v1
Login: POST /v1/auth/login {identifier, password, tenant_id}
Token: data.tokens.access_token (Bearer, TTL 15 phút)
Method: Playwright request.newContext()
Credentials: scratchpad (KHÔNG commit)
Chi tiết: memory/context/erp-sync-guide.md
```

## GOOGLE SHEETS

| Tên | Sheet ID |
|-----|----------|
| Revenue | `1n_0q_c4Sx_ODA8rmiPEhkQ-fPzi2CxE51Wld8VIedvc` |
| P&L 2026 | `1B09Lv_wMoEub3hdKy3vwradQhtuD2vM3Lh4Ozzk3vC0` |
| Công nợ KH | `1GKYFnfqhQYNT-DLcXOgNN75isdkBEk9lQE94_Z53DvA` |
| Công nợ NCC | `17tc-u4M1kvQJfbbCx37r67Mhzy9fhM1x26BADujXkRw` |
| NXT giá vốn | `1C_PJwuKQKjUfNZk1zUMs-G8TcLzrakawFX1_AswzSHQ` |

## QUY TẮC SỐ

- VN: dấu chấm phân cách nghìn (3.194.319)
- Quốc tế: dấu phẩy (3,194,319)
- App dùng `fmt()` helper: `(n/1e9).toFixed(2) + ' tỷ'` hoặc `toLocaleString('vi-VN')`

## QUY TRÌNH DELTA NHANH

```
Hàng ngày:  receivables (GSheet) + revenue tháng hiện tại (GSheet)
Hàng tuần:  inventory_value (ERP) + cash_daily (thủ công)
2x/tháng:   payables (GSheet NCC)
1x/tháng:   pl_pnl (GSheet P&L, sau ngày 10)
Khi cần:    loans, thresholds, goods_in_transit, supplier_credits
Ngày 15 & cuối tháng: Chốt snapshot tổng TS (nút trong app)
```

## LƯU Ý CHO SESSION MỚI

1. **KHÔNG cần đọc lại toàn bộ** — dữ liệu đã có trong DB, chỉ update delta
2. **Đọc file này trước** khi sync bất kỳ collection nào
3. **ArtifactData luôn cần `if_version`** khi update doc đã tồn tại — đọc doc trước để lấy version
4. **Batch write** cho nhiều docs cùng lúc (tối đa 50 docs/batch)
5. **Snapshot tổng TS**: formula = ar - ap + inv + transit + ncc + bbBalance - bankLoans - loanInterest + cash
