# Chuẩn bị triển khai Ethereum Sepolia

## Trạng thái

Đã triển khai hai bộ hợp đồng trên Sepolia ngày 26/11/2026; mỗi manifest có chainId 11155111, status deployed_and_seeded và 19 receipt triển khai/seed thành công. Bộ thứ nhất đã chạy luồng Cb; bộ thứ hai đã chạy luồng O và kiểm tra thiếu vốn, swap lỗi. Xem `Ban_giao_testnet/` để lấy ảnh, hash giao dịch và giới hạn bằng chứng. Không chạy lại script deploy khi khởi động lại máy: mỗi lần chạy sẽ tạo bộ hợp đồng mới và tốn gas.

## 1. Chuẩn bị ba tài khoản demo

- Deployer: triển khai hợp đồng, mint token, quản lý oracle/AMM mock.
- Cb borrower: nhận 1.500 mock USDC + 15 mock WETH; sau này gửi thế chấp, vay, thanh lý, trả nợ trên web.
- O wallet: nhận 10.000 mock USDC để demo vốn sẵn có.

Ba địa chỉ khác nhau, đều là ví bạn kiểm soát. Dùng ví demo riêng; không dùng private key Hardhat mặc định công khai trên mạng thật. Không gửi seed phrase/private key qua chat hoặc đưa vào thư mục bàn giao.

Chuyển ví sang Ethereum Sepolia, chain ID 11155111. Xin Sepolia test ETH cho cả ba địa chỉ qua faucet trong danh sách Ethereum chính thức: https://ethereum.org/developers/docs/networks/#sepolia. Deployer cần gas cho 19 giao dịch triển khai/seed; hai ví còn lại cần gas thao tác demo. Không ấn định một mức ETH bảo đảm đủ vì gas thay đổi. MockWETH thế chấp không thay cho ETH trả gas.

## 2. Lưu RPC và khóa deployer trên máy

Trong Ubuntu:

```bash
cd ~/LiquidatorNet/contracts
npx hardhat keystore set SEPOLIA_RPC_URL
npx hardhat keystore set SEPOLIA_PRIVATE_KEY
```

Nhập URL RPC Ethereum Sepolia và khóa riêng của ví deployer tại prompt của Hardhat, không gõ khóa vào câu lệnh hoặc gửi cho trợ lý. Keystore của Hardhat lưu giá trị mã hóa và có thể hỏi mật khẩu. Toolbox hiện có đã tích hợp plugin keystore. Hai ví người demo không cần đưa khóa vào script triển khai.

Nguồn: https://hardhat.org/docs/guides/configuration-variables

Thiết lập **địa chỉ công khai**, thay phần mẫu bằng địa chỉ thực:

```bash
export DEMO_BORROWER_ADDRESS='0x_DIA_CHI_VI_CB'
export DEMO_O_ADDRESS='0x_DIA_CHI_VI_O'
```

## 3. Kiểm tra chỉ đọc

```bash
npx hardhat run scripts/check-sepolia.ts
```

Kiểm tra đúng mạng, ba địa chỉ và số dư ETH. Lệnh không gửi giao dịch. Số dư lớn hơn 0 chưa bảo đảm đủ gas cho cả lượt triển khai. Không chụp màn hình prompt nhập khóa để bàn giao.

## 4. Chạy thử trên máy

```bash
npx hardhat compile
npx tsc --noEmit
npx hardhat test
DEPLOY_TO_SEPOLIA=0 npx hardhat run scripts/deploy-sepolia.ts
```

Script mặc định dùng localEvidence (31337), ba ví local có sẵn. Chỉ khi DEPLOY_TO_SEPOLIA=1 mới chọn mạng Sepolia. Script không dựa vào --network của CLI để chọn mạng.

Compiler 0.8.34 được cấu hình evmVersion paris ở cả profile default/production, tránh phụ thuộc opcode mới hơn cần thiết cho demo. Dùng cùng profile khi kiểm thử và triển khai; ví dụ ở đây dùng default.

## 5. Triển khai thật khi đã kiểm tra ví và gas

```bash
DEPLOY_TO_SEPOLIA=1 npx hardhat run scripts/deploy-sepolia.ts
```

Lệnh này gửi giao dịch và tiêu test ETH. Nó deploy sáu hợp đồng, seed AMM/S0/Cb/ví demo, mở C01 nhưng **chưa vay hoặc thanh lý**. Không tự chuyển ETH từ deployer cho các ví khác. Script chờ receipt thành công cho từng giao dịch; không ép tốc độ mạng theo 24 giây hoặc block 2 giây.

## 6. File bàn giao

Mỗi lần chạy có thư mục deployments/sepolia-<UTC> hoặc deployments/rehearsal-<UTC>:

- manifest.json: mạng, chain ID, ba địa chỉ ví, địa chỉ hợp đồng, hash giao dịch, receipt và link explorer (chỉ Sepolia).
- abi/: ABI của sáu loại hợp đồng.
- frontend-config.json: mạng, địa chỉ, ABI path, decimals và ID C01. Chỉ tạo khi seed và kiểm tra cuối hoàn tất.
- build-inputs.json: dấu vân tay cấu hình, lockfile và script; manifest còn lưu SHA-256 bytecode triển khai.

Không export RPC/private key vào bộ bàn giao. Bản rehearsal là local tạm thời, không dùng địa chỉ đó cho web Sepolia.

Nếu giao dịch chờ hơn 180 giây, script dừng với manifest incomplete_check_receipts_before_retry. Hash đã lưu có thể vẫn xác nhận sau đó. Không chạy lại ngay: kiểm tra explorer/receipt và bước cuối trước. Script chưa có tự động resume, chạy lại sẽ deploy bộ hợp đồng mới và tốn thêm gas.

## Sau khi deploy

Gửi Trang ABI, frontend-config và hai manifest công khai trong `Ban_giao_testnet/`. Luồng Cb và O đã có receipt thành công trên Sepolia. Ca thiếu vốn, ID đóng và swap lỗi trên web bị chặn trước khi gửi; dùng ảnh và kiểm tra trạng thái làm bằng chứng giao diện, không ghi là có receipt thất bại trên Sepolia. Các ca revert có receipt và kiểm tra rollback trong bộ bằng chứng Hardhat local, chain ID 31337.

Nguồn mạng: https://github.com/eth-clients/sepolia ; https://ethereum.org/developers/docs/networks/
