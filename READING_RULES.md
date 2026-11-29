# Quy tắc đọc báo cáo TCR — AI Office

## 1. Chọn đúng sheet
- File doanh thu (`1n_0q_c4Sx...`) có nhiều sheet trùng tên kiểu `KPI_T11` (2025) vs `KPI_T11_2026`.
- **LUÔN chọn sheet có hậu tố `_2026`** cho dữ liệu năm hiện tại.
- Trước khi đọc giá trị, kiểm tra dòng header (A1) xem ghi "THÁNG X/2026" hay "2025".

## 2. Đọc đúng dòng tổng
- Đọc dòng **"CỘNG"** (thường ở row 10) — đây là tổng chính thức.
- **KHÔNG tự cộng** các dòng channel rời rạc rồi kết luận — dùng số từ dòng CỘNG.
- Cross-check: tổng CỘNG = Sỉ + MT + Ecom + GT.

## 3. Kiểm tra tính hợp lý (Sanity Check)
- So sánh DT tháng mới với tháng trước.
- **Nếu chênh >15%**: DỪNG LẠI, kiểm tra lại trước khi ghi nhận.
- Lý do hợp lý cho chênh: mùa sale (11.11, 12.12), tháng Tết, tháng ngắn.
- Lý do KHÔNG hợp lý: "mới 3 tuần" mà không verify → phải hỏi lại hoặc đọc lại sau.

## 4. Xác nhận dữ liệu đủ tháng
- Kiểm tra dòng "Luỹ kế từ đầu tháng đến ngày báo cáo" — xem ngày cuối cùng có data.
- Nếu tháng chưa kết thúc và data chưa đủ: **GHI RÕ** "data đến ngày X/11, chưa đủ tháng".
- **KHÔNG ghi số chưa đủ tháng như là số chính thức** rồi gắn nhãn nhỏ "(3 tuần)".
- Nếu data chưa đủ: ước lượng cả tháng = (data hiện tại / số ngày có data) × số ngày trong tháng.

## 5. Offline channels có độ trễ
- **Ecom**: data tự động từ sàn, thường cập nhật nhanh (1-2 ngày).
- **Sỉ Online, MT, GT**: nhập thủ công, có thể trễ 3-7 ngày.
- Nếu Ecom đã đủ nhưng Sỉ/MT thấp bất thường → data chưa nhập xong, **PHẢI** đọc lại sau.

## 6. Quy tắc ghi nhận vào Master Data
- Chỉ ghi vào `cached_data.revenue` khi data **đủ tháng hoặc gần đủ** (>25 ngày).
- Nếu chưa đủ: ghi vào field riêng `partial_data` với ngày cắt.
- Khi cập nhật số mới, giữ lại số cũ trong changelog để so sánh.

## 7. Quy tắc đọc các báo cáo khác
- **BC Công nợ**: Luôn đọc sheet tháng mới nhất. Check dòng "Cộng" cuối cùng.
- **Ads Tracking**: Đọc cột "Tổng chi phí" tháng hiện tại. Cross-check với budget.
- **Salary**: Đọc sheet tổng hợp, không đọc sheet chi tiết từng NV.
- **Ecom Plan**: So Plan vs Actual cùng tháng. Variance >15% → cảnh báo.

## 8. Khi phát hiện sai
- Cập nhật ngay master data VÀ report.
- Ghi vào changelog lý do sai.
- Thông báo cho user trước khi sửa.

---
Quy tắc này áp dụng cho mọi lần đọc dữ liệu TCR. Cập nhật khi có thay đổi cấu trúc file.
