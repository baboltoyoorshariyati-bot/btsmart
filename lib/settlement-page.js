'use strict';
// Settlement read model. Pages are invoice records, not orders: a single order
// can have several independently searchable and printable invoices.
const {orderScheduledDay}=require('./business-day');
const normalize=value=>String(value??'').replace(/[۰-۹]/g,c=>String('۰۱۲۳۴۵۶۷۸۹'.indexOf(c))).replace(/[٠-٩]/g,c=>String('٠١٢٣٤٥٦٧٨٩'.indexOf(c))).replace(/[يى]/g,'ی').replace(/ك/g,'ک').replace(/[\u200c\u200d]/g,' ').replace(/\s+/g,' ').trim().toLowerCase();
const issuedTransport=o=>o.transportWorkflow===1&&o.deliveryMode==='DELIVERY'&&o.transportInvoice&&['PREPARED','CLOSED'].includes(o.transportInvoice.status);
const noGoods=(o,items)=>o.status==='SETTLEMENT_PENDING'&&!o.transportInvoice&&items.length>0&&items.every(i=>i.itemStatus==='OUT_OF_STOCK'&&i.warehouseStatus==='OUT_OF_STOCK'&&i.deliveredKg!=null&&Number(i.deliveredKg)===0);
function settlementPage(db,{kind='pending',q='',from='',to='',offset=0,limit=10}={}){
 const grouped=rows=>{const map=new Map();for(const row of rows){if(!map.has(row.orderId))map.set(row.orderId,[]);map.get(row.orderId).push(row);}return map;};
 const payments=grouped(db.payments||[]),items=kind==='issued'?null:grouped(db.orderItems||[]);
 const customers=new Map((db.customers||[]).map(c=>[c.id,c])),visits=new Map((db.visits||[]).map(v=>[v.id,v]));
 const orders=(db.orders||[]).filter(o=>{
  const pays=payments.get(o.id)||[];
  return o.orderType!=='STORE'&&((['SETTLEMENT_PENDING','SETTLED','EXITED'].includes(o.status)&&!['DELIVERED','SALES_FINALIZED','CLOSED'].includes(o.dispatch?.status))||(pays.length>0&&!['SETTLEMENT_PENDING','SETTLED','EXITED'].includes(o.status)));
 }).sort((a,b)=>String(b.updatedAt||b.createdAt||'').localeCompare(String(a.updatedAt||a.createdAt||'')));
 const records=[],transport=[];q=normalize(q);
 for(const o of orders){
  const pays=payments.get(o.id)||[];
  if(kind!=='issued'){
   const none=noGoods(o,(items.get(o.id)||[]).filter(i=>i.itemStatus!=='CANCELLED'));
   if(kind==='no-goods'?none:o.status==='SETTLEMENT_PENDING'&&!issuedTransport(o)&&!none)records.push({order:o});
   continue;
  }
  if(!(['SETTLED','EXITED'].includes(o.status)||(pays.length&&!['SETTLEMENT_PENDING','CANCELLED'].includes(o.status)&&!pays[0]?.archived)||issuedTransport(o)))continue;
  const day=orderScheduledDay(o,db.meta?.businessDayActivatedAt)||'';
  if((from||to)&&(!day||(from&&day<from)||(to&&day>to)))continue;
  const customer=customers.get(o.customerId||visits.get(o.visitId)?.customerId);
  const matches=pay=>!q||[customer?.name||o.storeName||'—',customer?.phone||'—',o.orderNo,pay?.invoiceNumber].some(v=>normalize(v).includes(q));
  if(issuedTransport(o)&&!pays.length&&matches(o.transportInvoice))transport.push({order:o,transport:true});
  for(const pay of pays){
   const edit=(o.documentEdits||[]).slice().reverse().find(row=>row.paymentId===pay.id);
   if(edit?.status!=='PENDING_WAREHOUSE'&&matches(pay))records.push({order:o,paymentId:pay.id});
  }
 }
 const all=transport.concat(records);
 // An offset is valid only for the same ordered set. Detect inserts, deletes
 // and reordering between requests rather than silently skipping a record.
 const revision=require('node:crypto').createHash('sha256').update(JSON.stringify(all.map(r=>[r.order.id,r.transport?'transport':r.paymentId||'order']))).digest('hex');
 return {total:all.length,offset,limit,revision,records:all.slice(offset,offset+limit)};
}
module.exports={settlementPage};
