'use strict';
// Sales print choices belong to a particular issued document, not to the
// warehouse handover snapshot or to an order-wide preference.
const {fail}=require('./http');
// Older documents always printed row notes. Missing settings retain that behavior.
const defaults=()=>({order:false,warehouse:false,sales:false,salesText:'',rows:true,noPrice:false});
function clean(value,previous=defaults()){
 if(value==null)return {...previous};
 if(typeof value!=='object'||Array.isArray(value))fail(400,'تنظیمات توضیحات چاپ معتبر نیست.');
 const result={...defaults(),...previous};
 for(const key of ['order','warehouse','sales','rows','noPrice']){
  if(Object.hasOwn(value,key)){
   if(typeof value[key]!=='boolean')fail(400,'وضعیت توضیحات چاپ معتبر نیست.');
   result[key]=value[key];
  }
 }
 if(Object.hasOwn(value,'salesText')){
  if(typeof value.salesText!=='string')fail(400,'توضیحات فروش معتبر نیست.');
  if(value.salesText.length>1000)fail(400,'توضیحات فروش بیش از 1000 کاراکتر است.');
  if(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/.test(value.salesText))fail(400,'توضیحات فروش شامل نویسه نامعتبر است.');
  result.salesText=value.salesText;
 }
 return result;
}
function available(order,db,key){
 if(!['invoice','shipment','store-invoice','store-1','store-2'].includes(key))return false;
 if(key==='store-invoice')return order.orderType==='STORE'&&db.payments.some(p=>p.orderId===order.id&&!p.deliveryRun&&p.invoiceNumber);
 if(key.startsWith('store-')){
  const run=Number(key.slice(-1));
  return order.orderType==='STORE'&&require('./store-order-kind').allowedRuns(order).includes(run)&&!!(order.transportHandovers?.[String(run)]?.document||order.storeRunOps?.[run===1?'r1Shipment':'r2Shipment']||db.payments.some(p=>p.orderId===order.id&&Number(p.deliveryRun)===run));
 }
 if(order.orderType==='STORE')return false;
 if(key==='shipment')return !!order.transportInvoice;
 return order.status==='SETTLEMENT_PENDING'||!!order.transportInvoice||db.payments.some(p=>p.orderId===order.id&&p.invoiceNumber);
}
function snapshot(order,db,key){
 const run=/^store-[12]$/.test(key)?Number(key.slice(-1)):0;
 const hand=run?order.transportHandovers?.[String(run)]?.document:(order.pickupHandover?.document||order.warehouseHandover?.document||order.transportHandovers?.['0']?.document);
 const shipment=run?order.storeRunOps?.[run===1?'r1Shipment':'r2Shipment']:null;
 const delivered=run?(hand?.lines||[]):(hand?.items||[]);
 const ids=new Set((delivered.length?delivered.map(l=>l.itemId):(shipment?.itemIds||[])).filter(Boolean));
 const all=db.orderItems.filter(i=>i.orderId===order.id&&i.itemStatus!=='CANCELLED');
 const relevant=run&&ids.size?all.filter(i=>ids.has(i.id)):all;
 const products=new Map((db.products||[]).map(p=>[p.id,p.name]));
 const event=[...(db.audit||[])].reverse().find(e=>e.entityType==='order'&&e.entityId===order.id&&['WAREHOUSE_FINALIZE','WAREHOUSE_DOCUMENT_EDITED'].includes(e.action));
 const recorded=new Map((event?.details?.items||[]).map(i=>[i.itemId,i]));
 const recordedHand=new Map(delivered.map(i=>[i.itemId,i]));
 const rows=relevant.map(i=>{
  const d=recordedHand.get(i.id)||{},r=recorded.get(i.id)||{};
  return {itemId:i.id,productName:d.productName||r.productName||products.get(i.productId)||'محصول',orderText:d.description??r.description??i.description??'',warehouseText:d.warehouseNote??shipment?.itemNotes?.[i.id]??r.note??i.warehouseNote??''};
 });
 return {orderText:hand?.notes??order.notes??'',warehouseText:hand?.documentNote??shipment?.documentNote??order.warehouseDocumentNote??'',rows};
}
function read(order,db,key){
 if(!available(order,db,key))fail(404,'سند موردنظر برای تنظیم چاپ در دسترس نیست.');
 return order.salesPrintDocuments?.[key]||{revision:0,settings:defaults(),snapshot:snapshot(order,db,key)};
}
function create(order,db,key,settings){
 const docs=order.salesPrintDocuments||{};
 if(docs[key])return docs[key];
 const created={revision:1,settings:clean(settings),snapshot:snapshot(order,db,key)};
 // Assign the whole property: the SQL-backed live collection persists proxy
 // writes, not mutations on the raw object returned by an assignment.
 order.salesPrintDocuments={...docs,[key]:created};
 return created;
}
function update(order,db,key,body){
 const prior=read(order,db,key);
 if(!Number.isSafeInteger(body?.expectedRevision)||body.expectedRevision!==prior.revision)fail(409,'تنظیمات چاپ تغییر کرده است؛ سند را دوباره باز کنید.');
 const settings=clean(body.settings,prior.settings);
 const next={revision:prior.revision+1,settings,snapshot:prior.snapshot};
 order.salesPrintDocuments={...(order.salesPrintDocuments||{}),[key]:next};
 return {prior,next};
}
module.exports={defaults,clean,available,snapshot,read,create,update};
