'use strict';
const {fail}=require('./http');
// Only an uncompleted pre-handover proposal pauses the affected service.
function assertNoPendingBeforeHandover(order,run){
 if(order?.orderType==='STORE'&&(order.storeWeightCorrections||[]).some(r=>Number(r.run)===Number(run)&&r.beforeHandover&&['PENDING_SALES','PENDING_WAREHOUSE'].includes(r.status)))fail(409,'ابتدا درخواست اصلاح وزن همین سرویس تعیین تکلیف شود.');
}
module.exports={assertNoPendingBeforeHandover};
