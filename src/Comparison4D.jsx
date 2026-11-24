import React,{useState} from 'react';
const num=x=>x.toLocaleString('vi-VN',{maximumFractionDigits:6});
export default function Comparison4D({count}){
 const [seed,S]=useState('1'),[gas,G]=useState('2'),[scarce,F]=useState(false),[rows,R]=useState([]),[busy,B]=useState(false),[error,E]=useState('');
 async function execute(){B(true);E('');R([]);try{
 const resp=await fetch('/api/compare',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({n:count,seed:+seed,gas:+gas,scarce})});
 if(!resp.ok)throw Error();R(await resp.json())
 }catch{E('Kiểm tra FastAPI và tham số.')}finally{B(false)}}
 return <section className="card stack"><h2>Thí nghiệm {count} người · 24 giây</h2><p>Giá 1.800 → 1.700 → 1.600. Mỗi cơ chế bắt đầu từ cùng hồ sơ và seed. Số người lấy từ cấu hình đã chọn. Các tham số dưới đây dành riêng cho phép so sánh.</p>
 <fieldset disabled={busy} className="form"><label>Seed<input type="number" value={seed} onChange={e=>{S(e.target.value);R([])}}/></label><label>Gas quy đổi USDC<input type="number" value={gas} onChange={e=>{G(e.target.value);R([])}}/></label><label><input type="checkbox" checked={scarce} onChange={e=>{F(e.target.checked);R([])}}/>Giới hạn flash loan ở 5.000 USDC</label></fieldset>
 <button className="btn black" disabled={busy||!seed||!gas||!Number.isInteger(+seed)||+seed<0||+seed>2147483647||+gas<0||+gas>1000} onClick={execute}>{busy?'Đang tính…':'So sánh M0 / M1 / M2'}</button>{error}
 {rows.length>0&&<><div className="table"><table><thead><tr><th>Chỉ tiêu</th>{rows.map(r=><th key={r.policy}>{r.policy}</th>)}</tr></thead><tbody>{[['Trần quỹ (USDC)','cap'],['Quỹ thực chi (USDC)','spent'],['Nợ xử lý (USDC)','processed'],['Thời gian mất an toàn (s)','unsafe']].map(([l,k])=><tr key={k}><td>{l}</td>{rows.map(r=><td key={r.policy}>{num(r[k])}</td>)}</tr>)}</tbody></table></div>
 {rows.map(r=><article key={r.policy}><h2>{r.policy} · Quyết định trước kỳ</h2>{r.decisions.map((d,i)=><details key={d.agent}><summary>{d.agent} · {d.registered?'Đăng ký':'Không đăng ký'} · Lợi ích ròng {num(r.gains[i])} USDC</summary><p>Giá trị tăng thêm dự kiến {num(d.benefit)} USDC; phí tự trả nếu đăng ký {d.fee} USDC. Đã giải ngân Cr: {d.used?'Có':'Chưa'}.</p>{r.ledger.filter(e=>e.agent===d.agent).map((e,j)=><div key={j}>{e.ms} ms · {e.kind} · {num(e.amount)} USDC</div>)}</details>)}</article>)}</>}
 </section>
}
