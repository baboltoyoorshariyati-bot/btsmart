'use strict';
const {atomicRoute:route,fail}=require('../http');
const store=require('../store');
const notes=require('../sales-print-notes');
function orderOf(id){const order=store.get().orders.find(o=>o.id===id);if(!order)fail(404,'سفارش یافت نشد.');return order;}
route('GET','/api/sales/orders/:id/print-notes/:document',{roles:['sales','admin']},ctx=>{
 const db=store.get();return {body:{printNotes:notes.read(orderOf(ctx.params.id),db,ctx.params.document)}};
});
route('PUT','/api/sales/orders/:id/print-notes/:document',{roles:['sales','admin']},ctx=>{
 const db=store.get(),order=orderOf(ctx.params.id);
 if(ctx.params.document==='invoice'&&!order.transportInvoice&&!db.payments.some(p=>p.orderId===order.id&&p.invoiceNumber))fail(409,'تنظیم چاپ پس از صدور فاکتور قابل ثبت است.');
 const {prior,next}=notes.update(order,db,ctx.params.document,ctx.body);
 store.audit(ctx.user,'SALES_PRINT_NOTES_UPDATED','order',order.id,{document:ctx.params.document,before:prior.settings,after:next.settings,revision:next.revision},ctx);
 store.save();return {body:{printNotes:next}};
});
