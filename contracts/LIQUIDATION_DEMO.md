# Thanh lý C01 và swap — demo cục bộ

## Đã triển khai

- MockAMM: swap một chiều WETH sang USDC theo x*y=k, phí 0,3%; dự trữ được seed bằng token thật của mock.
- LiquidationExecutor: sổ khoản vay mục tiêu giả lập, giữ WETH mục tiêu; kiểm HF < 1, mở ID/q, nhận tiền thanh lý, chuyển tài sản qua AMM, trả doanh thu swap về ví người gọi.
- Toàn bộ thanh lý và swap trong một giao dịch: bất kỳ bước nào revert thì khoản vay mục tiêu, số dư và ID đều trở về trạng thái trước giao dịch.
- Mỗi ID chỉ có một giao dịch thành công. ID bị hủy/đã dùng không được tái sử dụng.
- Kiểm thử đường O (vốn sẵn có) và Cb (vay trước, thanh lý, trả nợ sau).

Vay Cb và trả Cb là các giao dịch riêng. Thanh lý thất bại không hoàn tác khoản vay đã xác nhận trước đó. Chưa có FIFO hay giả định block 2 giây; thứ tự giao dịch thật do mạng quyết định.

## Mô hình mục tiêu và làm tròn

Khoản vay mục tiêu được deployer seed 10 WETH và ghi nhận nợ giả lập 15.000 USDC; không phải khoản vay thật từ Aave hoặc từ pool Cb. 15 WETH của người vay Cb là thế chấp riêng, không trộn với 10 WETH mục tiêu.

- Oracle: USDC/WETH, 8 decimals.
- HF = giá trị thế chấp × 0,8 / nợ, kết quả scale 10^18.
- q = min(floor(nợ / 2), floor(giá trị thế chấp / 1,05)); đơn vị USDC 6 decimals.
- Tài sản nhận = floor(q × 1,05 / giá), đơn vị WETH 18 decimals.
- Giá trị thế chấp quy USDC làm tròn xuống trước khi tính HF/q. Sai khác nhỏ với số thực Python được ghi nhận, không hứa khớp bit.
- AMM lấy floor(input × 997 / 1000), rồi floor(reserveUSDC × effective / (reserveWETH + effective)).
- Phí nằm lại trong dự trữ. Không có LP shares, rút thanh khoản hay swap chiều ngược trong bản này.

Tiền q thanh lý được giữ tại LiquidationExecutor để biểu diễn thu hồi nợ mục tiêu; toàn bộ tiền swap gửi về người thanh lý. Không có hàm rút tiền thu hồi trong demo này.

## Bảng giao tiếp mới

| Hàm | Người gọi / đơn vị | Kết quả, event / lỗi chính |
|---|---|---|
| MockAMM(usdc,weth) | Deployer, địa chỉ token | Kiểm decimals 6/18 |
| amm.seed(wethAmount,usdcAmount) | Chỉ deployer; approve trước, số nguyên 18/6 decimals | Seed một lần; OnlyOwner, InvalidSeed, lỗi ERC20 |
| amm.quote(wethAmount) | Bất kỳ; WETH 18 decimals | USDC đầu ra 6 decimals |
| amm.swapExactWethForUsdc(amount,minOut,recipient) | Người có WETH đã approve | Trả output; Swapped; Slippage, lỗi ERC20 |
| amm.setFailSwap(bool) | Chỉ deployer | Cố ý tạo lỗi để nghiệm thu rollback; ForcedSwapFailure khi swap |
| LiquidationExecutor(usdc,weth,oracle,amm) | Deployer | Kiểm đơn vị và cặp token AMM |
| seedPosition(collateral,debt) | Chỉ deployer; approve WETH trước; 18/6 decimals | Seed một lần, không phát tiền vay mục tiêu |
| healthFactor() | Bất kỳ | HF scale 10^18; nợ 0 trả uint256 tối đa |
| openOpportunity() | Bất kỳ | Trả ID tăng dần, 1 hiển thị C01; OpportunityOpened(id,q,seized,price); HealthyPosition, OpportunityAlreadyOpen |
| getOpportunity(id) | Bất kỳ | qUsdc, seizedWeth, price, open, winner; ID chưa tồn tại trả struct zero |
| cancelOpportunity(id) | Chỉ deployer | Đóng ID để cập nhật cơ hội khi giá đổi; OpportunityCancelled |
| liquidateAndSwap(id,minUsdcOut,deadline) | Người thanh lý, approve q USDC cho executor trước | Trả output; LiquidationExecuted(id,liquidator,q,seized,output); OpportunityClosed, Expired, StalePrice, HealthyPosition, lỗi swap/ERC20 |

deadline là timestamp giây do người gọi đặt; không phải hạn cơ hội 60 giây hoặc khung 24 giây trong Python. Demo tối thiểu giữ giá oracle của cơ hội cố định. Nếu giá đổi, giao dịch báo StalePrice; deployer hủy ID cũ rồi mở ID mới. Hành vi này khác Python live đang dùng giá hiện tại khi nhận receipt.

minUsdcOut là mức nhận tối thiểu do người dùng chọn; gọi quote trước rồi áp dụng mức trượt giá mong muốn. Giá quote có thể thay đổi nếu có người swap trước. Giá trị 0 chỉ dùng trong một số ca kiểm thử, không phải mặc định khuyến nghị cho web.

## S0 và bằng chứng kiểm thử

Khởi đầu AMM: 1.000 WETH / 2.000.000 USDC. Swap nền đưa tỷ lệ gần 1.800 bằng input `54173817247553956295` WETH wei (54,173817247553956295 WETH). Đây là nghiệm tính bằng Decimal rồi làm tròn xuống, theo backend/kiem_tra_s0.py. Dự trữ đầu ra USDC cũng làm tròn xuống theo 6 decimals.

Các mốc đối chiếu Python: HF trước 0,96; q 7.500 USDC; nhận 4,375 WETH; swap xấp xỉ 7.819,022084 USDC (sai số kiểm thử tối đa 0,000001); HF sau 1,08; còn 5,625 WETH và 7.500 USDC nợ mục tiêu.

Luồng Cb: ví có 1.500 → vay 7.500 thành 9.000 → thanh lý/swap còn khoảng 9.319,022084 → trả gốc và lãi 24 giây còn khoảng 1.819,021898 USDC. ETH gas không trừ vào con số USDC này. Test tiến thời gian bằng vm.warp; đây không phải thời gian hoặc gas đo trên Sepolia.

| Ca kiểm thử | Bằng chứng trong assertion |
|---|---|
| Thành công Cb | Số dư ví/pool/executor/AMM, nợ, WETH trước sau, event, trả hết nợ và rút thế chấp |
| Đường O | Dùng 10.000 USDC vốn sẵn có, không tạo nợ Cb |
| Thiếu tiền / thiếu approve | Revert; mục tiêu, AMM, số dư và ID không đổi |
| Giao dịch đến sau ID đóng | Revert; winner giữ nguyên; người đã vay Cb vẫn nợ |
| Swap lỗi / minOut quá cao | Hoàn tác toàn bộ thanh lý, giữ nợ Cb, có thể thử lại ID sau khi bỏ lỗi |
| Giá thay đổi / hết deadline | Revert; không dùng báo giá cũ |
| HF an toàn / trùng ID / quyền quản trị | Chặn thao tác không hợp lệ |
| Giá rất thấp | q bị chặn bởi tài sản, không xóa nợ còn lại |
| Fuzz swap | Số dư khớp dự trữ, tích dự trữ không giảm với 256 đầu vào |

Chạy trong Ubuntu:

```bash
cd ~/LiquidatorNet/contracts
npx hardhat compile
npx tsc --noEmit
npx hardhat test
```

## Chưa làm

- Đã có scripts/demo-local.ts triển khai/seed/chạy lại cục bộ và lưu receipt/gas/log, ABI và số dư/nợ. Xem LOCAL_DEMO_RUNBOOK.md. Script deploy/seed Sepolia cũng đã được chuẩn bị, xem SEPOLIA_RUNBOOK.md; chưa gửi giao dịch thật.
- Deploy Sepolia, địa chỉ, ABI bàn giao và explorer; kiểm tra evmVersion của cấu hình compiler phù hợp mạng trước deploy.
- TestnetPanel và tích hợp web.
- Năm nguồn vốn đầy đủ, M0/M1/M2 trên chuỗi, oracle sản xuất, bảo vệ MEV, thanh lý tài sản thế chấp của người vay Cb.
- Đồng bộ Word/Drive và Python. Bản này chỉ đổi code hợp đồng, kiểm thử và tài liệu đi kèm.

Đây là demo kiểm thử cục bộ, chưa phải kết quả nghiệm thu giao dịch thật trên testnet hoặc hệ thống dùng tiền thật.
