'use strict';
// Only seals from a completed warehouse document or an actual store service;
// never expose a draft as if it were physically shipped.
module.exports=function warehouseSealView(order,run=0){
 let numbers;
 if(order?.orderType==='STORE'){
  const key=String(Number(run)||0);
  if(!['1','2'].includes(key))return [];
  numbers=order.transportHandovers?.[key]?.document?.sealNumbers ?? order.storeRunOps?.[key==='1'?'r1Shipment':'r2Shipment']?.sealNumbers;
 }else{
  if(!order?.warehouseCompletedAt&&!order?.pickupHandover?.document&&!order?.transportHandovers?.['0']?.document)return [];
  numbers=order.pickupHandover?.document?.sealNumbers ?? order.transportHandovers?.['0']?.document?.sealNumbers ?? order.warehouseSealNumbers;
 }
 return Array.isArray(numbers)?numbers.filter(x=>typeof x==='string'&&x.trim()).slice():[];
};
