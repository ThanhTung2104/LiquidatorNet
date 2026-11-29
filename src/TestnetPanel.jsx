import React, {useState} from 'react';
import {BrowserProvider, Contract, Interface, formatUnits, parseUnits} from 'ethers';
import config from './testnet/config.json';
import secondConfig from './testnet/config-second.json';
import tokenAbi from './testnet/abi/MockUSDC.json';
import poolAbi from './testnet/abi/CollateralFundingPool.json';
import executorAbi from './testnet/abi/LiquidationExecutor.json';
import ammAbi from './testnet/abi/MockAMM.json';

const isSecondDeployment = new URLSearchParams(window.location.search).get('deployment') === 'second';
const activeConfig = isSecondDeployment ? secondConfig : config;
const ammErrors = new Interface(ammAbi);

function describeError(error) {
  for (const data of [error.data,error.info?.error?.data,error.error?.data]) {
    if (typeof data !== 'string') continue;
    try {
      const parsed = ammErrors.parseError(data);
      if (parsed?.name === 'ForcedSwapFailure') return 'Swap lỗi có chủ đích: giao dịch thanh lý bị từ chối; C01 phải còn mở.';
    } catch { /* The provider may return an error from a different contract. */ }
  }
  return error.shortMessage || error.message || 'Thao tác chưa hoàn tất.';
}

export default function TestnetPanel() {
 const [account,setAccount]=useState(''),[state,setState]=useState(null),[busy,setBusy]=useState(false),[message,setMessage]=useState('Kết nối MetaMask để đọc trạng thái Sepolia.'),[history,setHistory]=useState([]);
 const [collateral,setCollateral]=useState('15'),[borrow,setBorrow]=useState('7500'),[repay,setRepay]=useState('7600');
 const role=isSecondDeployment?'O':'Cb';
 const expectedWallet=isSecondDeployment?activeConfig.wallets.ownFunds:activeConfig.wallets.borrower;
 const correctWallet=account.toLowerCase()===expectedWallet.toLowerCase();
 async function context(request=false) {
  if(!window.ethereum) throw new Error('Hãy mở trang bằng Chrome có MetaMask.');
  const accounts=await window.ethereum.request({method:request?'eth_requestAccounts':'eth_accounts'});
  if(!accounts.length) throw new Error('Chưa kết nối tài khoản.');
  const chain=await window.ethereum.request({method:'eth_chainId'});
  if(BigInt(chain)!==11155111n) throw new Error('Hãy chọn mạng Ethereum Sepolia trong MetaMask.');
  const provider=new BrowserProvider(window.ethereum), signer=await provider.getSigner(accounts[0]);
  const make=(name,abi)=>new Contract(activeConfig.contracts[name].address,abi,signer);
  return {provider,signer,address:await signer.getAddress(),usdc:make('MockUSDC',tokenAbi),weth:make('MockWETH',tokenAbi),pool:make('CollateralFundingPool',poolAbi),executor:make('LiquidationExecutor',executorAbi),amm:make('MockAMM',ammAbi)};
 }
 async function refresh(c) {
  const [position,usdc,weth,eth,op,hf,failSwap]=await Promise.all([c.pool.getPosition(c.address),c.usdc.balanceOf(c.address),c.weth.balanceOf(c.address),c.provider.getBalance(c.address),c.executor.getOpportunity(1),c.executor.healthFactor(),c.amm.failSwap()]);
  setAccount(c.address); setState({usdc:formatUnits(usdc,6),weth:formatUnits(weth,18),eth:formatUnits(eth,18),collateral:formatUnits(position[0].collateralWeth,18),debt:formatUnits(position[1],6),open:op.open,winner:op.winner,hf:formatUnits(hf,18),failSwap});
 }
 async function run(label,action) {
  setBusy(true); setMessage('Đang kiểm tra ví và mạng…');
  try {
   const c=await context(!action); await refresh(c);
   if(!action) {setMessage('Đã cập nhật trạng thái từ Sepolia.');return;}
   setMessage(`${label}: chờ bạn xác nhận trong MetaMask.`);
   const tx=await action(c);
   setHistory(h=>[...h,{hash:tx.hash,label,status:'Đang chờ',time:new Date().toLocaleTimeString('vi-VN')}]);
   setMessage(`${label}: đã gửi, đang chờ receipt.`);
   try {
    const receipt=await tx.wait();
    if(receipt.status!==1) throw new Error('Giao dịch bị hoàn tác.');
    setHistory(h=>h.map(x=>x.hash===tx.hash?{...x,status:`Receipt status=${receipt.status}`,gas:receipt.gasUsed.toString(),block:receipt.blockNumber}:x));
    setMessage(`${label}: đã xác nhận thành công.`);
   } catch(error) {
    setHistory(h=>h.map(x=>x.hash===tx.hash?{...x,status:error.receipt?.status===0?'Receipt status=0 · Hoàn tác':'Cần kiểm tra explorer',gas:error.receipt?.gasUsed?.toString(),block:error.receipt?.blockNumber}:x));
    throw error;
   }
   await refresh(c);
  } catch(error) {setMessage(describeError(error));}
  finally {setBusy(false);}
 }
 const amount=(v,d)=>{const n=parseUnits(v,d);if(n<=0n)throw new Error('Số lượng phải lớn hơn 0.');return n;};
 const button=(label,action,requiresRole=false,requiresOpen=false)=> <button type="button" disabled={busy||(requiresRole&&!correctWallet)||(requiresOpen&&state&&!state.open)} onClick={()=>run(label,requiresRole?c=>{if(c.address.toLowerCase()!==expectedWallet.toLowerCase())throw new Error(`Hãy chọn ví ${role} trong MetaMask rồi bấm Làm mới.`);return action(c);}:action)}>{label}</button>;
 const flowSteps=isSecondDeployment
  ? ['Kết nối ví O có USDC','Cho phép trả nợ C01','Thanh lý và swap']
  : ['Kết nối ví Cb','Cho phép gửi WETH','Gửi thế chấp','Vay Cb','Cho phép trả nợ C01','Thanh lý và swap','Cho phép trả Cb','Trả nợ Cb','Rút hết thế chấp'];
 const flowStatus=label=>{
  if(label.startsWith('Kết nối ví')) return correctWallet&&state&&(!isSecondDeployment||Number(state.usdc)>0)?'done':'waiting';
  const matching=history.filter(x=>x.label===label);
  if(matching.some(x=>x.status.startsWith('Receipt status=1')))return 'done';
  return matching.some(x=>x.status==='Đang chờ')?'pending':'waiting';
 };
 return <section className="testnet-panel">
  <div className="tn-heading"><div><h1>LiquidatorNet · Sepolia · vốn {role}</h1><p>{isSecondDeployment?'Dùng USDC của chính bạn để thanh lý C01 và swap, không cần vay.':'Gửi WETH làm thế chấp, vay USDC để thanh lý C01, sau đó trả nợ và rút thế chấp.'}</p></div><div className="tn-contract"><small>Hợp đồng thanh lý</small><code title={activeConfig.contracts.LiquidationExecutor.address}>{activeConfig.contracts.LiquidationExecutor.address}</code></div></div>
  <div className="tn-wallet"><div><small>Ví MetaMask</small><strong>{account||'Chưa kết nối'}</strong></div><div><small>Chuỗi</small><strong>Sepolia</strong></div>{!isSecondDeployment&&<div><small>WETH trong ví</small><strong>{state?state.weth:'—'}</strong></div>}<div><small>USDC trong ví</small><strong>{state?state.usdc:'—'}</strong></div><div className="tn-connect">{button(account?'Làm mới':'Kết nối ví MetaMask')}</div></div>
  <p className="tn-message" role="status">{message}</p>
  {account&&!correctWallet&&<p role="alert">Đang chọn ví khác ví {role}. Hãy chuyển sang ví {role} trong MetaMask rồi bấm Làm mới để thực hiện nghiệp vụ.</p>}
  {state&&<div className="tn-state"><span>C01: <strong>{state.open?'Đang mở':'Đã đóng'}</strong></span><span>HF: <strong>{state.hf}</strong></span><span>Test ETH: <strong>{state.eth}</strong></span>{!isSecondDeployment&&<><span>Thế chấp Cb: <strong>{state.collateral} WETH</strong></span><span>Nợ Cb: <strong>{state.debt} USDC</strong></span></>}{isSecondDeployment&&<span>Swap lỗi: <strong>{state.failSwap?'Bật':'Tắt'}</strong></span>}</div>}
  <div className="tn-steps">{(isSecondDeployment?['Sử dụng vốn O','Thanh lý C01 và swap']:['Gửi thế chấp và vay Cb','Thanh lý C01 và swap','Trả nợ Cb và rút thế chấp']).map((step,i)=><span key={step}><b>{i+1}</b>{step}</span>)}</div>
  {!isSecondDeployment&&<article className="tn-step"><span className="tn-number">1</span><div className="tn-step-body"><h2>Gửi thế chấp và vay Cb</h2><p>Gửi WETH riêng làm thế chấp rồi vay USDC để có vốn thanh lý.</p><div className="tn-fields"><label>WETH thế chấp<input value={collateral} onChange={e=>setCollateral(e.target.value)} /></label><label>USDC muốn vay<input value={borrow} onChange={e=>setBorrow(e.target.value)} /></label></div><div className="tn-actions">
  {button('Cho phép gửi WETH',c=>c.weth.approve(c.pool.target,amount(collateral,18)),true)}
  {button('Gửi thế chấp',c=>c.pool.depositCollateral(amount(collateral,18)),true)}
  {button('Vay Cb',c=>c.pool.borrow(amount(borrow,6)),true)}</div></div></article>}
  {isSecondDeployment&&<article className="tn-step"><span className="tn-number">1</span><div className="tn-step-body"><h2>Sử dụng vốn O</h2><p>Ví O dùng USDC sẵn có để thanh lý C01; không cần vay Cb.</p><div className="tn-info">Số dư USDC trong ví: <strong>{state?state.usdc:'—'} USDC</strong></div></div></article>}
  <article className="tn-step"><span className="tn-number">2</span><div className="tn-step-body"><h2>Thanh lý C01 và swap</h2><p>Cho phép hợp đồng sử dụng USDC, sau đó thanh lý C01 và swap WETH nhận được. Mức nhận tối thiểu là 99% báo giá AMM, hạn giao dịch 10 phút.</p>
  {state&&!state.open&&<p role="status">C01 đã đóng trong bộ hợp đồng này; không thể thanh lý lại.</p>}
  <div className="tn-actions">{button('Cho phép trả nợ C01',async c=>{const op=await c.executor.getOpportunity(1);if(!op.open)throw new Error('C01 đã đóng.');return c.usdc.approve(c.executor.target,op.qUsdc);},true,true)}
  {button('Thanh lý và swap',async c=>{const op=await c.executor.getOpportunity(1);if(!op.open)throw new Error('C01 đã đóng.');const quote=await c.amm.quote(op.seizedWeth);const block=await c.provider.getBlock('latest');return c.executor.liquidateAndSwap(1,quote*99n/100n,block.timestamp+600);},true,true)}</div></div></article>
  {!isSecondDeployment&&<article className="tn-step"><span className="tn-number">3</span><div className="tn-step-body"><h2>Trả nợ Cb và rút thế chấp</h2><p>Nhập mức trả tối đa cao hơn nợ hiện tại để đủ trả lãi đến lúc giao dịch xác nhận. Hợp đồng chỉ lấy số thực nợ.</p><label>USDC trả tối đa<input value={repay} onChange={e=>setRepay(e.target.value)} /></label><div className="tn-actions">
  {button('Cho phép trả Cb',c=>c.usdc.approve(c.pool.target,amount(repay,6)),true)}
  {button('Trả nợ Cb',c=>c.pool.repay(amount(repay,6)),true)}
  {button('Rút hết thế chấp',async c=>{const [p,debt]=await c.pool.getPosition(c.address);if(debt!==0n)throw new Error('Cần trả hết nợ trước khi rút.');if(p.collateralWeth===0n)throw new Error('Không còn thế chấp.');return c.pool.withdrawCollateral(p.collateralWeth);},true)}</div></div></article>}
  <section className="tn-history"><div className="tn-history-head"><div><h2>◷ Giao dịch trong phiên này</h2><p>Các giao dịch đã gửi trong phiên làm việc hiện tại trên Sepolia.</p></div>{button('Làm mới trạng thái')}</div>{history.length?<ol>{history.map(x=><li key={x.hash}><span className={`tn-history-dot ${x.status.startsWith('Receipt status=1')?'is-success':x.status==='Đang chờ'?'is-pending':'is-error'}`}>{x.status.startsWith('Receipt status=1')?'✓':x.status==='Đang chờ'?'…':'!'}</span><div><strong>{x.label}</strong><small>{x.status} {x.block!=null&&`· block ${x.block}`} {x.gas&&`· gas ${x.gas}`}</small></div><time>{x.time}</time><a href={`https://sepolia.etherscan.io/tx/${x.hash}`} target="_blank" rel="noreferrer" title={x.hash}>Xem explorer ↗</a></li>)}</ol>:<p className="tn-history-empty">Chưa có giao dịch trong phiên này. Giao dịch cũ vẫn xem được trên explorer.</p>}</section>
  <section className="tn-flow" aria-label={`Tiến trình vốn ${role}`}><h2>Tiến trình vốn {role}</h2><p>Các giai đoạn luôn hiển thị; bước hoàn tất sáng lên sau khi ví kết nối hoặc giao dịch có receipt thành công trong phiên này.</p><ol>{flowSteps.map((step,index)=>{const status=flowStatus(step);return <li key={step} className={`tn-flow-${status}`}><span className="tn-flow-number" aria-hidden="true">{status==='done'?'✓':index+1}</span><div><strong>{step}</strong><small>{status==='done'?'Đã hoàn tất':status==='pending'?'Đang chờ xác nhận':'Chưa thực hiện'}</small></div></li>;})}</ol></section>
  {isSecondDeployment&&account.toLowerCase()===activeConfig.wallets.deployer.toLowerCase()&&<details className="tn-admin"><summary>Điều khiển ca swap lỗi · ví quản lý</summary><p>Mỗi lần bật hoặc tắt là một giao dịch Sepolia.</p>{button(state?.failSwap?'Tắt lỗi swap':'Bật lỗi swap',c=>c.amm.setFailSwap(!state?.failSwap))}</details>}
 </section>;
}
