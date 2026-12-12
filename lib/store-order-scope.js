'use strict';
const {eventDay}=require('./business-day');
const TERMINAL=new Set(['CLOSED','CANCELLED','OUT_OF_STOCK','EXITED']);
const isPending=x=>String(x?.status||'').startsWith('PENDING');
// A closed order may still have a document, addition or cancellation review
// that requires attention. Keep such work on the desk regardless of age.
function hasOpenStoreWork(order){
 if(!TERMINAL.has(order.status))return true;
 if(['storeWeightCorrections','storeAdditionRequests','storeCancellationRequests','documentEdits'].some(key=>(order[key]||[]).some(isPending)))return true;
 if(isPending(order.pickupCancellation))return true;
 if(Object.values(order.transportStoreTrips||{}).some(trip=>trip&&trip.status!=='CLOSED'))return true;
 const runs=[...(Array.isArray(order.dispatches)?order.dispatches:[]),...(order.dispatch?[order.dispatch]:[])];
 if(runs.some(run=>!['CLOSED','SALES_FINALIZED'].includes(run.status)))return true;
 return false;
}
function storeOrderDay(order,activatedAt){
 const when=TERMINAL.has(order.status)?(order.closedAt||order.cancelledAt||order.exitedAt||order.updatedAt||order.warehouseCompletedAt||order.createdAt):order.createdAt;
 return eventDay(when,activatedAt);
}
function storeOrderScope(order,{today='',q='',from='',to='',all=false,activatedAt}={}){
 const day=storeOrderDay(order,activatedAt);
 if(from||to)return !!day&&(!from||day>=from)&&(!to||day<=to);
 if(q||all)return true;
 return hasOpenStoreWork(order)||day===today;
}
module.exports={hasOpenStoreWork,storeOrderDay,storeOrderScope};
