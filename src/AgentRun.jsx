import React,{useState} from 'react';
export function Controls({config,onResult}){
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[reverse,setReverse]=useState(false),[gas,setGas]=useState(2);
 const valid=Number.isInteger(config.n) && config.n>=1 && config.n<=30 && config.mechanism==='M0' && config.scenario==='S0' && config.collateral===10 && config.debt===15000 && config.price===1800;
 async function run(){
  setBusy(true);setError('');
  try{
   const r=await fetch('/api/abm',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...config,reverse,gas:Number(gas)})});
   if(!r.ok)throw Error();
   onResult(await r.json());
  }catch{setError('Không chạy được. Kiểm tra FastAPI và cấu hình proxy của Vite.')}
  finally{setBusy(false)}
 }
 return <section className="card stack"><h2>ABM · C01</h2><small>Ca {config.n} người · M0 · S0. Gas là ước tính USDC cho một giao dịch cơ bản.</small><label>Gas dự tính<input type="number" min="0" max="1000" value={gas} onChange={e=>setGas(e.target.value)}/></label><label><input type="checkbox" checked={reverse} onChange={e=>setReverse(e.target.checked)}/>Đảo pha quan sát L01 và L03</label><button className="btn black" disabled={busy||!valid||gas===''||gas<0||gas>1000} onClick={run}>{busy?'Đang tính…':'Chạy ABM'}</button>{!valid&&<small>Khôi phục mặc định ở tab Cấu hình.</small>}{error}</section>
}
export function AgentHistory({run}){
 const [filter,setFilter]=useState('');
 return <section className="card"><h2>C01 · Lần chạy gần nhất</h2><select aria-label="Lọc người" value={filter} onChange={e=>setFilter(e.target.value)}><option value="">Tất cả</option>{Array.from({length:run.n},(_,i)=>'L'+String(i+1).padStart(2,'0')).map(s=><option key={s}>{s}</option>)}</select>{run.events.filter(e=>!filter||e.agent===filter).map((e,i)=><details key={i}><summary>{e.ms} ms · {e.agent} · {e.state}</summary><p>{e.reason}</p><small>Vốn ví riêng {e.wallet.toFixed(2)} USDC · Gốc vay {e.debt} USDC</small>{e.options.map(x=><div key={x.source}>{x.source} · {x.ev===null?x.reason:'EV '+x.ev+' USDC'}</div>)}</details>)}</section>
}
