# Memory

## Me
Nguyễn Văn Đồng, CEO TCR Holdings. Quản lý hệ thống phân phối mỹ phẩm, nước hoa.

## Hệ thống Công ty TCR
| Mã | Công ty | Vai trò |
|----|---------|---------|
| **TCR-DIST** | CT CP TCR Distributing | Phân phối chính |
| **SAKA** | CT TNHH PP Saka Beauty | Phân phối |
| **AURA** | CT TNHH TM & DV Aura Link | Phân phối |
| **ROOCARE** | CT TNHH PP RooCare | Phân phối |
| **TTC** | CT TNHH PT TM & DV TTC | Thương mại |
| **TTC-FRA** | CT TNHH XNK & DV TTC-FRA | XNK |
| **HOLDINGS** | CT CP TĐ TCR Holdings | Holding |
| **ASTRID** | ASTRID - Công ty RooCare | Brand |

## Thương hiệu
Armaf, Hetras, Marvis, Vagisil, Dr.Althea, Deoklear, Dermedic, Proraso, Larive, DMD, Astrid, Manhae, Etiaxil, EL Ganso

## ERP
- **URL**: erp.tcr.vn | API: tcr-be-prod.fansipanlabs.com/v1
- **Sync method**: Playwright request API
- **Cache**: erp-data-cache.json (updated 2026-12-11)
- **Chi tiết sync**: memory/context/erp-sync-guide.md

## Quy tắc bắt buộc
- **LUÔN loại trừ "Kho hàng hóa" và "Kho hàng gửi bán"** khỏi tính toán tồn kho
- Email cá nhân là PRIVATE - không chia sẻ ra ngoài
- File base-tokens.json là SENSITIVE - không commit
- ERP credentials lưu riêng trong scratchpad - không commit

## Dữ liệu nhanh (2026-12-11)
| Chỉ số | Giá trị |
|--------|---------|
| DT T12 (1-11/12) | 11.45 tỷ / 605 đơn |
| DT T11 | 50.73 tỷ / 1,642 đơn |
| Tồn kho | 5.22M units / 8,717 SKU |
| Sản phẩm | 2,229 |
| Khách hàng | 5,000+ |
| NCC | 1,000+ |

## Google Sheets tham chiếu
| Tên | ID |
|-----|----|
| Revenue | 1n_0q_c4Sx_ODA8rmiPEhkQ-fPzi2CxE51Wld8VIedvc |
| Công nợ hàng ngày | 1GKYFnfqhQYNT-DLcXOgNN75isdkBEk9lQE94_Z53DvA |
| Công nợ NCC | 17tc-u4M1kvQJfbbCx37r67Mhzy9fhM1x26BADujXkRw |
| CMS Ecom T11 | 1hgApU2lgx00e2L4IEV_Cbte2cov7xXkBZQa41E7iQLA |
| CMS Ecom Aff T10+T11 | 1bNoYl6eb54bdUoWWxNQBri4sBtCMu63cwzbyOdHFM5M |

## Preferences
- Giao tiếp bằng tiếng Việt
- Gọi anh/em (anh = user, em = Claude)
- Dashboard artifact cho báo cáo
→ Full context: memory/
