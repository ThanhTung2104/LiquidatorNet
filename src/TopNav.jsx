import React from 'react';
import './top-nav.css';

const sections = ['Cấu hình', 'Mô phỏng', 'Lịch sử', 'So sánh cơ chế'];

export default function TopNav({activeTab, onTabChange}) {
  const onTestnet = window.location.pathname.endsWith('/testnet.html');
  const onOwnFunds = new URLSearchParams(window.location.search).get('deployment') === 'second';

  return <div className="site-switcher" role="navigation" aria-label="Chuyển trang LiquidatorNet">
    <span className="site-switcher__title">LiquidatorNet</span>
    <div className="site-switcher__links">
      <div className="site-switcher__group">
        <a href="./" aria-current={!onTestnet ? 'page' : undefined} aria-haspopup="true">Mô phỏng mô hình ▾</a>
        <div className="site-switcher__menu" aria-label="Các mục mô phỏng">
          {sections.map((section, index) => onTestnet
            ? <a key={section} href={`./?view=${index}`}>{section}</a>
            : <button key={section} type="button" aria-current={activeTab === index ? 'page' : undefined} onClick={() => onTabChange(index)}>{section}</button>)}
        </div>
      </div>
      <div className="site-switcher__group">
        <a href="./testnet.html" aria-current={onTestnet ? 'page' : undefined} aria-haspopup="true">Testnet Sepolia ▾</a>
        <div className="site-switcher__menu" aria-label="Chọn nguồn vốn Testnet">
          <a href="./testnet.html?deployment=second" aria-current={onTestnet && onOwnFunds ? 'page' : undefined}>Vốn O</a>
          <a href="./testnet.html" aria-current={onTestnet && !onOwnFunds ? 'page' : undefined}>Vốn Cb</a>
        </div>
      </div>
    </div>
  </div>;
}
