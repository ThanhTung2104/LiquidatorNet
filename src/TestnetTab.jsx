import React from 'react';
import TestnetPanel from './TestnetPanel';
import './testnet-scoped.css';

export default function TestnetTab() {
  const isSecondDeployment =
    new URLSearchParams(window.location.search).get('deployment') === 'second';

  return <>
    <div className="testnet-scope" role="note">
      <strong>Testnet Sepolia · trạng thái và giao dịch thật, tách khỏi mô phỏng</strong>
      <p>Chọn bộ hợp đồng cần kiểm tra. Hai bộ là các deployment riêng trên Sepolia, không chạy đồng thời trên cùng một cơ hội C01.</p>
      <nav className="testnet-deployment-nav" aria-label="Bộ hợp đồng Sepolia">
        <a href="./testnet.html" aria-current={!isSecondDeployment ? 'page' : undefined}>Bộ Cb</a>
        <a href="./testnet.html?deployment=second" aria-current={isSecondDeployment ? 'page' : undefined}>Bộ O</a>
      </nav>
      <p>On-chain hiện có một cơ hội C01, luồng O/Cb, token, AMM và oracle mock. Năm nguồn vốn, M0/M1/M2, 1–30 tác nhân và block 2 giây thuộc mô phỏng Python, không phải tính năng on-chain.</p>
      <p>Chỉ receipt status=1 là thành công; hash, trạng thái và gas lấy từ giao dịch Sepolia thật. Chuyển bộ hợp đồng sẽ tải đúng cấu hình deployment tương ứng.</p>
    </div>
    <TestnetPanel />
  </>;
}
