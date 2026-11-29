# TestnetPanel — bàn giao cho Trang

Trang riêng dùng bộ hợp đồng Sepolia triển khai ngày 26/11/2026. Cấu hình và ABI công khai tại src/testnet/. Không chứa khóa riêng.

Chạy tại thư mục frontend trên Windows:

```powershell
npm.cmd run dev -- --host 127.0.0.1
```

Mở địa chỉ Vite in ra, thêm /testnet.html. Dùng Chrome có MetaMask, chọn ví Cb và Ethereum Sepolia. Kết nối/làm mới để đọc số dư. Lần lượt approve WETH, gửi thế chấp, vay, approve USDC cho thanh lý, thanh lý/swap, approve trả nợ, trả nợ, rút thế chấp. Mỗi thao tác cần người dùng xác nhận trong MetaMask.

Thanh điều hướng chính có hai menu: **Mô phỏng mô hình** (Cấu hình, Mô phỏng, Lịch sử, So sánh cơ chế) và **Testnet Sepolia** (Vốn O, Vốn Cb). Testnet là trang riêng để không trộn dữ liệu mô phỏng với giao dịch thật. O và Cb là hai deployment riêng, mỗi lần chỉ hiển thị và đọc trạng thái một bộ. Chuyển trang không tự gửi giao dịch. Bấm **Kết nối ví MetaMask / Làm mới** để đọc trạng thái ví trên deployment đang chọn. Tiến trình giao dịch ở cuối trang chỉ sáng lên với kết nối ví phù hợp hoặc receipt thành công trong phiên đang mở.

C01 chỉ có một người thắng trong mỗi deployment; thanh lý bằng ví Cb sẽ đóng ID của bộ Cb, còn bộ O có trạng thái hợp đồng riêng. Bộ O có thể mở trực tiếp bằng `testnet.html?deployment=second`; chỉ ví Deploy của bộ này thấy nút bật/tắt lỗi swap. Chưa có nút quản trị tạo lại C01 hoặc chạy nghiệm thu tự động trên trang. Không deploy lại toàn bộ chỉ để thử nút.

Build toàn bộ bằng `npm.cmd run build`; đầu ra `dist` chứa cả `index.html` và `testnet.html` để bộ chạy Windows phục vụ được cả hai khu vực. Có thể build riêng trang testnet bằng `npx vite build --config vite.testnet.config.js`; đầu ra dist-testnet. Trạng thái mô phỏng Python và trạng thái/receipt Sepolia được lưu riêng. Dependency ethers@6.17.0 đã được thêm vào package frontend.

Trang kiểm tra tài khoản/mạng lại trước mỗi thao tác. Sau đổi ví bấm Làm mới. Giao dịch đang chờ hiển thị hash/explorer; receipt status, block và gas lấy từ giao dịch thật. Chỉ receipt status=1 được coi là thành công. Lịch sử UI chưa lưu qua reload; sử dụng explorer để bàn giao bằng chứng. Slippage 1%, deadline 10 phút. Luồng Cb trên bộ thứ nhất và luồng O trên bộ thứ hai đã được nghiệm thu qua giao diện ngày 26–27/11/2026. Ca thiếu vốn, ID đóng và swap lỗi bị chặn trước khi gửi, vì vậy không có receipt thất bại trên Sepolia. Xem `Ban_giao_testnet/` nếu thư mục bàn giao có trong gói phân phối.
