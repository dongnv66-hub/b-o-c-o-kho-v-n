# TCR Treasury App - Hướng dẫn Sync Dữ liệu

## App Info
- **URL**: https://claude.ai/artifact/HyhL3HvmM4TfUsJn7csv96
- **Version**: 28 (2026-12-21)
- **DB**: 14 collections qua artifact db capability

## Tổng quan Collections & Nguồn dữ liệu

| Collection | Nguồn | Docs | Sync lần cuối | Ghi chú |
|-----------|-------|------|---------------|---------|
| `cash_daily` | Nhập thủ công | ~5 | — | Nhập từ app |
| `receivables` | GSheet "Công nợ hàng ngày" | 255 | 2026-12-21 | Sheet ngày mới nhất |
| `payables` | GSheet "Công nợ NCC" | 12 | 2026-12-21 | 14 tab NCC |
| `loans` | Nhập thủ công | 3 | — | VCB TTC-FRA, VCB TCR, Vietinbank |
| `thresholds` | CFO agent phân tích | 15 | 2026-12-21 | Định mức cảnh báo |
| `metrics` | ERP sync | 4 | 2026-12-18 | inventory_value, goods_in_transit, supplier_credits, inventory_summary |
| `transactions` | Nhập thủ công | — | — | |
| `nhadat` | Nhập thủ công | 2 | — | afnan, once |
| `bb_debts` | Nhập thủ công | 1 | — | BB VAT |
| `bb_payments` | Nhập thủ công | 0 | — | |
| `bb_inventory` | Nhập thủ công | 0 | — | |
| `pl_revenue` | GSheet "Revenue" | 416 | 2026-12-20 | Theo tháng + kênh |
| `pl_config` | Snapshot thủ công | 1 | 2026-12-21 | Chốt ngày 15 & cuối tháng |
| `pl_pnl` | GSheet "P&L 2026" | 22 | 2026-12-20 | B2B + B2C, monthly + YTD |

## Chi tiết Sync từ Google Sheets

### 1. Receivables (Công nợ KH)
- **Sheet ID**: `1GKYFnfqhQYNT-DLcXOgNN75isdkBEk9lQE94_Z53DvA`
- **Sheet name**: Tab ngày mới nhất, format "DD.MM.YY - chi tiết." (vd: "20.12.26 - chi tiết.")
- **Range**: A7:Q300 (data bắt đầu row 7, có 2 section: TCR và HOLDINGS)
- **Columns**:
  - A: Mã KH | B: Tên KH | C: TK (131)
  - D: Dư đầu kỳ Nợ | E: Dư đầu kỳ Có
  - F: PS Nợ | G: PS Có
  - H: Dư cuối kỳ Nợ (amount) | I: Dư cuối kỳ Có (credit)
  - J: Nhóm KH | K: Nợ QH TCR | L: Ngày QH TCR
  - M: Nợ QH SAKA | N: Ngày QH SAKA | O: Tổng QH
  - P: Lý do | Q: Liên hệ
- **Channel mapping**: "Nhóm khách Ecom"→Ecom, "Siêu thị MT"→MT, "sale"→Sỉ, "Online"→Online
- **Section mapping**: TCR (row 7-~198), HOLDINGS (row 230+), ASTRID, ROOCARE
- **Doc ID format**: mã KH lowercase (vd: "ecom002", "mt002")
- **Cách sync delta**: Chỉ đọc sheet ngày mới nhất → so sánh với docs hiện có → update changed, add new, delete removed

### 2. Payables (Công nợ NCC)
- **Sheet ID**: `17tc-u4M1kvQJfbbCx37r67Mhzy9fhM1x26BADujXkRw`
- **14 tabs**: Armaf, Marvis, Vagisil, Dr.Althea, Hetras, Dermedic, DEOKLEAR, LA RIVE, ASTRID, PRORASO, ONCE, AFNAN, + 2 copy tabs
- **Doc ID format**: "ap_" + lowercase name (vd: "ap_armaf", "ap_marvis")
- **Mỗi tab có format khác nhau**:
  - Armaf: USD, Col C=Total, Col H-I=1st payment, Col K-L=2nd payment, Col N=Balance
  - Marvis: EUR, Col J-K=Invoice, Col M=Paid 1st, Col P=Paid 2nd, Col T=Balance
  - Others: Tương tự với Bank/Cus/Invoice/Paid/Balance columns
- **NCC còn nợ (12/2026)**: Armaf ($1.66M USD = 42.38 tỷ), Marvis (€236K = 6.75 tỷ)
- **Cách sync delta**: Đọc lại toàn bộ tab NCC (nhỏ, <100 rows mỗi tab) → tính lại tổng

### 3. Revenue (Doanh thu)
- **Sheet ID**: `1n_0q_c4Sx_ODA8rmiPEhkQ-fPzi2CxE51Wld8VIedvc`
- **Doc ID format**: "YYYY-MM_channel" (vd: "2026-01_si", "2026-11_ecom")
- **Fields**: month, channel, revenue, orders, period
- **416 docs** = 12 tháng × ~4 kênh (Sỉ, MT, GT, Ecom) × nhiều sub
- **Cách sync delta**: Chỉ đọc tháng hiện tại (đang chạy) → update docs tháng đó

### 4. P&L
- **Sheet ID**: `1B09Lv_wMoEub3hdKy3vwradQhtuD2vM3Lh4Ozzk3vC0`
- **Doc ID format**: "b2b_MM" / "b2c_MM" / "b2b_ytd" / "b2c_ytd"
- **Fields**: revenue, cogs, gross_profit, gross_margin, expenses, fixed_costs, variable_costs, other_income, net_profit, net_margin
- **22 docs** = 2 kênh × (11 tháng + YTD)
- **Cách sync delta**: Chỉ đọc tháng mới nhất + update YTD

### 5. Metrics (Tồn kho - từ ERP)
- **Source**: erp.tcr.vn API qua Playwright
- **Docs**: inventory_value, goods_in_transit, supplier_credits, inventory_summary
- **Chi tiết sync**: Xem memory/context/erp-sync-guide.md
- **QUAN TRỌNG**: LUÔN loại trừ "Kho hàng hóa" và "Kho hàng gửi bán"

## Quy trình Sync Nhanh (chỉ đọc thay đổi)

```
1. Receivables: Đọc sheet ngày mới nhất → batch update receivables collection
2. Payables: Đọc 14 tab NCC → update 12 docs payables collection  
3. Revenue: Đọc tháng hiện tại từ Revenue sheet → update pl_revenue
4. P&L: Đọc tháng mới nhất từ P&L sheet → update pl_pnl (monthly + ytd)
5. Metrics: Sync ERP → update metrics collection
6. Cash: Nhập thủ công qua app
7. Loans: Nhập thủ công qua app
```

## Lưu ý
- Số VN dùng dấu chấm phân cách hàng nghìn (3.194.319.487)
- Số quốc tế dùng dấu phẩy (3,194,319.487)
- Currency: Armaf=USD, Marvis/La Rive/Astrid/Once/Proraso=EUR, Vagisil=AUD, Afnan=AED, others=USD
- P&L chốt xong ngày 10 hàng tháng
- Snapshot tổng TS chốt ngày 15 và cuối tháng
