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
   setHistory(h=>[{hash:tx.hash,label,status:'Đang chờ'},...h]);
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
 const button=(label,action)=> <button disabled={busy} onClick={()=>run(label,action)}>{label}</button>;
 return <section className="testnet-panel">
  <h1>LiquidatorNet · Sepolia</h1><p>Bộ hợp đồng: {isSecondDeployment ? 'thứ hai (ca nghiệm thu)' : 'đầu tiên (ca Cb đã hoàn thành)'}. Executor: {activeConfig.contracts.LiquidationExecutor.address}</p><p>Demo O/Cb · lãi Cb 3,25%/năm. Mỗi nút gửi tiền đều cần xác nhận trong MetaMask và tiêu test ETH.</p>
  {button('Kết nối / Làm mới')}
  <p role="status">{message}</p><p>Ví vừa đọc: {account||'Chưa kết nối'}</p>
  {state&&<><p>Ví: {state.eth} ETH · {state.usdc} USDC · {state.weth} WETH</p><p>Cb: thế chấp {state.collateral} WETH · nợ hiện tại {state.debt} USDC</p><p>C01: {state.open?'Đang mở':'Đã đóng'} · HF {state.hf}</p>{isSecondDeployment&&<p>Chế độ lỗi swap: {state.failSwap?'BẬT':'TẮT'}</p>}</>}
  {isSecondDeployment&&account.toLowerCase()===activeConfig.wallets.deployer.toLowerCase()&&<><h2>Điều khiển ca swap lỗi · ví quản lý</h2><p>Chỉ dùng cho bộ hợp đồng thứ hai. Mỗi lần bật hoặc tắt là một giao dịch Sepolia.</p>{button(state?.failSwap?'Tắt lỗi swap':'Bật lỗi swap',c=>c.amm.setFailSwap(!state?.failSwap))}</>}
  <h2>1. Gửi thế chấp và vay Cb</h2><p>Dùng ví Cb. Nếu dùng vốn O, bỏ qua phần này.</p>
  <label>WETH thế chấp <input value={collateral} onChange={e=>setCollateral(e.target.value)} /></label>
  {button('Cho phép gửi WETH',c=>c.weth.approve(c.pool.target,amount(collateral,18)))}
  {button('Gửi thế chấp',c=>c.pool.depositCollateral(amount(collateral,18)))}
  <label>USDC muốn vay <input value={borrow} onChange={e=>setBorrow(e.target.value)} /></label>
  {button('Vay Cb',c=>c.pool.borrow(amount(borrow,6)))}
  <h2>2. Thanh lý C01 và swap</h2><p>C01 chỉ có một người thành công. Thao tác dùng mức nhận tối thiểu bằng 99% báo giá AMM lúc gửi, hạn giao dịch 10 phút.</p>
  {button('Cho phép trả nợ C01',async c=>{const op=await c.executor.getOpportunity(1);if(!op.open)throw new Error('C01 đã đóng.');return c.usdc.approve(c.executor.target,op.qUsdc);})}
  {button('Thanh lý và swap',async c=>{const op=await c.executor.getOpportunity(1);if(!op.open)throw new Error('C01 đã đóng.');const quote=await c.amm.quote(op.seizedWeth);const block=await c.provider.getBlock('latest');return c.executor.liquidateAndSwap(1,quote*99n/100n,block.timestamp+600);})}
  <h2>3. Trả nợ Cb và rút thế chấp</h2><p>Nhập mức trả tối đa lớn hơn nợ hiện tại để có dư cho lãi tới lúc giao dịch được xác nhận. Hợp đồng chỉ lấy số thực nợ.</p>
  <label>USDC trả tối đa <input value={repay} onChange={e=>setRepay(e.target.value)} /></label>
  {button('Cho phép trả Cb',c=>c.usdc.approve(c.pool.target,amount(repay,6)))}
  {button('Trả nợ Cb',c=>c.pool.repay(amount(repay,6)))}
  {button('Rút hết thế chấp',async c=>{const [p,debt]=await c.pool.getPosition(c.address);if(debt!==0n)throw new Error('Cần trả hết nợ trước khi rút.');if(p.collateralWeth===0n)throw new Error('Không còn thế chấp.');return c.pool.withdrawCollateral(p.collateralWeth);})}
  <h2>Giao dịch trong phiên này</h2><ul>{history.map(x=><li key={x.hash}>{x.label} · {x.status} {x.block!=null&&`· block ${x.block}`} {x.gas&&`· gas ${x.gas}`}<br/><code>{x.hash}</code> · <a href={`https://sepolia.etherscan.io/tx/${x.hash}`} target="_blank" rel="noreferrer">Xem explorer</a></li>)}</ul>
  <p>Sau khi đổi tài khoản/mạng trong MetaMask, bấm Làm mới. Lịch sử trên trang chỉ giữ trong phiên; receipt được lưu trên explorer.</p>
 </section>;
}
