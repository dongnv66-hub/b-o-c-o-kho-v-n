# TCR Treasury App - Hướng dẫn Sync Dữ liệu

## App
- **URL**: https://claude.ai/artifact/HyhL3HvmM4TfUsJn7csv96
- **Slug**: 897cb90d-33ec-4611-82a6-15055a3074c9
- **DB tools**: db_get, db_list, db_write (MCP claude-artifacts)
- **Edit app**: edit_version (MCP claude-artifacts)

## Tổng quan 14 Collections

| # | Collection | Docs | Nguồn | Delta? |
|---|-----------|------|-------|--------|
| 1 | `cash_daily` | ~5 | GSheet Số dư NH | Có |
| 2 | `receivables` | 255 | GSheet Công nợ KH | Có |
| 3 | `payables` | 12 | GSheet Công nợ NCC | Có |
| 4 | `loans` | 7 | GSheet Vay NH + thủ công | Có |
| 5 | `thresholds` | 15 | CFO agent | - |
| 6 | `metrics` | 8 | ERP + GSheet + thủ công | Có |
| 7 | `transactions` | 0 | Thủ công | - |
| 8 | `nhadat` | 2 | Thủ công | - |
| 9 | `bb_debts` | 1 | Thủ công | - |
| 10 | `bb_payments` | 0 | Thủ công | - |
| 11 | `bb_inventory` | 0 | Thủ công | - |
| 12 | `pl_revenue` | 416 | GSheet Revenue | Có |
| 13 | `pl_config` | 1 | Snapshot | - |
| 14 | `pl_pnl` | 22 | GSheet P&L 2026 | Có |

---

## NGUỒN DỮ LIỆU (GOOGLE SHEETS)

| Tên | Sheet ID | Tab chính |
|-----|----------|-----------|
| Số dư ngân hàng | `1LEESEnr6fqMepEQLqwxFLTBySQt8TyqYiNadCjRzSKs` | "Trang tính1" |
| Vay NH + CF 13W | `1RBvJFXyBNim3VHG2Rlzs9WOqGUUg0hBR` | "Các khoản vay", "KH DÒNG TIỀN" |
| Revenue | `1n_0q_c4Sx_ODA8rmiPEhkQ-fPzi2CxE51Wld8VIedvc` | |
| P&L 2026 | `1B09Lv_wMoEub3hdKy3vwradQhtuD2vM3Lh4Ozzk3vC0` | |
| Công nợ KH | `1GKYFnfqhQYNT-DLcXOgNN75isdkBEk9lQE94_Z53DvA` | Tab ngày mới nhất |
| Công nợ NCC | `17tc-u4M1kvQJfbbCx37r67Mhzy9fhM1x26BADujXkRw` | 14 tabs NCC |
| NXT giá vốn | `1C_PJwuKQKjUfNZk1zUMs-G8TcLzrakawFX1_AswzSHQ` | |

**LƯU Ý**: File Vay NH (1RBvJFXyBNim3VHG2Rlzs9WOqGUUg0hBR) chưa share qua Google connector → cần đọc từ ảnh screenshot hoặc yêu cầu anh share.

---

## DELTA SYNC CHI TIẾT

### 1. `cash_daily` + `metrics/cash_balance` — Số dư ngân hàng

**Nguồn**: GSheet `1LEESEnr6fqMepEQLqwxFLTBySQt8TyqYiNadCjRzSKs`

**Cách đọc**:
1. `get_spreadsheet` (ID) → xác nhận tab "Trang tính1"
2. `get_values` range `'Trang tính1'!A1:Y5` → đọc header (mapping tài khoản)
3. Tìm row mới nhất: đọc từ dưới lên, range ~`A{row cuối-30}:Y{row cuối}`

**Column mapping** (cố định):
| Col | Tài khoản | STK |
|-----|-----------|-----|
| A | Ngày | |
| B | Buổi (Sáng/Chiều) | |
| C | TTCFRA-VCB | 1038988899 |
| D | TCR | 1040246888 |
| E | Aura Link | 1237433399 |
| F | TTC FRA-Vietinbank | |
| G | SAKA Beauty | 1712739999 |
| H | TTC | |
| I | Roocare | |
| J | HKD Tâm | |
| K | HKD Tùng | |
| L-S | Tài khoản cá nhân (KHÔNG sync) | |
| T | BIDV Anh Đồng | |
| U | Tiền mặt | |
| V | TK quỹ TCR BIDV-Dương | |
| W | VPbank Dương (ĐÃ ĐÓNG) | |
| X | VCB Dương | |
| Y | Tổng | |

**Quy tắc**:
- Lấy row "Sáng" hoặc "Chiều" mới nhất cho mỗi ngày
- Nếu có cả Sáng và Chiều → lấy Chiều (mới hơn)
- Parse số: bỏ dấu chấm VN, chuyển thành number
- **KHÔNG tính cột L-S** (tài khoản cá nhân) vào tổng công ty
- Cập nhật cả `cash_daily/{date}` và `metrics/cash_balance`

**Khi nào sync**: Hàng ngày (sheet cập nhật buổi sáng + chiều)

### 2. `loans` — Các khoản vay ngân hàng

**Nguồn chính**: GSheet `1RBvJFXyBNim3VHG2Rlzs9WOqGUUg0hBR` (tab "Các khoản vay") — CHƯA SHARE QUA CONNECTOR

**7 khoản vay hiện tại** (cập nhật 30/12/2026):

| doc_id | Ngân hàng | Công ty | HM (tỷ) | Dư nợ (tỷ) | Còn (tỷ) | LS |
|--------|-----------|---------|---------|-----------|---------|-----|
| `ln_vcb_fra` | VCB TTC-FRA | TTC-FRA | 52 | 38.92 | 13.08 | 6.4-7.9% |
| `ln_vietin_fra` | Vietinbank | TTC-FRA | 30 | 34.74 | -4.74! | 6% |
| `ln_vcb_tcr` | VCB TCR | TCR-DIST | 34.5 | 25 | 9.5 | 7.5% |
| `ln_ttc` | VCB TTC | TTC | 25.5 | 0 | 25.5 | - |
| `ln_hkd_ha` | HKD Hà | HKD | 12.5 | 0 | 12.5 | - |
| `ln_trung_han_cn` | Trung hạn CN | Cá nhân | 50 | 38.61 | 11.39 | - |
| **TỔNG CT** | | | **154.5** | **98.65** | **55.85** | |

**Vay cá nhân** (tách riêng, `exclude_from_total: true`): Trung hạn 38.61 tỷ / HM 50 tỷ — KHÔNG tính vào tổng công ty

**⚠️ CẢNH BÁO**:
- Vietinbank VƯỢT HẠN MỨC 4.74 tỷ!
- VCB TCR: 31/12 cắt gốc 1 tỷ → dư nợ 24 tỷ

**Cách sync khi file được share**:
1. `get_values` tab "Các khoản vay"
2. Parse: 2 section — Vay ngắn hạn (STT, STK vay, Số tiền, Ngày vay, Dư nợ, Khế ước, Đáo hạn) + Bảng tổng hợp
3. Bảng tổng hợp có: Công ty, Hạn mức, Tổng dư vay, Định giá, HM còn lại, TS đảm bảo
4. Update từng doc trong `loans/` + `metrics/bank_loans_total`

**Cách sync thủ công** (khi chưa share file):
- Anh chụp ảnh spreadsheet → Claude đọc OCR
- Hoặc anh cập nhật số liệu trực tiếp qua chat

### 3. `metrics/cashflow_13w` — Kế hoạch dòng tiền 13 tuần

**Nguồn**: GSheet `1RBvJFXyBNim3VHG2Rlzs9WOqGUUg0hBR` (tab "KH DÒNG TIỀN")

**Cách sync khi file được share**:
1. Đọc tab "KH DÒNG TIỀN" 
2. Parse 13 tuần: week, inflow, outflow, net, ending_balance, alert
3. Parse categories: Thu (BQ/tuần), Chi (BQ/tuần)
4. Update `metrics/cashflow_13w`

**Fields**:
```json
{
  "id": "cashflow_13w",
  "as_of": "2026-12-30",
  "total_inflow": ...,
  "total_outflow": ...,
  "net_cashflow": ...,
  "start_balance": ...,
  "end_balance": ...,
  "threshold": 20000000000,
  "weeks": [{"week": 1, "inflow": ..., "outflow": ..., "net": ..., "ending_balance": ..., "alert": "green|yellow|red"}],
  "inflow_categories": [{"name": "...", "weekly_avg": ...}],
  "outflow_categories": [{"name": "...", "weekly_avg": ...}]
}
```

### 4. `receivables` — Công nợ khách hàng

**Nguồn**: GSheet `1GKYFnfqhQYNT-DLcXOgNN75isdkBEk9lQE94_Z53DvA`

**Cách delta**:
1. `get_spreadsheet` → tìm tab ngày mới nhất (format "DD.MM.YY - chi tiết.")
2. `get_values` range `A7:Q300`
3. Parse: 4 section (TCR row 7+, HOLDINGS ~230+, ASTRID, ROOCARE)
4. Columns: A=Mã KH, B=Tên, H=Dư nợ cuối kỳ (amount), I=Dư có, J=Nhóm KH, K=Nợ QH TCR, O=Tổng QH
5. Channel: "Nhóm khách Ecom"→Ecom, "Siêu thị MT"→MT, "sale"→Sỉ, "Online"→Online
6. Doc ID = mã KH lowercase. Batch update chỉ docs có amount thay đổi

**Khi nào sync**: Hàng ngày (sheet cập nhật mỗi ngày làm việc)

### 5. `payables` — Công nợ NCC

**Nguồn**: GSheet `17tc-u4M1kvQJfbbCx37r67Mhzy9fhM1x26BADujXkRw`

**Cách delta**:
1. 14 tabs NCC (Armaf, Marvis, Vagisil, Dr.Althea, Hetras, Dermedic, DEOKLEAR, LA RIVE, ASTRID, PRORASO, ONCE, AFNAN + 2 copy)
2. Mỗi tab < 100 rows → đọc lại toàn bộ tab, tính tổng invoiced/paid/balance
3. Doc ID = "ap_" + lowercase (ap_armaf, ap_marvis...)
4. Fields: `{name, currency, total_invoiced, total_paid, balance, invoices: [...]}`
5. Currency: Armaf=USD, Marvis/LaRive/Astrid/Once/Proraso=EUR, Vagisil=AUD, Afnan=AED

**Khi nào sync**: 2 lần/tháng hoặc khi có invoice mới

### 6. `pl_revenue` — Doanh thu theo kênh

**Nguồn**: GSheet `1n_0q_c4Sx_ODA8rmiPEhkQ-fPzi2CxE51Wld8VIedvc`

**Cách delta**:
1. Chỉ đọc tháng HIỆN TẠI (tháng đang chạy)
2. Doc ID = "YYYY-MM_channel" (2026-12_si, 2026-12_ecom, 2026-12_mt, 2026-12_gt)
3. Fields: `{month, channel, revenue, orders, period}`
4. Update/set 4 docs tháng hiện tại

**Khi nào sync**: Hàng ngày

### 7. `pl_pnl` — Lãi lỗ theo kênh

**Nguồn**: GSheet `1B09Lv_wMoEub3hdKy3vwradQhtuD2vM3Lh4Ozzk3vC0`

**Cách delta**:
1. Chỉ đọc tháng MỚI NHẤT + update YTD
2. Doc ID: "b2b_MM" / "b2c_MM" / "b2b_ytd" / "b2c_ytd"
3. P&L chốt xong ngày 10 hàng tháng → sync sau ngày 10

**Khi nào sync**: 1 lần/tháng (sau ngày 10)

### 8. `metrics/inventory_value` — Tồn kho

**Nguồn**: ERP API `tcr-be-prod.fansipanlabs.com/v1`

**Cách delta**:
1. Login ERP → GET /v1/inventory?page=1&page_size=200 (loop all pages)
2. Filter: chỉ giữ warehouse_codes[0] trong whitelist
3. Match SKU với nxt_sku_cost.json → tính value
4. Update doc `inventory_value` với total mới

**WHITELIST kho** (chỉ tính):

| Nhóm | Mã kho (new) | Mã kho (old) |
|------|-------------|-------------|
| Sỉ Online | KHOHCM004, KHOHN003 | KHO003, KHO004 |
| Ecom | KHOHCM010, KHOHN009, KHOHCM023, KHOHN017 | KHO009, KHO010, KHO023, KHO017 |
| MT | KHOHCM006, KHOHN005 | KHO005, KHO006 |
| GT | KHOHCM008, KHOHN007 | KHO007, KHO008 |
| Kho tổng | KHOHCM002, KHOHN001 | KHO001, KHO002 |
| Kho 20% | KHOTONGHCM-20%, KHOTONGHN 20% | KHOV20HCM, KHOV20HN |
| Đi đường | KHODDAURA, KHODDSAKA, KHODDTCR | KHO018 |

**KHÔNG tính**: Kho hàng hóa, Kho hàng gửi bán, kế toán, thanh lý, MKT, adjustment, inactive, dev, test

**Khi nào sync**: Hàng tuần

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

## QUY TẮC SỐ

- VN: dấu chấm phân cách nghìn (3.194.319)
- Quốc tế: dấu phẩy (3,194,319)
- App dùng `fmt()` helper: `(n/1e9).toFixed(2) + ' tỷ'` hoặc `toLocaleString('vi-VN')`

## QUY TRÌNH SYNC NHANH

```
Hàng ngày:  cash_daily (GSheet NH) + receivables (GSheet KH) + revenue (GSheet)
Hàng tuần:  inventory_value (ERP) + loans (khi có thay đổi)
2x/tháng:   payables (GSheet NCC) + cashflow_13w (GSheet)
1x/tháng:   pl_pnl (GSheet P&L, sau ngày 10)
Khi cần:    thresholds, goods_in_transit, supplier_credits
Ngày 15 & cuối tháng: Chốt snapshot tổng TS
```

## SCHEDULED TASKS (Auto-sync)

| Task | Trigger ID | Lịch | Nội dung |
|------|-----------|------|----------|
| Treasury Daily Sync | `trig_01R7PMZZVy2c51aka12Zqxnd` | Mon-Sat 8:05 VN | Sync cash, AR, AP, revenue → artifact db |

**Config URL**: https://claude.ai/code/routines/trig_01R7PMZZVy2c51aka12Zqxnd
**⚠️ CẦN**: Thêm connectors Google Sheets + Google Drive vào trigger qua URL trên

**Quy trình sync tự động**:
1. 8:05 VN: Treasury sync chạy → đọc 4 Google Sheets → ghi vào artifact db
2. App mở: onSnapshot listeners tự động nhận dữ liệu mới từ db → hiển thị real-time
3. Fallback: nếu onSnapshot không fire trong 10s → app tự gọi .get() lấy dữ liệu

**Sync thủ công** (khi cần cập nhật ngay):
- Anh yêu cầu qua chat → em đọc sheet + ghi db_write trực tiếp
- Loans: đọc từ screenshot (file chưa share qua connector)
- ERP inventory: cần login ERP API (token TTL 15 phút)

---

## LƯU Ý CHO SESSION MỚI

1. **KHÔNG cần đọc lại toàn bộ** — dữ liệu đã có trong DB, chỉ update delta
2. **Đọc file này trước** khi sync bất kỳ collection nào
3. **db_write luôn cần `ifVersion`** khi update doc đã tồn tại — db_get doc trước để lấy version
4. **Batch write** cho nhiều docs cùng lúc (tối đa 50 docs/batch)
5. **Snapshot tổng TS**: formula = ar - ap + inv + transit + ncc + bbBalance - bankLoans - loanInterest + cash
6. **File Vay NH chưa share** qua Google connector → yêu cầu anh share hoặc đọc từ screenshot
7. **LUÔN loại trừ "Kho hàng hóa" và "Kho hàng gửi bán"** khỏi tính toán tồn kho
