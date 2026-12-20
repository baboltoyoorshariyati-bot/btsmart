'use strict';
// A narrow, read-only projection: never serialize an enriched order, payment,
// contact details, delivery documents or arbitrary free-form order notes.
const {route,fail}=require('../http');
const store=require('../store');
const {storeDisplayName}=require('../store-name');
const {matches}=require('../history-search');

const PHASE={
 WAREHOUSE_PENDING:'WAREHOUSE_PENDING', WAREHOUSE_PREPARING:'WAREHOUSE_PREPARING',
 RETURNED_TO_SALES:'RETURNED', RETURNED_TO_STORE:'RETURNED',
 SETTLEMENT_PENDING:'FINISHED', SETTLED:'FINISHED', CLOSED:'FINISHED',
 EXITED:'EXITED', DELIVERED:'EXITED', OUT_OF_STOCK:'OUT_OF_STOCK',
 LINE_CANCEL_PENDING:'CANCELLATION_PENDING', CANCEL_RETURN_PENDING:'CANCELLATION_PENDING', CANCELLED:'CANCELLED'
};
function reachedWarehouse(order, warehouseNotices){
 if(!['STORE','REMOTE','ONSITE'].includes(order.orderType)||!Object.hasOwn(PHASE,order.status))return false;
 if(order.status!=='CANCELLED')return true;
 // Cancellation can also happen before a scheduled order ever reached the
 // warehouse. Only include cancelled records with positive historical evidence.
 return !!(order.warehouseAcceptedAt||order.activatedAt||order.quickSentAt||order.warehouseCompletedAt||warehouseNotices.has(order.id));
}
route('GET','/api/production/orders',{roles:['production']},ctx=>{
 const offset=Number(ctx.query.get('offset')||0),limit=Number(ctx.query.get('limit')||25);
 if(!Number.isSafeInteger(offset)||offset<0||!Number.isSafeInteger(limit)||limit<1||limit>100)fail(400,'صفحه‌بندی سفارش‌ها معتبر نیست.');
 const q=String(ctx.query.get('q')||'').trim().slice(0,80),db=store.get();
 const from=String(ctx.query.get('from')||''),to=String(ctx.query.get('to')||'');
 const validDate=v=>!v||(/^\d{4}-\d{2}-\d{2}$/.test(v)&&!Number.isNaN(Date.parse(v+'T00:00:00Z'))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v);
 if(!validDate(from)||!validDate(to)||(from&&to&&from>to))fail(400,'بازه تاریخ معتبر نیست.');
 const scope={today:require('../domain').businessToday(),q,from,to,all:ctx.query.get('view')!=='daily'||ctx.query.get('all')==='1',activatedAt:db.meta?.businessDayActivatedAt};
 const customers=new Map(db.customers.map(c=>[c.id,c])),visits=new Map(db.visits.map(v=>[v.id,v]));
 const warehouseNotices=new Set((db.notifications||[]).filter(n=>n.entityType==='order'&&n.targetRole==='warehouse'&&['NEW_ORDER','NEW_REMOTE_ORDER','STORE_ORDER_QUICK_SENT','STORE_ORDER_APPROVED','STORE_ORDER_DUE','REMOTE_ORDER_DUE'].includes(n.type)).map(n=>n.entityId));
 const identity=o=>{
  const c=customers.get(o.customerId||visits.get(o.visitId)?.customerId);
  return o.orderType==='STORE'?{storeName:storeDisplayName(o.storeName||'فروشگاه',o.branchNo),customerName:String(o.customerName||'').trim()}:{storeName:'',customerName:String(c?.name||'').trim()};
 };
 const rows=db.orders.filter(o=>reachedWarehouse(o,warehouseNotices)).filter(o=>require('../production-scope').productionScope(o,scope)).filter(o=>{const n=identity(o);return matches(q,[o.orderNo,n.storeName,n.customerName]);}).slice().reverse();
 const revision=require('node:crypto').createHash('sha256').update(JSON.stringify(rows.map(o=>o.id))).digest('hex');
 if(ctx.query.get('revision')&&ctx.query.get('revision')!==revision)fail(409,'فهرست تغییر کرده است؛ دوباره آن را دریافت کنید.');
 const selected=rows.slice(offset,offset+limit),byId=new Map(selected.map(o=>[o.id,o])),items=new Map(),products=new Map(db.products.map(p=>[p.id,p]));
 for(const i of db.orderItems){const order=byId.get(i.orderId);if(!order||i.deletedAt||(i.itemStatus==='CANCELLED'&&order.status!=='CANCELLED'))continue;if(!items.has(i.orderId))items.set(i.orderId,[]);items.get(i.orderId).push({productName:String(products.get(i.productId)?.name||'کالای حذف‌شده'),requestedQty:i.requestedQty,requestedUnit:String(i.requestedUnit||'')});}
 const orders=selected.map(o=>({id:o.id,orderNo:String(o.orderNo||''),orderType:o.orderType,storeOrderKind:o.orderType==='STORE'?(o.storeOrderKind==='PARTIAL'?'PARTIAL':'BULK'):null,...identity(o),createdAt:o.createdAt||null,scheduledAt:o.scheduledAt||null,...(o.warehouseEntryByDeliveryDay?{warehouseEntryByDeliveryDay:true,deliveryDate:o.deliveryDate||null}:{}),status:PHASE[o.status],items:items.get(o.id)||[]}));
 return {body:{orders,total:rows.length,offset,limit,revision}};
});

// This view is computed server-side over the full eligible population, not a
// paginated order page. It never exposes the unrestricted warehouse endpoint.
route('GET','/api/production/today-stats',{roles:['production']},()=>{
 const {incomingToday}=require('../warehouse-incoming-today');
 const {businessToday}=require('../domain');
 return {body:incomingToday(store.get(),businessToday(),{orderTypes:['STORE','REMOTE','ONSITE']})};
});
