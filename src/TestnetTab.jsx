import React from 'react';
import TestnetPanel from './TestnetPanel';
import './testnet-scoped.css';

export default function TestnetTab() {
  const isSecondDeployment =
    new URLSearchParams(window.location.search).get('deployment') === 'second';

  return <>
    <div className="testnet-scope" role="note">
      <strong>⚠ Mạng thử nghiệm Sepolia</strong>
      <span>Ứng dụng dùng token thử nghiệm và test ETH. Hai bộ hợp đồng Cb/O có trạng thái C01 riêng.</span>
    </div>
    <TestnetPanel />
  </>;
}
