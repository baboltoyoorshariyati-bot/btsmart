'use strict';
const {fail}=require('./http');
const DAY=86400000, DAYS=[7,30,90];
function parseDay(value){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(value||''))return NaN;
 const n=Date.parse(value+'T00:00:00.000Z');return Number.isFinite(n)&&new Date(n).toISOString().slice(0,10)===value?n:NaN;
}
const dateKey=n=>new Date(n).toISOString().slice(0,10);
function trends(db,{today,days=30,from,compareFrom,dayOf}){
 const length=Number(days);if(!DAYS.includes(length))fail(400,'بازه باید ۷، ۳۰ یا ۹۰ روز باشد.');
 const now=parseDay(today);if(!Number.isFinite(now))fail(400,'روز کاری معتبر نیست.');
 if((!!from)!=(!!compareFrom))fail(400,'تاریخ شروع هر دو دوره را وارد کنید.');
 const a=from?parseDay(from):now-(length-1)*DAY,b=compareFrom?parseDay(compareFrom):a-length*DAY;
 if(!Number.isFinite(a)||!Number.isFinite(b)||a+(length-1)*DAY>now||b+(length-1)*DAY>now)fail(400,'تاریخ شروع معتبر نیست یا پایان دوره از روز کاری جاری عبور می‌کند.');
 const make=start=>({from:dateKey(start),to:dateKey(start+(length-1)*DAY),points:Array.from({length},(_,i)=>({day:dateKey(start+i*DAY),sales:0,orders:0})),excludedSales:0});
 const period=make(a),comparison=make(b),periods=[period,comparison];
 const findPoint=(p,day)=>{if(!day||day<p.from||day>p.to)return null;const index=(parseDay(day)-parseDay(p.from))/DAY;return Number.isInteger(index)?p.points[index]||null:null;};
 const orders=new Map((db.orders||[]).map(o=>[o.id,o]));
 for(const o of orders.values()){
  if(o.status==='CANCELLED')continue;
  const day=dayOf(o.createdAt);for(const p of periods){const pt=findPoint(p,day);if(pt)pt.orders++;}
 }
 for(const invoice of db.payments||[]){
  const o=orders.get(invoice.orderId);if(!o||o.status==='CANCELLED')continue;
  const day=dayOf(invoice.verifiedAt||invoice.createdAt);
  const valid=invoice.totalAmount!==null&&invoice.totalAmount!==undefined&&invoice.totalAmount!==''&&Number.isSafeInteger(Number(invoice.totalAmount))&&Number(invoice.totalAmount)>=0;
  for(const p of periods){const pt=findPoint(p,day);if(!pt)continue;if(!valid)p.excludedSales++;else pt.sales+=Number(invoice.totalAmount);}
 }
 for(const p of periods){p.totalSales=p.points.reduce((n,x)=>n+x.sales,0);p.totalOrders=p.points.reduce((n,x)=>n+x.orders,0);}
 return {days:length,period,comparison};
}
module.exports={trends};
