export const defaults = { n:3, mechanism:'M0', scenario:'S0', collateral:10, debt:15000, price:1800 };
export const policies = ['M0 · Cơ sở','M1 · Hỗ trợ sau thành công','M2 · Hỗ trợ duy trì hạn mức'];
export const scenarios = ['S0 · Cơ sở','S1 · Gas cao','S2 · Hạn chế nguồn vốn','S3 · Giá giảm nhiều lượt','S4 · AMM thanh khoản thấp'];
export const agentId = i => 'L'+String(i+1).padStart(2,'0');
export const profiles = [
 { name:'X',wallet:10000, deposit:5000, collateral:2 },
 { name:'Y',wallet:1500, deposit:5000, collateral:15 },
 { name:'Z',wallet:500, deposit:1000, collateral:1 }
];
export const initialPools = n => ({
 Dp: Array.from({length:n},(_,i)=>profiles[i%profiles.length].deposit).reduce((total,deposit)=>total+deposit,0),
 Cb:30000,
 Cr:30000,
 Fl:30000
});
