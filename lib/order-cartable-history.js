'use strict';
// Notifications are evidence that a task was routed to a cartable, not proof
// that anyone opened/read it. Match only known completion actions; when audit
// or correlation data is absent we explicitly leave the interval unresolved.
const rules={
 'sales:NEW_VISIT':['CREATE_ORDER','CANCEL_ONSITE_VISIT'],
 'sales:STORE_ORDER_PENDING':['APPROVE_STORE_ORDER','QUICK_SEND_STORE_ORDER','CANCEL_STORE_ORDER','SALES_CANCEL_STORE_ORDER'],
 'warehouse:NEW_ORDER':['WAREHOUSE_ACCEPT_ORDER'],
 'warehouse:NEW_REMOTE_ORDER':['WAREHOUSE_ACCEPT_ORDER'],
 'warehouse:STORE_ORDER_QUICK_SENT':['WAREHOUSE_ACCEPT_ORDER'],
 'warehouse:STORE_ORDER_APPROVED':['WAREHOUSE_ACCEPT_ORDER'],
 'warehouse:STORE_ORDER_DUE':['WAREHOUSE_ACCEPT_ORDER'],
 'warehouse:REMOTE_ORDER_DUE':['WAREHOUSE_ACCEPT_ORDER'],
 'warehouse:PICKUP_ENTRY':['PICKUP_PHYSICAL_HANDOVER','PICKUP_CANCELLATION_REQUESTED'],
 'dispatch:TRANSPORT_ORDER_READY':['TRANSPORT_PLAN_ASSIGNED'],
 'sales:RETURN_FROM_WAREHOUSE':['RESUBMIT_TO_WAREHOUSE','STORE_ORDER_RETURNED_TO_STORE','CANCEL_REMOTE_ORDER','SALES_CANCEL_STORE_ORDER'],
 'store:STORE_ORDER_RETURNED':['STORE_ORDER_RETURNED_TO_SALES'],
 'driver:DRIVER_ASSIGNMENT':['DISPATCH_DRIVER_EXIT'],
 'gate:DISPATCH_DRIVER_EXIT_PENDING':['DISPATCH_GATE_EXIT'],
 'sales:TRANSPORT_WAREHOUSE_HANDOVER':['STORE_TRANSPORT_SALES_REVIEW','TRANSPORT_INVOICE_PREPARED'],
 'sales:WAREHOUSE_DONE':['FINAL_SETTLEMENT','TRANSPORT_INVOICE_PREPARED','SEND_TO_DISPATCH'],
 'sales:STORE_ADDITION_REQUESTED':['STORE_ADDITION_SALES_REVIEWED'],
 'warehouse:STORE_ADDITION_APPROVED':['STORE_ADDITION_WAREHOUSE_REVIEWED'],
 'warehouse:CUSTOMER_ADDITION_REQUESTED':['CUSTOMER_ADDITION_REVIEWED'],
 'sales:STORE_WEIGHT_CORRECTION_REQUESTED':['STORE_WEIGHT_CORRECTION_SALES_REVIEWED'],
 'warehouse:STORE_WEIGHT_CORRECTION_REQUESTED':['STORE_WEIGHT_CORRECTION_WAREHOUSE_COMPLETED','STORE_WEIGHT_CORRECTION_WAREHOUSE_REJECTED'],
 'sales:STORE_RUN_R1_SENT':['STORE_RUN_R1_DISPATCHED','STORE_TRANSPORT_SALES_REVIEW'],
 'sales:STORE_RUN_R2_SENT':['STORE_RUN_R2_DISPATCHED','STORE_TRANSPORT_SALES_REVIEW'],
 'gate:STORE_TRANSPORT_EXIT_READY':['STORE_TRANSPORT_DEPARTURE'],
 'gate:TRANSPORT_INVOICE_READY':['TRANSPORT_DEPARTURE'],
 'gate:SETTLEMENT_DONE':['FINAL_EXIT','PICKUP_GOODS_EXIT'],
 'gate:CUSTOMER_EXIT_READY':['CUSTOMER_PHYSICAL_EXIT'],
};
const labels={sales:'فروش',warehouse:'انبار',dispatch:'ترابری',gate:'نگهبانی',store:'فروشگاه',driver:'راننده'};
function cartableHistory(order,notifications,events){
 const rows=(notifications||[]).filter(n=>(n.entityType==='order'&&n.entityId===order.id)||(n.entityType==='visit'&&order.visitId&&n.entityId===order.visitId));
 const entries=rows.filter(n=>labels[n.targetRole]&&n.createdAt).map(n=>{
  const actions=(n.type==='WAREHOUSE_DONE'&&order.orderType==='STORE')?null:rules[`${n.targetRole}:${n.type}`],start=Date.parse(n.createdAt),run=n.run||(/R1_/.test(n.type)?1:/R2_/.test(n.type)?2:null);
  const entry=actions&&Number.isFinite(start)?events.find(e=>{
   const at=Date.parse(e.createdAt);if(!actions.includes(e.action)||!Number.isFinite(at)||at<start)return false;
   if(n.requestId&&String(e.details?.requestId||'')!==String(n.requestId))return false;
   if(run&&Number(e.details?.run||0)!==Number(run)&&!e.action.includes(`R${run}_`))return false;
   return true;
  }):null;
  return {id:n.id,role:n.targetRole,roleLabel:labels[n.targetRole],type:n.type,kind:actions?'entry':'notification',message:n.message||'',enteredAt:n.createdAt,run:run||null,requestId:n.requestId||null,action:entry?{action:entry.action,at:entry.createdAt,actor:entry.actor||null}:null,elapsedMs:entry?Math.max(0,Date.parse(entry.createdAt)-start):null};
 });
 // Warehouse acceptance is a documented transition to preparation. The end
 // is its first recorded finalization, handover or return, not a guessed exit.
 const terminal=['WAREHOUSE_FINALIZE','PICKUP_PHYSICAL_HANDOVER','TRANSPORT_WAREHOUSE_HANDOVER','STORE_RUN_R1_SEND','STORE_RUN_R2_SEND','RETURN_TO_SALES','STORE_ORDER_OUT_OF_STOCK','STORE_PARTIAL_OUT_OF_STOCK'];
 for(let i=0;i<events.length;i++){
  const start=events[i];if(start.action!=='WAREHOUSE_ACCEPT_ORDER'||!start.createdAt)continue;
  const accepted=Date.parse(start.createdAt);if(!Number.isFinite(accepted))continue;
  const end=events.slice(i+1).find(e=>terminal.includes(e.action)||e.action==='WAREHOUSE_ACCEPT_ORDER');
  const action=end&&terminal.includes(end.action)&&Number.isFinite(Date.parse(end.createdAt))&&Date.parse(end.createdAt)>=accepted?end:null;
  entries.push({id:'accepted:'+start.seq,role:'warehouse',roleLabel:labels.warehouse,type:'WAREHOUSE_PREPARATION',kind:'entry',message:'شروع دوره پس از دریافت سفارش در انبار؛ پایان با اولین ثبت وزن نهایی، ارسال یا ارجاع.',enteredAt:start.createdAt,action:action?{action:action.action,at:action.createdAt,actor:action.actor||null}:null,elapsedMs:action?Date.parse(action.createdAt)-accepted:null});
 }
 return entries.sort((a,b)=>String(a.enteredAt).localeCompare(String(b.enteredAt)));
}
module.exports={cartableHistory};
