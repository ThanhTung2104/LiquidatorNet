# Chạy demo và lấy bằng chứng cục bộ

## Một lệnh chạy lại

Trong Ubuntu (WSL):

```bash
cd ~/LiquidatorNet/contracts
npx hardhat run scripts/demo-local.ts
```

Script tự tạo blockchain Hardhat mới, triển khai/cấp token và chạy hết các ca. Không cần ví cá nhân, mật khẩu ví, test ETH hoặc RPC Sepolia. Mạng được cố định là localEvidence, chain ID 31337. Thêm --network sepolia cũng KHÔNG biến script này thành triển khai testnet.

Trước khi bàn giao phiên bản mới, chạy:

```bash
npx hardhat compile
npx tsc --noEmit
npx hardhat test
npx hardhat run scripts/demo-local.ts
```

## Script làm những gì?

1. Deploy MockUSDC, MockWETH, MockOracle, MockAMM, CollateralFundingPool và LiquidationExecutor.
2. Seed AMM và swap nền theo S0; cấp 30.000 USDC cho Cb; người vay có 1.500 USDC và 15 WETH thế chấp; ví O có 10.000 USDC.
3. Gửi ca thiếu vốn và lưu receipt status=0.
4. Vay 7.500 USDC; cố ý làm swap lỗi, rồi thử minOut quá cao. Kiểm tra rollback và nợ Cb còn nguyên gốc.
5. Thanh lý C01/swap thành công; thử giao dịch đến sau ID đóng.
6. Trả gốc/lãi theo timestamp thực của các block local, rút 15 WETH.
7. Deploy mục tiêu riêng để minh họa đường O không vay Cb. AMM đã thay đổi sau ca Cb, nên đây là đối chiếu chức năng, không dùng so lợi nhuận hai phương án trong cùng điều kiện S0.

`EXPECTED REVERT` là ca thất bại có chủ đích đã được kiểm tra, không phải lỗi chạy script. Giao dịch vẫn được mine với status=0, mất ETH gas, không có event thành công. Lãi Cb có thể tăng theo timestamp dù giao dịch thanh lý thất bại.

## File bằng chứng

Mỗi lần chạy tạo một thư mục mới `evidence/local-<thời điểm UTC>/`; không ghi đè lần trước.

| File | Nội dung |
|---|---|
| report.json | Trạng thái passed/failed/running, mạng, ví công khai, địa chỉ hợp đồng; receipt, hash, gas, timestamp, raw log và event đã giải mã; số dư/nợ trước–sau |
| abi/*.json | ABI cho sáu loại hợp đồng để chuẩn bị tích hợp |
| source-hashes.json | SHA-256 mã Solidity, scripts, cấu hình và lockfile để đối chiếu phiên bản |
| README.md | Phạm vi local và cách đọc bằng chứng |

Chỉ coi hoàn tất khi report.status = passed và terminal in PASS. Nếu script dừng giữa chừng, report đã có vẫn là bằng chứng chưa hoàn thành.

Các số lớn trong JSON được ghi dưới dạng chuỗi để tránh mất chính xác: USDC 6 decimals; WETH/ETH 18 decimals; timestamp giây; HF scale 10^18. gasUsed là số đơn vị gas; gasFeeWei = gasUsed × gasPrice. Không coi gas local là gas thực nghiệm Sepolia.

Chain local biến mất khi script kết thúc. Địa chỉ và hash trong báo cáo không có explorer công khai, không dùng làm cấu hình triển khai lâu dài cho web.

## Phần chưa làm

- Bộ local không thay thế bằng chứng Sepolia. Hai bộ hợp đồng Sepolia đã triển khai và chạy luồng Cb/O; xem `Ban_giao_testnet/` và `SEPOLIA_RUNBOOK.md`.
- `TestnetPanel` và cấu hình địa chỉ công khai đã có trong frontend. Tài liệu Word/Drive ngoài gói bàn giao này cần được đồng bộ riêng; phải phân biệt rõ bằng chứng local và nghiệm thu testnet.
