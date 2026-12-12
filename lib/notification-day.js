'use strict';
const {eventDay}=require('./business-day');
// Inbox scope is a single system business day, not a rolling 24-hour window.
// Keep undated/invalid and other-day events in storage, but out of the inbox.
function notificationDayScope(db,now=new Date()){
 const activatedAt=db.meta?.businessDayActivatedAt,day=eventDay(now,activatedAt);
 return notice=>!!notice.createdAt&&!!day&&eventDay(notice.createdAt,activatedAt)===day;
}
module.exports={notificationDayScope};
