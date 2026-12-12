'use strict';
const {eventDay}=require('./business-day');
// Older ordinary exits recorded the exit timestamp only on the order. If it is
// absent entirely, use the entry date so legacy records remain searchable.
function visitHistoryDay(visit,order,activatedAt){
 const stamp=visit.status==='EXITED'?(visit.exitedAt||order?.exitedAt||visit.createdAt):visit.createdAt;
 return eventDay(stamp,activatedAt);
}
function visitHistoryScope(visit,order,{today='',q='',from='',to='',all=false,activatedAt}={}){
 const day=visitHistoryDay(visit,order,activatedAt);
 if(from||to)return !!day&&(!from||day>=from)&&(!to||day<=to);
 return !!q||all||visit.status!=='EXITED'||day===today;
}
module.exports={visitHistoryDay,visitHistoryScope};
