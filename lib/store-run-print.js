'use strict';
const SR=require('./store-runs');
const {storeDisplayName}=require('./store-name');
const dueDay=(db,order)=>require('./business-day').orderScheduledDay(order,db.meta?.businessDayActivatedAt);

function runParts(order,run){
 const sh=SR.runShipmentOf(order,run),dispatch=SR.runDispatchOf(order,run);
 const weights=Object.keys(sh?.weights||{}).length?sh.weights:(dispatch?.shipmentWeights||{});
 const ids=sh?.itemIds?.length?sh.itemIds:(dispatch?.shipmentItemIds?.length?dispatch.shipmentItemIds:Object.keys(weights));
 return {sh,dispatch,weights,ids};
}
// Product-only overlays made before handover are already part of the original
// signed document; only later document versions replace that handover.
const correctedDocument=(order,run)=>Array.isArray(order.storeDocumentCorrections?.[String(run)])&&order.storeDocumentCorrections[String(run)].some(row=>row&&!row.productOnly);
function applyCorrections(order,run,lines){
 const corrections=order?.storeDocumentCorrections?.[String(run)];
 if(!Array.isArray(corrections)||!corrections.length)return lines;
 const byId=new Map(corrections.map(row=>[String(row.itemId),row]));
 return lines.map(line=>{
  const corrected=byId.get(String(line.itemId||''));
  if(!corrected)return line;
  const deliveredKg=corrected.productOnly?Number(line.deliveredKg):(corrected.outOfStock||corrected.deferred)?0:Number(corrected.deliveredKg);
  const changed=deliveredKg!==Number(line.deliveredKg);
  // netKg is a derived display value, not a change to the physical return.
  const net=changed&&line.netKg!=null&&line.returnKg!=null&&line.shortageKg!=null?{netKg:+Math.max(0,deliveredKg-Number(line.returnKg)-Number(line.shortageKg)).toFixed(3)}:{};
  // Preserve the new weighing breakdown even if its net equals the previous
  // net, or if this is a pre-handover product-only overlay. A later appended
  // weighing invalidates the old breakdown; never report it as a full total.
  const correctedWeighings=Array.isArray(corrected.weighings)&&!corrected.missingWeighings&&Number(corrected.deliveredKg)===deliveredKg&&Math.abs(corrected.weighings.reduce((sum,row)=>sum+Number(row.netKg||0),0)-deliveredKg)<1e-7;
  const weighingFields=correctedWeighings?{weighings:corrected.weighings,missingWeighings:false}:changed?{weighings:corrected.weighings??null,missingWeighings:!!corrected.missingWeighings}:{};
  return {...line,productId:corrected.productId||line.productId,productName:corrected.productName||line.productName,deliveredKg,...(corrected.outOfStock?{outOfStock:true}:{}),...(corrected.deferred?{deferred:true}:{}),...net,...weighingFields};
 });
}
function serviceDocument(db,order,run,getProduct){
 if(!order||order.orderType!=='STORE'||![1,2].includes(run))return null;
 const {sh,dispatch,weights,ids}=runParts(order,run);
 const saved=order.transportWorkflow===1&&order.transportHandovers?.[String(run)]?.document;
 const scheduledBusinessDay=saved&&Object.hasOwn(saved,'scheduledBusinessDay')?saved.scheduledBusinessDay:dueDay(db,order);
 const pay=db.payments.find(p=>p.orderId===order.id&&Number(p.deliveryRun)===run);
 if(!sh&&!dispatch&&!pay)return null;
 const items=db.orderItems.filter(i=>i.orderId===order.id);
 let lines=ids.map(id=>{
  const item=items.find(i=>i.id===id);if(!item)return null;
  const savedLine=(saved?.lines||[]).find(row=>row.itemId===id);
  const amount=Object.prototype.hasOwnProperty.call(weights,id)?Number(weights[id]):(run===1?SR.r1Kg(item):SR.r2Kg(item));
  const delivery=Array.isArray(dispatch?.lines)?dispatch.lines.find(x=>x.itemId===id):null;
  return amount>0?{itemId:id,description:savedLine?.description??item.description??'',warehouseNote:savedLine?.warehouseNote??sh?.itemNotes?.[id]??'',productId:item.productId,productName:dispatch?.priceLines?.find(x=>x.itemId===id)?.productName||getProduct(item.productId)?.name||'کالای حذف‌شده',deliveredKg:amount,returnKg:delivery?Number(delivery.returnKg||0):null,shortageKg:delivery?Number(delivery.shortageKg||0):null,netKg:delivery?.netKg==null?null:Number(delivery.netKg)}:null;
 }).filter(Boolean);
 if(!lines.length&&Array.isArray(pay?.priceLines))lines=pay.priceLines.filter(x=>Number.isFinite(Number(x.deliveredKg))&&Number(x.deliveredKg)>=0).map(x=>({...((x.itemId)?{itemId:x.itemId}:{}),productName:x.productName||'کالا',deliveredKg:null,returnKg:x.returnKg==null?null:Number(x.returnKg),shortageKg:null,netKg:Number(x.deliveredKg)}));
 lines=applyCorrections(order,run,lines);
 if(!lines.length)return null;
 const included=new Set(lines.map(line=>line.itemId));
 const requestRows=saved?.requestRows||require('./store-request-rows')(order,items.filter(item=>included.has(item.id)),getProduct);
 return {storeOrderKind:order.storeOrderKind||'BULK',orderId:order.id,orderNo:order.orderNo||'—',scheduledBusinessDay,storeName:storeDisplayName(order.storeName,order.branchNo),dispatchPlace:order.dispatchPlace||'',notes:saved?.notes??order.notes??'',...(requestRows.length?{requestRows}:{}),documentNote:sh?.documentNote||'',run,sentAt:sh?.sentAt||dispatch?.sentAt||pay?.verifiedAt||null,sealNumbers:sh?.sealNumbers||[],correctedDocument:correctedDocument(order,run),lines};
}
module.exports={serviceDocument};

// Separate warehouse handover document. Only the outgoing weight belongs here;
// returned/net weights describe later events and must not be substituted for it.
function warehouseServiceDocument(db,order,run,getProduct){
 if(!order||order.orderType!=='STORE'||![1,2].includes(run))return null;
 const {sh,dispatch,weights,ids}=runParts(order,run);
 const customerName=order.storeOrderKind==='PARTIAL'&&order.storePurpose==='CUSTOMER'?require('./customer-identity').customerIdentity(db,order).customerName:'';
 const saved=order.transportWorkflow===1&&order.transportHandovers?.[String(run)]?.document;
 if(saved){
  const savedLines=(saved.lines||[]).map((line,index)=>{const id=line.itemId||ids[index]||'',item=db.orderItems.find(row=>row.orderId===order.id&&row.id===id);return {...line,itemId:id,productId:line.productId||item?.productId||'',description:line.description??(line.itemId?item?.description:undefined)??''};});
  // Older saved documents predate request-row snapshots. Recover only from
  // recorded accepted requests and the saved item IDs; never rewrite the snapshot.
  let requestRows=saved.requestRows;
  if(!requestRows && (order.storeAdditionRequests||[]).some(r=>r.status==='ACCEPTED')){
   const reliableIds=new Set((saved.lines||[]).map(line=>line.itemId).filter(Boolean));
   const byId=new Map(savedLines.filter(line=>reliableIds.has(line.itemId)).map(line=>[line.itemId,line]));
   const original=(db.orderItems||[]).filter(item=>byId.has(item.id)).map(item=>{
    const line=byId.get(item.id);
    // Prefer the handover's values when available; current order items may
    // have subsequently been edited as part of a document correction.
    return {...item,productId:line.productId||item.productId,requestedQty:line.requestedQty??item.requestedQty,requestedUnit:line.requestedUnit??item.requestedUnit};
   });
   requestRows=require('./store-request-rows')(order,original,id=>{
    const line=savedLines.find(x=>x.productId===id);return line?.productName?{name:line.productName}:getProduct(id);
   });
  }
  return {storeOrderKind:order.storeOrderKind||'BULK',customerName,...saved,notes:saved.notes??order.notes??'',scheduledBusinessDay:Object.hasOwn(saved,'scheduledBusinessDay')?saved.scheduledBusinessDay:dueDay(db,order),correctedDocument:correctedDocument(order,run),...(requestRows?.length?{requestRows}:{}),lines:applyCorrections(order,run,savedLines),handedOverToDriver:true};
 }
 const report=serviceDocument(db,order,run,getProduct);
 if(!report)return null;
 const items=(db.orderItems||[]).filter(i=>i.orderId===order.id);
 let lines=ids.map(id=>{
  const item=items.find(i=>i.id===id);if(!item)return null;
  const amount=Object.prototype.hasOwnProperty.call(weights,id)?Number(weights[id]):(run===1?SR.r1Kg(item):SR.r2Kg(item));
  if(!(amount>0))return null;
  return {itemId:id,description:item.description||'',warehouseNote:sh?.itemNotes?.[id]||'',productId:item.productId,productName:dispatch?.priceLines?.find(x=>x.itemId===id)?.productName||getProduct(item.productId)?.name||'کالای حذف‌شده',requestedQty:item.requestedQty??null,requestedUnit:item.requestedUnit||'',deliveredKg:amount,weighings:item[`runR${run}CorrectedKg`]!=null?null:(run===1?item.runR1||[]:item.runR2||[]).flatMap(e=>Array.isArray(e.weighings)?e.weighings:[]),missingWeighings:item[`runR${run}CorrectedKg`]!=null||(run===1?item.runR1||[]:item.runR2||[]).some(e=>!Array.isArray(e.weighings))};
 }).filter(Boolean);
 // Old payment-only records have net, not outgoing, weight. Never invent the missing weight.
 if(!lines.length)lines=report.lines.map(x=>({itemId:x.itemId,productId:x.productId||'',productName:x.productName,requestedQty:null,requestedUnit:'',description:items.find(i=>i.id===x.itemId)?.description||'',deliveredKg:x.deliveredKg}));
 lines=applyCorrections(order,run,lines);
 const planned=order.transportWorkflow===1 ? order.transportAssignments?.[String(run)] : null;
 const driverName=String(order.transportWorkflow===1 ? planned?.driverName||'' : dispatch?.driverName||'').trim();
 const driverStatus=driverName?'ASSIGNED':((order.transportWorkflow===1||sh?.status==='PENDING_SALES'||dispatch?.status==='PENDING_ASSIGN')?'PENDING':'UNKNOWN');
 const included=new Set(lines.map(line=>line.itemId));
 const requestRows=require('./store-request-rows')(order,items.filter(item=>included.has(item.id)),getProduct);
 return {...(order.transportWorkflow===1?{handedOverToDriver:false}:{}),correctedDocument:correctedDocument(order,run),driverStatus,customerName,storeOrderKind:order.storeOrderKind||'BULK',orderId:order.id,orderNo:order.orderNo||'—',warehouseDocumentNo:order.storeWarehouseDocumentNos?.[run]||'',storeName:report.storeName,createdAt:order.createdAt||null,scheduledBusinessDay:dueDay(db,order),notes:order.notes||'',documentNote:sh?.documentNote||'',run,sentAt:report.sentAt,driverName,sealNumbers:report.sealNumbers,lines,...(requestRows.length?{requestRows}:{})};
}
module.exports.warehouseServiceDocument=warehouseServiceDocument;

// A sales-only, read-only preview. Never create shipment, handover or delivery
// facts, and include only rows with weights recorded for this specific run.
function salesServicePreview(db,order,run,getProduct){
 if(!order||order.orderType!=='STORE'||!require('./store-order-kind').allowedRuns(order).includes(run))return null;
 const payment=(db.payments||[]).find(p=>p.orderId===order.id&&Number(p.deliveryRun)===run);
 const correctionPending=!!(payment&&(order.documentEdits||[]).some(e=>e.paymentId===payment.id&&e.status==='PENDING_WAREHOUSE'))||(order.storeWeightCorrections||[]).some(e=>Number(e.run)===run&&['PENDING_SALES','PENDING_WAREHOUSE','PENDING_SALES_FINAL'].includes(e.status));
 const existing=warehouseServiceDocument(db,order,run,getProduct);
 if(existing){
  const {storeOrderKind,customerName,orderId,orderNo,warehouseDocumentNo,storeName,createdAt,scheduledBusinessDay,sentAt,driverName,sealNumbers,correctedDocument,documentNote}=existing;
  const lines=(existing.lines||[]).map(({itemId,productName,description,warehouseNote,requestedQty,requestedUnit,deliveredKg,outOfStock})=>({itemId,productName,description:description||'',warehouseNote:warehouseNote||'',requestedQty:requestedQty??null,requestedUnit:requestedUnit||'',deliveredKg,...(outOfStock?{outOfStock:true}:{})}));
  const requestRows=Array.isArray(existing.requestRows)?existing.requestRows.map(({itemId,productName,description,requestedQty,requestedUnit,source})=>({itemId,productName,description:description||'',requestedQty:requestedQty??null,requestedUnit:requestedUnit||'',source})):undefined;
  return {storeOrderKind,customerName,orderId,orderNo,warehouseDocumentNo,storeName,createdAt,scheduledBusinessDay,sentAt,driverName,sealNumbers,correctedDocument,documentNote,run,lines,...(requestRows?{requestRows}:{}),previewStatus:correctionPending?'CORRECTION_PENDING':'NONFINAL'};
 }
 const lines=(db.orderItems||[]).filter(i=>i.orderId===order.id&&SR.ACTIVE(i)).map(item=>{
  const amount=run===1?SR.r1Kg(item):SR.r2Kg(item);
  const correction=(order.storeDocumentCorrections?.[String(run)]||[]).find(row=>row.itemId===item.id);
  return amount>0?{itemId:item.id,productName:correction?.productName||getProduct(item.productId)?.name||'کالای حذف‌شده',description:item.description||'',warehouseNote:order.storeNoteDrafts?.[String(run)]?.items?.[item.id]||'',requestedQty:item.requestedQty??null,requestedUnit:item.requestedUnit||'',deliveredKg:amount}:null;
 }).filter(Boolean);
 return {storeOrderKind:order.storeOrderKind||'BULK',orderId:order.id,orderNo:order.orderNo||'—',warehouseDocumentNo:'',storeName:storeDisplayName(order.storeName,order.branchNo),createdAt:order.createdAt||null,scheduledBusinessDay:dueDay(db,order),notes:order.notes||'',documentNote:order.storeNoteDrafts?.[String(run)]?.enabled?order.storeNoteDrafts[String(run)].note||'':'',driverName:order.transportAssignments?.[String(run)]?.driverName||'',run,lines,sealNumbers:[],previewStatus:correctionPending?'CORRECTION_PENDING':'UNSENT'};
}
module.exports.salesServicePreview=salesServicePreview;
