'use strict';
const {eventDay}=require('./business-day');
// These states are terminal for the order, not merely the end of one unit's
// work. Settled, returned and cancellation-pending records can still need work.
const TERMINAL=new Set(['CLOSED','EXITED','OUT_OF_STOCK','CANCELLED']);
function productionDay(order,activatedAt){
 const stamp=TERMINAL.has(order.status)?(order.closedAt||order.exitedAt||order.cancelledAt||order.updatedAt||order.warehouseCompletedAt||order.createdAt):order.createdAt;
 return eventDay(stamp,activatedAt);
}
function productionScope(order,{today='',q='',from='',to='',all=false,activatedAt}={}){
 const day=productionDay(order,activatedAt);
 if(from||to)return !!day&&(!from||day>=from)&&(!to||day<=to);
 if(q||all)return true;
 return !TERMINAL.has(order.status)||day===today;
}
module.exports={TERMINAL,productionDay,productionScope};
