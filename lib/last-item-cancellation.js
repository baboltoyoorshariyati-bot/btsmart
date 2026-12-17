'use strict';
const {fail}=require('./http');
// A shortcut from the line-cancellation screen must never cancel a changed
// order, or an order that has gained another active line in the meantime.
module.exports = function assertLastItemCancellation(body, order, items) {
 if (!body?.lastItemCancellation) return;
 const active=items.filter(i=>i.itemStatus!=='CANCELLED');
 if (!order || body.expectedOrderId!==order.id || !Object.hasOwn(body,'expectedUpdatedAt') || body.expectedUpdatedAt!==order.updatedAt || active.length!==1 || body.expectedItemId!==active[0].id)
  fail(409,'سفارش یا اقلام آن تغییر کرده است؛ دوباره جزئیات سفارش را باز کنید.');
};
