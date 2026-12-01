import React from 'react';
import {agentId} from './model';
export default function Network({states={},count,selected,onSelect,zoom}){
 const radius=Math.max(172,count*12), center=radius+60, side=count>15?49:66;
 const nodes=Array.from({length:count},(_,i)=>{
   const a=-Math.PI/2+i*2*Math.PI/count;
   return {i,x:center+radius*Math.cos(a),y:center+radius*Math.sin(a)};
 });
 return <div className="board"><svg aria-label="Mạng người thanh lý" className={count>15?'many':''} style={zoom?{minWidth:850,maxHeight:'none'}:{}} viewBox={`0 0 ${2*center} ${2*center}`}>
 <circle cx={center} cy={center} r={radius} fill="none" stroke="#9eb4d8"/>
 {nodes.map(({i,x,y})=><line key={i} x1={center} y1={center} x2={x} y2={y} stroke="#8fa8d0"/>)}
 <circle cx={center} cy={center} r="59" fill="#123d9b"/>
 {['HỢP ĐỒNG','THANH LÝ'].map((t,j)=><text key={t} x={center} y={center-3+j*18} fill="white" textAnchor="middle" fontSize="13">{t}</text>)}
 {nodes.map(({i,x,y})=><g key={i} className="agent" role="button" tabIndex="0" aria-label={agentId(i)} aria-pressed={selected===i} transform={`translate(${x} ${y})`} onClick={()=>onSelect(i)} onKeyDown={e=>{if(['Enter',' '].includes(e.key)){e.preventDefault();onSelect(i)}}}>
 <rect x={-side/2} y={-side/2} width={side} height={side} rx="6" fill={({'Thành công':'#6bd6a1','Quan sát':'#dceaff','Đến hàng chờ':'#c6ddff','Sẵn sàng':'#c6ddff','Chờ xác nhận':'#c6ddff','Huy động vốn':'#ffe7aa'})[states[agentId(i)]] || (selected===i?'#dceaff':'white')} stroke="#1757e8" strokeWidth={selected===i?3:1}/>
 {states[agentId(i)]==="Thành công" && <text x={side/2-15} y={-side/2+15} fill="#17552b">✓</text>}<circle cy="-10" r="5"/><path d="M-9 2 Q-8 -7 0 -7 Q8 -7 9 2Z"/><text y="18" textAnchor="middle" fontSize="13">{agentId(i)}</text></g>)}</svg></div>
}
