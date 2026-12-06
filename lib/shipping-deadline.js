'use strict';
// A business-day deadline applies at the first physical handover of each
// shipment. Subsequent exit/receipt records must never be blocked.
const {businessDay,orderScheduledDay}=require('./business-day');
const {fail}=require('./http');
function dueDay(order,activation){
 const scheduled=orderScheduledDay(order,activation);
 if(scheduled)return scheduled;
 // On-site orders have no independent appointment: the explicitly chosen
 // policy is their own registration business day, not today's date.
 return order?.orderType==='ONSITE'?businessDay(order.createdAt)||null:null;
}
function assertHandoverDay(order,activation,now=new Date()){
 const due=dueDay(order,activation),today=businessDay(now);
 if(!due)fail(409,'روز کاری تحویل تعیین نشده است؛ فروش ابتدا موعد جدید را ثبت کند.','DELIVERY_DAY_MISSING');
 if(!today||today!==due)fail(409,'تحویل فیزیکی فقط در تاریخ تعیین‌شده مجاز است؛ برای تعیین موعد جدید با فروش هماهنگ کنید.','DELIVERY_DAY_MISMATCH');
}
// A shared order deadline cannot be rewritten after the first actual handover.
function canChange(order,audit=[]) {
 if(!order||['CANCELLED','CLOSED','EXITED','OUT_OF_STOCK','STORE_PENDING_SALES'].includes(order.status))return false;
 if(order.pickupHandover||order.warehouseHandover||order.transportDeparture||Object.keys(order.transportHandovers||{}).length||Object.keys(order.transportStoreTrips||{}).length)return false;
 if([...(order.dispatches||[]),order.dispatch].some(d=>d&&['DRIVER_EXIT_REPORTED','IN_TRANSIT','DELIVERED','SALES_FINALIZED','CLOSED'].includes(d.status)))return false;
 return !audit.some(e=>e.entityType==='order'&&e.entityId===order.id&&['PICKUP_PHYSICAL_HANDOVER','WAREHOUSE_PHYSICAL_HANDOVER','TRANSPORT_WAREHOUSE_HANDOVER'].includes(e.action));
}
module.exports={dueDay,assertHandoverDay,canChange};
