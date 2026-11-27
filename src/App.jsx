import Comparison4D from './Comparison4D';
import {useLive,LiveControls,LiveHistory} from './Live';
import Survey from './Survey';
import TestnetTab from './TestnetTab';
import S0Check from "./S0Check";
import React,{useState} from 'react';
import TopNav from './TopNav';
import {createRoot} from 'react-dom/client';
import Network from './Network';
import {defaults,profiles,agentId,policies,scenarios,initialPools} from './model';
import './style.css';

const tabs=['Cấu hình','Mô phỏng','Lịch sử','So sánh cơ chế','Testnet Sepolia'];
function Select({label,value,options,onChange}){
 return <label>{label}<select value={value} onChange={e=>onChange(e.target.value)}>{options.map(s=><option key={s} value={s.split(' · ')[0]}>{s}</option>)}</select></label>
}
function Count({value,change}){
 return <div><label>Số người thanh lý · {value}<input className="range" type="range" min="1" max="30" value={value} onChange={e=>change(+e.target.value)}/></label><div className="row">{[3,30].map(n=><button className="btn" key={n} onClick={()=>change(n)}>{n} người</button>)}</div></div>
}
function save(c){
 const url=URL.createObjectURL(new Blob([JSON.stringify(c,null,2)],{type:'application/json'}));
 const a=document.createElement('a');a.href=url;a.download='liquidatornet.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function History({count}){
 const fields=[['Người',Array.from({length:count},(_,i)=>agentId(i))],['Nguồn vốn',['O','Dp','Cb','Cr','Fl']],['Cơ hội',[]],['Trạng thái',['Đứng ngoài','Chờ','Thành công','Hoàn tác']]];
 return <section className="card"><div className="form">{fields.map(([label,items])=><label key={label}>{label}<select><option>Tất cả</option>{items.map(x=><option key={x}>{x}</option>)}</select></label>)}</div><div className="empty"><strong>Chưa có lần chạy</strong><small>Lịch sử quyết định sẽ xuất hiện khi có sự kiện từ mô hình.</small></div></section>
}
function App(){
 const [tab,setTab]=useState(1),[c,setConfig]=useState(defaults),[i,select]=useState(0),[zoom,setZoom]=useState(false);
 const live=useLive(),active=live.run?.n===c.n?live.run:null;
 const shown=active?.events||[];
 const opportunity=shown.filter(e=>e.state==='Mở cơ hội').at(-1)?.opp;
 const states=Object.fromEntries(active ? Array.from({length:c.n},(_,i)=>[agentId(i),"Quan sát"]) : []);
 for(const event of shown){
   if(event.opp!==opportunity || event.agent==='Oracle')continue;
   if(states[event.agent]==='Thành công' && event.state==='Quan sát')continue;
   states[event.agent]=event.state;
 }
 const update=(k,v)=>setConfig(old=>({...old,[k]:v}));
 const count=<Count value={c.n} change={n=>{update('n',n);select(old=>Math.min(old,n-1))}}/>;
 const p=profiles[i%3];
 return <><TopNav/><header><span className="mark">LN</span><b>LiquidatorNet</b><small>Mô phỏng Python · Testnet Sepolia ở tab riêng</small></header><nav>{tabs.map((t,j)=><button key={t} className={j===tab?'active':''} onClick={()=>setTab(j)}>{t}</button>)}</nav><main><h1>{['Cấu hình lần chạy','Mạng thanh lý','Lịch sử quyết định','So sánh cơ chế','Receipt thật trên Sepolia'][tab]}</h1>
 {tab===0&&<div className="split"><section className="card stack">{count}<div className="form"><Select label="Cơ chế" value={c.mechanism} options={policies} onChange={v=>update('mechanism',v)}/><Select label="Kịch bản" value={c.scenario} options={scenarios} onChange={v=>update('scenario',v)}/></div>{[['collateral','Thế chấp (WETH)'],['debt','Dư nợ (USDC)'],['price','Giá oracle (USDC/WETH)']].map(([k,l])=><label key={k}>{l}<input type="number" min="0.000001" step="any" value={c[k]} onChange={e=>update(k,e.target.value===''?'':Number(e.target.value))} onBlur={()=>{if(!(c[k]>0))update(k,defaults[k])}}/></label>)}</section><aside className="card stack"><h2>Cấu hình hiện tại</h2><b>{c.n} người · {c.mechanism} · {c.scenario}</b><div className="line">Bể Dp khởi tạo<b>{initialPools(c.n).Dp.toLocaleString('vi-VN')} USDC</b></div><div className="line">Bể Cb / Cr / Fl<b>30.000 USDC mỗi bể</b></div><button className="btn black" onClick={()=>setTab(1)}>Xem sơ đồ</button><button className="btn" onClick={()=>save(c)}>Xuất JSON</button><button className="btn" onClick={()=>{setConfig(defaults);select(0)}}>Khôi phục mặc định</button><S0Check key={JSON.stringify(c)} config={c}/></aside></div>}
 {tab===1&&<div className="split"><section className="card"><div className="row spread"><h2>Sơ đồ kết nối</h2><button className="btn" onClick={()=>setZoom(!zoom)}>{zoom?'Thu gọn':'Phóng to'}</button></div><Network states={states} count={c.n} selected={i} onSelect={select} zoom={zoom}/><strong>{active?(active.running?"Đang chạy · ":active.ms>=24000?"Hoàn tất · ":"Tạm dừng · ")+active.n+" người · t = "+(active.ms/1000).toFixed(2)+" s · Giá "+active.price+" · HF "+active.hf.toFixed(3)+" · Nợ "+active.debt+" USDC":"Chọn số người rồi bấm Chạy thị trường"}</strong></section><aside className="stack"><div className="card">{count}</div><LiveControls config={c} live={live}/><div className="card"><small>Người đang chọn</small><div className="big">{agentId(i)}</div>{[['Hồ sơ',p.name],['Ví ban đầu',p.wallet.toLocaleString('vi-VN')+' USDC'],['Tiền gửi',p.deposit.toLocaleString('vi-VN')+' USDC'],['Thế chấp riêng',p.collateral+' WETH']].map(([k,v])=><div className="line" key={k}>{k}<b>{v}</b></div>)}</div><div className="card"><h2>Trạng thái kết nối</h2>{['ABM','SC nguồn vốn','SC thanh lý'].map(x=><div className="line" key={x}>{x}<small>{x==="ABM"?"Python cục bộ":"Chưa kết nối"}</small></div>)}</div></aside></div>}
 {tab===2&&(active?<LiveHistory run={active}/>:<History count={c.n}/>)} {tab===3&&<React.Fragment key={c.n}><Survey n={c.n}/><Comparison4D count={c.n}/></React.Fragment>}{tab===4&&<TestnetTab/>}</main></>
}
createRoot(document.getElementById('root')).render(<App/>);
