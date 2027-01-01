# Zalo Assistant - Xử lý Task Queue từ Zalo Bot

Skill này xử lý các tác vụ phức tạp được gửi từ Zalo Bot thông qua Google Sheet Task Queue.

## Khi nào dùng
- Scheduled task fire với prompt chứa "zalo-task-queue"
- User yêu cầu kiểm tra task queue từ Zalo

## Quy trình
1. Đọc Google Sheet Task Queue (ID trong config) - tab "tasks"
2. Lọc các task có status = "new"
3. Xử lý từng task theo type:
   - **send_email**: Soạn và gửi email qua Gmail connector
   - **erp_query**: Truy vấn ERP (erp.tcr.vn) và trả kết quả
   - **create_report**: Tạo báo cáo từ dữ liệu Google Sheets
   - **check_inventory**: Kiểm tra tồn kho trên ERP
   - **other**: Xử lý theo mô tả
4. Ghi kết quả vào cột "response" của task
5. Cập nhật status = "done"

## Cấu trúc Task Queue Sheet
| Cột | Nội dung |
|-----|---------|
| A | timestamp |
| B | sender |
| C | message (tin nhắn gốc) |
| D | task_type |
| E | description |
| F | priority (normal/urgent) |
| G | status (new/processing/done/error) |
| H | response |
| I | processed_at |

## Quy tắc
- Task urgent xử lý trước
- Ghi response ngắn gọn (bot sẽ gửi qua Zalo)
- Nếu lỗi, ghi status = "error" kèm lý do
- LUÔN loại trừ "Kho hàng hóa" và "Kho hàng gửi bán" khỏi tồn kho
- Khoản vay trung hạn cá nhân KHÔNG tính vào dư nợ công ty

## Connectors cần
- Google Sheets (đọc/ghi task queue + data sheets)
- Gmail (gửi email nếu task yêu cầu)
- Google Drive (đọc file nếu cần)
