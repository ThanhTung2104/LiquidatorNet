import React from 'react';
import './top-nav.css';

const links = [
  {id: 'simulation', label: 'Mô phỏng Python', href: './'},
  {id: 'testnet', label: 'Testnet Sepolia', href: './testnet.html'},
];

export default function TopNav() {
  const onTestnet = window.location.pathname.endsWith('/testnet.html');
  const active = onTestnet ? 'testnet' : 'simulation';

  return <div className="site-switcher" role="navigation" aria-label="Chuyển trang LiquidatorNet">
    <span className="site-switcher__title">LiquidatorNet</span>
    <div className="site-switcher__links">
      {links.map(link => <a key={link.id} href={link.href} aria-current={active === link.id ? 'page' : undefined}>
        {link.label}
      </a>)}
    </div>
  </div>;
}
