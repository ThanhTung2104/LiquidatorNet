# LiquidatorNet cục bộ
## Chạy trên Windows
Giải nén toàn bộ ZIP vào thư mục mới. Nhấp đôi CHAY-LIQUIDATORNET.cmd và giữ cửa sổ lệnh mở. Cần Windows có Python (lệnh py); lần đầu cần Internet để cài thư viện. Trình duyệt sẽ mở địa chỉ localhost. Nếu trình duyệt không tự mở, sao chép địa chỉ trong cửa sổ lệnh. Đóng cửa sổ để dừng.

Trong tab Mô phỏng, chọn 1–30 người rồi bấm Chạy thị trường. Đồng hồ chạy đến 24 giây. Sau khi đổi số người, bấm Chạy lại từ đầu. Tab Lịch sử có bộ lọc cơ hội và tác nhân. Bắt đầu với M0, S0 và thông số mặc định để thấy một ca thành công.

## So sánh
Tab So sánh cơ chế có phép chạy chi tiết cho một seed và khảo sát nhiều seed với CSV. Cả hai dùng số người đang chọn. Khảo sát chạy khoản vay chuẩn 10 WETH, nợ 15.000 USDC, giá 1.800–1.700–1.600. Gas và mức giới hạn flash lấy từ biểu mẫu của phép so sánh. Trần ngân sách M1 và M2 là 90 USDC cho mỗi kỳ. Các hồ sơ X/Y/Z lặp lại đến n. Độ trễ dùng seed; xác suất thắng dự kiến trong hàm quyết định là giả định của mô hình. Kết quả mô phỏng không phải giao dịch trên blockchain.

## Thiết lập minh họa ở màn trực tiếp
S1 gợi ý gas 160 USDC, S2 giới hạn flash 5.000, S3 gợi ý đường giá giảm ở giây 8 và 16, S4 dùng dự trữ AMM bằng 1/10 mức chuẩn. Có thể chỉnh gas và đường giá tại màn mô phỏng. Quyết định đăng ký trước kỳ được ước lượng trên ba tình huống chuẩn của mô hình. Mỗi tiến trình phục vụ một buổi mô phỏng dùng chung giữa các tab trình duyệt.

## Sửa mã
Frontend dùng React/Vite, backend dùng FastAPI. Sau khi sửa frontend, chạy npm ci rồi npm run build để cập nhật dist cho bộ chạy Windows. Khi phát triển bằng Vite, chạy backend trên cổng 8010 và npm run dev ở terminal khác. Chạy python -m unittest backend.test_agent_count sau khi cài backend/requirements.txt.
