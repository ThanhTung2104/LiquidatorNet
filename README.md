# LiquidatorNet cục bộ

## Chạy trên Windows

Giải nén toàn bộ ZIP vào thư mục mới. Nhấp đôi `CHAY-LIQUIDATORNET.cmd` và giữ cửa sổ lệnh mở. Cần Windows có Python (lệnh `py`); lần đầu cần Internet để cài thư viện. Trình duyệt sẽ mở địa chỉ localhost. Nếu trình duyệt không tự mở, sao chép địa chỉ trong cửa sổ lệnh. Đóng cửa sổ để dừng.

Trong tab Mô phỏng, chọn 1–30 người rồi bấm Chạy thị trường. Một kỳ mô phỏng dài 24 giây; mốc block 2 giây chỉ là mô phỏng, không đại diện thời gian xác nhận chain. X/Y/Z giữ nguyên và lặp lại theo thứ tự khi tăng n. Tiền gửi Dp được khởi tạo bằng tổng tiền gửi của các tác nhân: 11.000 USDC với n=3 và 110.000 USDC với n=30; Cb, Cr và Fl khởi tạo 30.000 USDC mỗi bể.

## M0/M1/M2 và quyết định vốn

Tab So sánh cơ chế chạy ba chính sách với cùng hồ sơ, seed và trần ngân sách tối đa 90 USDC/kỳ cho M1/M2. M0 không có quỹ hỗ trợ. M1 chi thưởng sau thành công bằng `min(0,005 × q, ngân sách còn lại)`. M2 công bố trước đăng ký `h=min(0,5 × 20, 90/N_A)`, trong đó `N_A` là số tác nhân đủ sức vay Cr theo hạn mức và thanh khoản trước khi biết ai đăng ký. Chỉ người đăng ký nhận suất; phần không dùng không được chia lại. Nếu `N_A=0`, mức hỗ trợ và chi bằng 0. Với n=30 và tất cả đủ điều kiện, h=3 USDC/người.

Khảo sát dùng ba điều kiện chuẩn: (gas, Fl) = (2, 30.000), (160, 30.000), (2, 5.000) USDC. Đường giá chuẩn trong kỳ là 1.800/1.700/1.600 USDC tại giây 0/8/16. Độ trễ phản ứng có seed riêng cho từng tác nhân và dao động ±10%; độ trễ node cũng được giả lập. Bộ số liệu chính trong `ket_qua_khao_sat/` dùng cấu hình `baseline-2026-11-29`, tắt cập nhật xác suất học (`enable_prob_learning=false`). Bản Châu Anh với thiết lập khác được lưu riêng ở `ket_qua_khao_sat/ban_chau_anh_28_11/` để đối chiếu, không trộn vào kết luận của bộ chính.

## Quyết toán, giới hạn và phạm vi

Live và khảo sát dùng chung quyết toán ở giây 24. Cb tính lãi đơn 3,25%/năm, Cr 8%/năm; thời gian tính từ timestamp vay tới timestamp trả. Cb/Cr theo dõi riêng, chỉ vay phần thiếu để tổng tiền sẵn có đạt q, không vượt hạn mức còn lại. Trả nợ ưu tiên lãi trước gốc như hợp đồng Cb; toàn bộ tiền trả (cả lãi và gốc) được hoàn vào thanh khoản bể, nhưng dư nợ gốc chỉ giảm theo phần gốc thực trả. Nếu ví thiếu thì giữ phần nợ chưa trả và ghi `Pending cuối kỳ`. `gain` trừ gas đã phát sinh (kể cả giao dịch mô phỏng bị hoàn tác), không ghi nhận tiền vay/rút tiền là thu nhập và trừ nghĩa vụ vay còn lại. Chỉ số này chưa tính lãi tiền gửi, chi phí cơ hội hoặc mọi chi phí kinh tế khác, nên không phải lợi nhuận kinh tế đầy đủ.

EV tại thời điểm quan sát chỉ tính lãi dự kiến trên thời gian còn lại tới giây 24; quyết toán dùng timestamp vay/trả thực trong mô phỏng.

Testnet Sepolia là trang riêng, ngang cấp với Mô phỏng mô hình. Menu trên cùng có hai trang vốn O và vốn Cb. Hai deployment dùng cấu hình hợp đồng riêng, không dùng chung trạng thái ví hoặc cơ hội C01. Giao dịch chỉ thành công khi receipt có status=1; hash, block và gas lấy từ receipt thật. Lịch sử và tiến trình giao dịch trên web chỉ theo dõi phiên đang mở; tải lại trang sẽ không khôi phục danh sách giao dịch cũ. Phạm vi hợp đồng testnet không triển khai đủ 5 nguồn, M0/M1/M2 hoặc ABM 30 tác nhân. Không gửi giao dịch khi chưa xác nhận mạng/ví và chi phí test ETH.

## Kiểm tra và tái lập

Từ thư mục repo, chạy:

```powershell
python -m unittest backend.kiem_tra_hien_trang backend.test_agent_count
npm.cmd run build
npm.cmd run build -- --config vite.testnet.config.js
```

Xuất log theo seed, cơ chế và n:

```powershell
.\.venv\Scripts\python.exe backend\xuat_log_c01.py --policy M2 --n 30 --seeds 1 2 3
```

Frontend dùng React/Vite, backend dùng FastAPI. Sau khi sửa frontend, chạy `npm.cmd run build` để cập nhật `dist`. Khi phát triển bằng Vite, chạy backend trên cổng 8010 và `npm.cmd run dev` ở terminal khác.

## Bàn giao và giới hạn còn lại

Các script đối chiếu trong `backend/` và kiểm thử ở trên là nguồn kiểm chứng của mã hiện tại. Chưa có trong repo bộ báo cáo tổng hợp, slide, kịch bản demo, video/ảnh nghiệm thu 4 tab hoặc bảng đối chiếu toàn bộ tài liệu đặc tả; không xem các mục đó là đã bàn giao. Thay đổi mã sau khi chốt số liệu phải được ghi phiên bản và chạy lại kiểm tra tài chính trước khi dùng số liệu.
