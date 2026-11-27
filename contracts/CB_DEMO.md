# Cb demo — hướng dẫn và bảng giao tiếp

## Đã làm

- MockUSDC (6 decimals), MockWETH (18 decimals); chỉ deployer được mint.
- MockOracle: giá WETH theo USDC, 8 decimals; chỉ deployer được đổi giá, giá phải dương.
- CollateralFundingPool: gửi thế chấp, vay, tính lãi, trả một phần/toàn bộ, rút khi hết nợ.
- Kiểm thử cục bộ bằng Hardhat trong Ubuntu WSL. Chưa deploy Sepolia.

MockWETH chỉ là token giả lập, không wrap/unwrap ETH. ETH trả gas là tài sản riêng.

## Chạy lại

Trong terminal Ubuntu:

```bash
cd ~/LiquidatorNet/contracts
npx hardhat compile
npx tsc --noEmit
npx hardhat test
```

Nguồn mã cũng có bản sao trong dự án Windows. Không chép node_modules giữa hai hệ điều hành.
Kiểm thử tự tạo blockchain và dữ liệu mới; không tạo giao dịch trên Sepolia.

## Luật Cb đã triển khai

- LTV cố định 60%. Giá trị thế chấp quy sang USDC làm tròn xuống, hạn mức 60% tiếp tục làm tròn xuống.
- Tổng gốc + lãi hiện tại + khoản vay mới phải không vượt hạn mức.
- Lãi đơn cố định 3,25%/năm trên dư nợ gốc, một năm = 365 ngày; không tính lãi trên lãi.
- Trước mỗi vay/trả, chốt lãi từ timestamp gần nhất. Không ép blockchain chạy theo 24 giây của Python.
- Phần lẻ dưới 0,000001 USDC được giữ bằng interestRemainder với mẫu số `365 days * 10000`.
- getPosition trả debtUsdc là số tiền tất toán làm tròn lên; sai khác với lãi chính xác nhỏ hơn 0,000001 USDC.
- Trả một phần: trả lãi nguyên đơn vị trước, rồi giảm gốc; lãi lẻ tiếp tục được giữ. Nếu chỉ còn lãi lẻ, vẫn còn nợ 1 đơn vị USDC cơ sở.
- Trả toàn bộ: làm tròn lãi lên một lần và xóa số dư lãi lẻ. maxAmount dư không bị lấy thêm.
- Trả nợ phục hồi thanh khoản thực của bể. Thiếu số dư hoặc approve thì giao dịch revert, nợ không bị xóa.
- Chỉ rút thế chấp khi gốc và lãi bằng 0. Giá giảm chặn vay thêm nếu vượt hạn mức, vẫn cho trả nợ.
- Không có hàm xóa nợ khi giao dịch thanh lý khác thất bại.

## Bảng giao tiếp

Mọi amount là số nguyên theo decimals, không truyền số thực. `Position` gồm collateralWeth (18), principalUsdc (6), accruedInterestUsdc (6, làm tròn xuống), interestRemainder (tử số), lastAccrualTimestamp (giây).

| Thao tác/hàm | Người gọi và đầu vào | Kết quả/điều kiện | Event/lỗi chính |
|---|---|---|---|
| MockOracle(initialPrice) | Deployer; giá 8 decimals, S0 = 1800 × 10^8 | Giá > 0 | PriceUpdated; InvalidPrice |
| oracle.setPrice(newPrice) | Chỉ deployer | Cập nhật giá demo | PriceUpdated; OnlyOwner, InvalidPrice |
| CollateralFundingPool(usdc,weth,oracle) | Deployer; ba địa chỉ đã deploy | Kiểm decimals 6/18/8 | InvalidConfiguration |
| token.mint(to,amount) | Chỉ deployer token | Seed 30.000 USDC trực tiếp cho pool; 1.500 USDC và 15 WETH cho người vay | Transfer; OnlyMinter |
| weth.approve(pool,amount) | Người vay | Cho pool quyền nhận thế chấp | Approval |
| depositCollateral(amount) | Người vay; WETH 18 decimals | Khóa WETH trong pool, amount > 0 | CollateralDeposited; ZeroAmount, lỗi ERC20 |
| borrowLimit(account) | Bất kỳ; địa chỉ | Hạn mức tổng theo USDC 6 decimals | InvalidPrice |
| availableLiquidity() | Bất kỳ | Số dư USDC thực của pool | — |
| borrow(amount) | Người vay; USDC 6 decimals | Kiểm hạn mức và thanh khoản, chuyển USDC tới người vay | Borrowed; ZeroAmount, BorrowLimitExceeded, InsufficientLiquidity |
| getPosition(account) | Bất kỳ; địa chỉ | (Position, debtUsdc), gồm lãi tới timestamp hiện tại; đọc không sửa state | — |
| usdc.approve(pool,maxAmount) | Người vay | Cho pool quyền nhận trả nợ | Approval |
| repay(maxAmount) | Người vay; USDC 6 decimals | Trả min(maxAmount,nợ hiện tại), trả về paid | Repaid(account,paid,principalPaid,interestPaid); ZeroAmount, NoDebt, lỗi ERC20 |
| withdrawCollateral(amount) | Người vay; WETH 18 decimals | Chỉ khi hết nợ và đủ thế chấp | CollateralWithdrawn; ZeroAmount, OutstandingDebt, InsufficientCollateral |

Giao dịch revert không để lại event thành công. Khi tích hợp web phải chờ receipt thành công.
getPosition là báo giá tại thời điểm đọc; khi gửi giao dịch sau đó, lãi có thể tăng. Dùng maxAmount đủ cho thời điểm thực thi; hợp đồng chỉ lấy số thực nợ. Không dùng Number JavaScript cho lượng token; dùng bigint/parseUnits.

## Ví dụ kiểm chứng

Giá 1.800 USDC/WETH, thế chấp 15 WETH => hạn mức 16.200 USDC.

| Mốc | Ví người vay (USDC) | Bể (USDC) | Nợ |
|---|---:|---:|---:|
| Trước vay | 1.500 | 30.000 | 0 |
| Vay 7.500 | 9.000 | 22.500 | 7.500 |
| Sau 24 giây, chưa trả | 9.000 | 22.500 | 7.500,000186 khi tất toán |
| Sau 365 ngày, chưa trả (ca độc lập) | 9.000 | 22.500 | 7.743,75 |
| Trả toàn bộ ở mốc 365 ngày | 1.256,25 | 30.243,75 | 0 |

Sau trả nợ, người vay rút lại 15 WETH. Ví dụ này chỉ có vay và trả, chưa có thu nhập thanh lý/swap. Test dùng vm.warp để tiến thời gian; không cần chờ một năm thật.

## Giới hạn và phần tiếp theo

- Đây là mô hình demo với đúng hai token mock; không hỗ trợ token thu phí, rebasing hoặc tài sản thật.
- Oracle do người demo điều khiển; chưa có feed thực, kiểm độ mới hay chống thao túng.
- Bể được seed trực tiếp; chưa có nghiệp vụ người gửi tiền, rút vốn của bên cấp vốn, lãi tiền gửi hoặc thanh lý thế chấp của người vay Cb.
- Tiền vay chuyển vào ví người vay; chưa có tài khoản chuyên dụng cưỡng chế tách từng nguồn vốn trên chuỗi.
- Lãi theo mức sử dụng bể dành cho hướng phát triển. 3,25% là tham số demo, không phải trung bình thị trường.
- Đã bổ sung LiquidationExecutor, AMM mock và kiểm thử tích hợp Cb → thanh lý/swap → trả nợ. Xem LIQUIDATION_DEMO.md cho bảng giao tiếp, bằng chứng và giới hạn.
- Đã có scripts/demo-local.ts và ABI/receipt cục bộ trong thư mục evidence; xem LOCAL_DEMO_RUNBOOK.md. Script triển khai Sepolia đã được chuẩn bị (SEPOLIA_RUNBOOK.md); chưa có địa chỉ Sepolia, receipt công khai hoặc TestnetPanel.
- Chưa đồng bộ thay đổi này vào Word/Google Drive hay Python. Các tài liệu còn mô tả lãi động cần được chỉnh trong lượt đồng bộ tài liệu.
- Kiểm thử đạt không tương đương kiểm toán an toàn cho hệ thống tiền thật.
