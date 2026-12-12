'use strict';
// History search uses exactly the contact fields from enrichOrder,
// without assembling items, payments, documents and audit for every candidate.
const {storeDisplayName}=require('./store-name');
const {orderValues}=require('./history-search');
function firstById(rows){
 const result=new Map();
 for(const row of rows||[])if(!result.has(row.id))result.set(row.id,row);
 return result;
}
function orderSearchValues(db){
 const visits=firstById(db.visits),customers=firstById(db.customers);
 return (order,extra)=>{
  const visit=visits.get(order.visitId),customerId=order.customerId||visit?.customerId;
  const customer=customerId?customers.get(customerId):undefined;
  const displayCustomer=order.orderType==='STORE'&&Object.hasOwn(order,'customerName')
   ?(order.customerName||order.customerPhone?{name:order.customerName||'',phone:order.customerPhone||''}:null):customer;
  return orderValues({...order,...(order.orderType==='STORE'?{storeName:storeDisplayName(order.storeName,order.branchNo)}:{}),customer:displayCustomer},extra);
 };
}
module.exports={orderSearchValues};
