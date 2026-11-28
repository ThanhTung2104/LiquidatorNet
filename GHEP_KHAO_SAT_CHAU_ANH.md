# Ghép khảo sát Châu Anh — 29/11/2026

## Đã ghép

- src/Survey.jsx: giao diện bộ lọc điều kiện/cơ chế/seed, bảng dữ liệu, trung bình, nạp và xuất CSV, chạy ba điều kiện qua API.
- backend/chay_khao_sat_180.py và phan_tich_khao_sat.py: chạy ba bộ 60 lượt và lập bảng mean/SD/min/max, chênh lệch cùng seed. Sửa hỗ trợ Unicode terminal Windows.

## Giữ lại từ bản chung

Giữ abm.py/live.py/experiment.py đã sửa của Trang và cấu hình chuẩn mới (học xác suất tắt, phản ứng 100 ms). Giữ SC, ABI, địa chỉ và testnet của Tùng. Không chép backend cũ, .git, node_modules, cấu hình Vite cũ hoặc CSV cũ từ ZIP.

## Metadata và xử lý dữ liệu

- Backend survey bổ sung eligible_count từ trường eligible thật, budget_b và provenance; giữ API trả danh sách để tương thích.
- survey_metadata.py lấy commit Git, working_tree_dirty và SHA256 từng tệp backend cùng source_digest tổng. Metadata ghi baseline-2026-11-29, hai cờ False, kỳ 24 giây, giá, lãi và luật vay phần thiếu.
- Script lưu source_hashes trong metadata_tham_so.json, kiểm tra 180 khóa duy nhất và nguồn không thay đổi giữa các điều kiện.
- UI bỏ commit c1a82a3 gắn cứng, dùng metadata backend; bỏ tự nạp CSV cũ. Nhập CSV phải có source_digest và cấu hình baseline; metadata CSV giữ theo từng dòng, không lấy n/seed từ biểu mẫu có thể đã đổi.
- Sửa tiêu đề phân tích: lớn hơn/nhỏ hơn không mặc nhiên nghĩa là tốt hơn/kém hơn cho mọi chỉ tiêu.

## Kiểm tra

20 kiểm thử Python đạt; Vite build thành công. Đã chạy mới đủ 180 lượt và tạo bảng tổng hợp. Kiểm tra khóa duy nhất, hai cờ False, N_A=30, chi không vượt trần và hash nguồn khớp.

Kết quả ở ket_qua_khao_sat/. Đây là bộ chạy xác minh sau ghép, working_tree_dirty=True vì chưa commit; chưa gọi là bản nộp cuối. Sau khi chốt/commit nguồn cần chạy lại để gắn đúng commit cuối. Chưa kiểm tra giao diện bằng thao tác trình duyệt; backend đang mở trước đó cần khởi động lại để nhận code mới.

## Cập nhật sau khi chốt nguồn
Đã commit nguồn tại c4db6cc và chạy lại đủ 180 lượt. Bộ kết quả hiện tại gắn commit c4db6cc92653a7f550d492f531651b61d90fd586, working_tree_dirty=False; mã nguồn khớp source_digest và không trùng tổ hợp điều kiện/seed/cơ chế. Thông tin bộ chạy thử phía trên là lịch sử trước khi chốt. Kết quả được lưu bằng commit riêng sau commit nguồn; đây là cách giữ khả năng truy vết, không phải sai lệch phiên bản. Chưa push lên GitHub hoặc gộp main.
