import React from 'react';
import './top-nav.css';

const links = [
  {id: 'simulation', label: 'Mô phỏng Python', href: './'},
  {id: 'cb', label: 'Testnet Cb', href: './testnet.html'},
  {id: 'o', label: 'Testnet O', href: './testnet.html?deployment=second'},
];

export default function TopNav() {
  const onTestnet = window.location.pathname.endsWith('/testnet.html');
  const active = !onTestnet ? 'simulation' : new URLSearchParams(window.location.search).get('deployment') === 'second' ? 'o' : 'cb';

  return <div className="site-switcher" role="navigation" aria-label="Chuyển trang LiquidatorNet">
    <span className="site-switcher__title">LiquidatorNet</span>
    <div className="site-switcher__links">
      {links.map(link => <a key={link.id} href={link.href} aria-current={active === link.id ? 'page' : undefined}>
        {link.label}
      </a>)}
    </div>
  </div>;
}
