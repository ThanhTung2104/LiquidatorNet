import React from 'react';
import TestnetPanel from './TestnetPanel';
import './testnet-scoped.css';

export default function TestnetTab() {
  return <>
    <div className="testnet-scope" role="note">
      <strong>Receipt thật trên Ethereum Sepolia (chain ID 11155111) — tách khỏi mô phỏng Python</strong>
      Phạm vi on-chain: một cơ hội C01, luồng O (vốn riêng) và Cb (vay thế chấp), mock USDC/WETH, AMM và oracle mock.
      Năm nguồn vốn, M0/M1/M2, n = 30 tác nhân và hàng đợi FIFO với block 2 giây là mô phỏng Python, không phải chức năng đã triển khai trên chuỗi.
      Một giao dịch chỉ được coi là thành công sau khi có receipt status = 1; thời gian và gas lấy từ receipt thực, không theo cửa sổ 24 giây.
      Bộ O: thêm <code>?deployment=second</code> vào địa chỉ.
    </div>
    <TestnetPanel />
  </>;
}
