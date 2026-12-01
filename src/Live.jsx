import React,{useEffect,useState,useRef} from 'react';
export function useLive(){
 const [run,set]=useState(null),[error,fail]=useState(''),[busy,setBusy]=useState(false);
 const generation=useRef(0);
 async function command(action,body){
   const token=++generation.current;setBusy(true);fail('');
   try{
     const r=await fetch('/api/live/'+action,{method:'POST',headers:{'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined});
     if(!r.ok)throw Error();
     const data=await r.json();if(token===generation.current){set(data);fail('')}
   }catch{if(token===generation.current)fail('Không thể chạy. Hãy mở CHAY-LIQUIDATORNET.cmd và dùng trang được mở từ đó.')}finally{if(token===generation.current)setBusy(false)}
 }
 useEffect(()=>{
   if(!run?.running)return;
   let cancelled=false,timer;
   async function poll(){
     const token=generation.current;
     try{
       const r=await fetch('/api/live');if(!r.ok)throw Error();
       const data=await r.json();if(!cancelled&&token===generation.current){set(data);fail('')}
     }catch{if(!cancelled)fail('Tạm mất kết nối backend.')}
     if(!cancelled)timer=setTimeout(poll,250);
   }
   timer=setTimeout(poll,250);
   return ()=>{cancelled=true;clearTimeout(timer)}
 },[run?.running]);
 return {run,command,error,busy};
}
export function LiveControls({config,live}){
 const [falling,setF]=useState(true),[reverse,setR]=useState(false),[gas,setG]=useState(2);
 const {run,command,error,busy}=live;
 const [simultaneous,setSim]=useState(true),[seed,setSeed]=useState("1");
 useEffect(()=>{setG(config.scenario==='S1'?160:2);setF(config.scenario==='S3'||config.scenario==='S0')},[config.scenario]);
 const valid=Number.isInteger(config.n)&&config.n>=1&&config.n<=30&&config.price>0&&config.debt>0&&config.collateral>0;
 const priceAt=(factor)=>(config.price*factor).toLocaleString('vi-VN',{maximumFractionDigits:2});
 return <section className="card stack"><h2>Thị trường · 24 giây</h2><label>Đường giá minh họa<select value={String(falling)} onChange={e=>setF(e.target.value==='true')}><option value="true">Giảm ở giây 8 và 16</option><option value="false">Giữ giá ban đầu</option></select></label><div aria-label="Lịch giá oracle"><small>Giá oracle (USDC/WETH):</small>{(falling?[["Giây 0–8",1],["Giây 8–16",1700/1800],["Giây 16–24",1600/1800]]:[["Giây 0–24",1]]).map(([period,factor])=><div key={period}><small>{period}: <strong>{priceAt(factor)}</strong></small></div>)}</div><label>Gas dự tính (USDC)<input type="number" min="0" max="1000" value={gas} onChange={e=>setG(e.target.value)}/></label><label>Quan sát<select value={String(simultaneous)} onChange={e=>setSim(e.target.value==="true")}><option value="true">Đồng thời · độ trễ truyền biến thiên</option><option value="false">Lệch pha · truyền cố định</option></select></label><label>Seed lần chạy<input type="number" min="0" max="2147483647" value={seed} onChange={e=>setSeed(e.target.value)}/></label><label><input type="checkbox" disabled={simultaneous} checked={reverse} onChange={e=>setR(e.target.checked)}/>Đảo pha L01 và L03</label><button className="btn black" disabled={busy||!valid||seed===""||!Number.isInteger(+seed)||+seed<0||+seed>2147483647||gas===''||gas<0||gas>1000} onClick={()=>command('start',{...config,gas:Number(gas),reverse,falling,simultaneous,seed:Number(seed)})}>{busy?'Đang xử lý…':run?'Chạy lại từ đầu':'Chạy thị trường'}</button>{!valid&&<small>Chọn 1–30 người và nhập giá, nợ, thế chấp lớn hơn 0.</small>}{run&&run.ms<24000&&<button className="btn" onClick={()=>command(run.running?'pause':'resume')}>{run.running?'Tạm dừng':'Tiếp tục'}</button>}{error&&<p role="alert">{error}</p>}</section>
}
export function LiveHistory({run}){
 const [agent,setA]=useState(''),[opp,setO]=useState('');
 return <section className="card"><h2>Lịch sử thị trường</h2><p>{run.simultaneous ? "Đồng thời · seed "+run.seed : "Lệch pha · độ trễ cố định"}</p>{run.result&&<div role="status">Đã quyết toán một lần · mất an toàn {run.result.unsafe} giây · pending {run.result.pending.length} · chi quỹ {run.result.spent} USDC</div>}<label>Cơ hội<select value={opp} onChange={e=>setO(e.target.value)}><option value="">Tất cả</option>{[...new Set(run.events.map(e=>e.opp).filter(Boolean))].map(o=><option key={o}>{o}</option>)}</select></label><label>Người<select value={agent} onChange={e=>setA(e.target.value)}><option value="">Tất cả</option>{Array.from({length:run.n},(_,i)=>'L'+String(i+1).padStart(2,'0')).map(o=><option key={o}>{o}</option>)}</select></label>{run.events.filter(e=>(!opp||e.opp===opp)&&(!agent||e.agent===agent)).map((e,i)=><details key={i}><summary>{(e.ms/1000).toFixed(3)} s · {e.opp||'—'} · {e.agent} · {e.state}</summary><p>{e.reason} · Oracle {e.price} USDC/WETH</p>{e.wallet!=null&&<p>Ví riêng {e.wallet.toFixed(2)} USDC · {e.debt_cb!=null?'nợ Cb '+e.debt_cb+' USDC · nợ Cr '+e.debt_cr+' USDC':'tổng gốc vay '+(e.debt??0)+' USDC'}</p>}{e.options?.map(o=><div key={o.source}>{o.source} · P={Math.round(o.probability*100)}% · {o.ev==null?o.reason:'EV '+o.ev+' USDC'}</div>)}</details>)}</section>
}
