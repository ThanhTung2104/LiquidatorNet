# LiquidatorNet

LiquidatorNet gồm hai phần chạy độc lập: mô phỏng cạnh tranh thanh lý bằng Python và demo giao dịch hợp đồng trên Ethereum Sepolia. Kết quả mô phỏng không tự chuyển thành giao dịch blockchain.

## Chạy trên Windows

Giải nén ZIP vào một thư mục mới hoặc tải mã nguồn từ GitHub. Máy cần Python và Node.js; lần chạy đầu cần Internet để cài thư viện. Nhấp đôi `CHAY-LIQUIDATORNET.cmd` và giữ cửa sổ lệnh mở. Nếu trình duyệt không tự mở, sao chép địa chỉ localhost trong cửa sổ lệnh. Đóng cửa sổ để dừng. Tệp khởi động chấp nhận cả lệnh `py` lẫn `python` trên Windows.

Trong menu **Mô phỏng mô hình**, chọn Cấu hình, Mô phỏng, Lịch sử hoặc So sánh cơ chế. Chọn 1–30 người rồi bấm **Chạy thị trường**. Một kỳ mô phỏng dài 24 giây; mốc block 2 giây chỉ là mô phỏng, không đại diện thời gian xác nhận trên chuỗi. X/Y/Z lặp lại theo thứ tự khi tăng n. Tiền gửi Dp khởi tạo bằng tổng tiền gửi của tác nhân: 11.000 USDC với n=3 và 110.000 USDC với n=30; Cb, Cr và Fl khởi tạo 30.000 USDC mỗi bể.

## M0/M1/M2 và quyết định vốn

Tab So sánh cơ chế chạy ba chính sách với cùng hồ sơ, seed và trần ngân sách tối đa 90 USDC/kỳ cho M1/M2. M0 không có quỹ hỗ trợ. M1 chi thưởng sau thành công bằng `min(0,005 × q, ngân sách còn lại)`. M2 công bố trước đăng ký `h=min(0,5 × 20, 90/N_A)`, trong đó `N_A` là số tác nhân đủ sức vay Cr theo hạn mức và thanh khoản trước khi biết ai đăng ký. Chỉ người đăng ký nhận suất; phần không dùng không được chia lại. Nếu `N_A=0`, mức hỗ trợ và chi bằng 0. Với n=30 và tất cả đủ điều kiện, h=3 USDC/người.

Khảo sát dùng ba điều kiện chuẩn: (gas, Fl) = (2, 30.000), (160, 30.000), (2, 5.000) USDC. Đường giá chuẩn trong kỳ là 1.800/1.700/1.600 USDC tại giây 0/8/16. Độ trễ phản ứng có seed riêng cho từng tác nhân và dao động ±10%; độ trễ node cũng được giả lập. Bộ số liệu chính trong `ket_qua_khao_sat/` dùng cấu hình `baseline-2026-11-29`, tắt cập nhật xác suất học (`enable_prob_learning=false`). Bộ dữ liệu có cấu hình khác được lưu ở `ket_qua_khao_sat/bo_du_lieu_tham_khao_2026-11-28/` để đối chiếu; không trộn hai bộ vào cùng kết luận.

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
python backend\xuat_log_c01.py --policy M2 --n 30 --seeds 1 2 3
```

Frontend dùng React/Vite, backend dùng FastAPI. Sau khi sửa frontend, chạy `npm.cmd run build` để cập nhật `dist`. Khi phát triển bằng Vite, chạy backend trên cổng 8010 và `npm.cmd run dev` ở terminal khác.

## Tệp kết quả và giới hạn

`ket_qua_khao_sat/` chứa CSV, bảng tổng hợp và metadata của bộ khảo sát chính. `kiem_thu_local/` chứa bằng chứng kiểm thử hợp đồng trên Hardhat local, không phải giao dịch Sepolia. `contracts/` chứa mã hợp đồng, kiểm thử và script; `src/testnet/` chứa ABI và địa chỉ testnet công khai. Hướng dẫn thao tác testnet nằm trong `TESTNET_PANEL.md`.

Repo tập trung vào mã nguồn và kết quả kỹ thuật. Báo cáo, slide và ảnh nghiệm thu được quản lý riêng. Nếu sửa mô hình sau khi chốt số liệu, cần ghi phiên bản, chạy lại khảo sát và kiểm tra tài chính trước khi dùng kết quả mới.
