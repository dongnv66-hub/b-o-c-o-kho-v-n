# TCR Treasury - Quản trị Dòng tiền

App quản trị dòng tiền cho hệ thống TCR Holdings.

## Link App

**Live**: https://claude.ai/artifact/HyhL3HvmM4TfUsJn7csv96

**Artifact slug**: `897cb90d-33ec-4611-82a6-15055a3074c9`

## Tính năng (8 tabs)

| Tab | Mô tả |
|-----|-------|
| Tổng quan | KPI strip, biểu đồ xu hướng, cảnh báo CFO |
| Dòng tiền | Số dư ngân hàng, kế hoạch dòng tiền 13 tuần |
| Phải thu | Công nợ khách hàng theo công ty |
| Phải trả | Công nợ nhà cung cấp 14 NCC |
| Vay | Các khoản vay ngân hàng (loại trừ vay cá nhân) |
| Định mức | Ngưỡng cảnh báo tài chính |
| Nhà Đạt | Quản lý BĐS, VAT, tồn kho |
| P&L | Doanh thu, lợi nhuận theo kênh |

## Nguồn dữ liệu

- **Google Sheets**: Số dư NH, công nợ KH/NCC, doanh thu, P&L
- **ERP API**: Tồn kho, hóa đơn (tcr-be-prod.fansipanlabs.com/v1)
- **Artifact DB**: 14 collections persistent data

## Collections (14)

`cash_daily`, `receivables`, `payables`, `loans`, `thresholds`, `metrics`, `transactions`, `nhadat`, `bb_debts`, `bb_payments`, `bb_inventory`, `pl_revenue`, `pl_config`, `pl_pnl`

## Lịch đồng bộ

| Tần suất | Dữ liệu |
|----------|---------|
| Hàng ngày | cash_daily, receivables, revenue |
| Hàng tuần | inventory_value, loans |
| 2x/tháng | payables, cashflow_13w |
| 1x/tháng | pl_pnl (sau ngày 10) |

## Tech Stack

- HTML/CSS/JS single-page app
- Chart.js (CDN)
- Claude Artifact DB (`claude.use('db')`)
- Space Grotesk + Inter fonts
- Dark-first responsive design

## Chi tiết sync

Xem `memory/context/treasury-data-sync.md`
