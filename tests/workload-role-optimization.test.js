'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path'),{createRequire}=require('node:module');
const core=fs.readFileSync('lib/routes/core.js','utf8'),localRequire=createRequire(path.join(process.cwd(),'lib/routes/core.js'));
test('role-specific queue counts equal admin counters; unrelated projections are not computed',()=>{
 const db={orders:[
  {id:'r1',orderType:'REMOTE',status:'SETTLEMENT_PENDING',deliveryMode:'DELIVERY',transportWorkflow:1,transportInvoice:{status:'PREPARED'},transportHandovers:{'0':{}},dispatch:{status:'DRIVER_EXIT_REPORTED',driverId:'d'}},
  {id:'r2',orderType:'REMOTE',status:'SCHEDULED_REMOTE',deliveryMode:'PICKUP',visitId:'v1',scheduledDate:'2099-01-01'},
  {id:'s1',orderType:'STORE',branchNo:2,status:'STORE_PENDING_SALES'},
  {id:'s2',orderType:'STORE',branchNo:3,status:'WAREHOUSE_PREPARING',transportWorkflow:1,deliveryMode:'DELIVERY',transportStoreReviews:{'1':{}},transportHandovers:{'1':{}}},
  {id:'s3',orderType:'STORE',branchNo:2,status:'WAREHOUSE_PENDING'},
  {id:'o1',orderType:'ONSITE',status:'RETURNED_TO_SALES'},
  {id:'o2',orderType:'ONSITE',status:'SETTLED'},
 ],orderItems:[{id:'i',orderId:'s2',movedToR2:true}],visits:[{id:'v1',orderId:'r2',status:'PICKUP_PRESENT'},{id:'v2',status:'WAITING_SALES'}],storeTransfers:[{status:'PENDING_SALES'},{status:'PENDING_WAREHOUSE'}],notifications:[{targetRole:'sales'},{targetRole:'warehouse'}]};
 const calls=[];const c={store:{get:()=>db},roleOf:u=>u.roleCode,activateDueRemoteOrders(){},notificationDayScope:()=>()=>true,notificationLookups:()=>()=>null,visibleNotifFor:(n,u)=>u.roleCode==='admin'||n.targetRole===u.roleCode,notifReadFor:n=>!!n.isRead,today:()=>'2026-01-01',require:p=>{calls.push(p);if(p==='../pickup-feature')return {enabled:()=>true};return localRequire(p);},route:(m,u,o,fn)=>c.handler=fn};vm.createContext(c);vm.runInContext(core.slice(core.indexOf("route('GET', '/api/workload'"),core.indexOf("route('GET', '/api/dashboard'")),c);
 const get=(role,extra={})=>{calls.length=0;return JSON.parse(JSON.stringify(c.handler({user:{id:'u',roleCode:role,...extra}}).body.counts));};
 const admin=get('admin');
 for(const [role,keys] of Object.entries({gate:['gateEntry','gateExit','gateDispatchPending','visitsTotal'],sales:['salesIntake','salesOrders','salesSettlement','salesRemote','store','storeScheduled','salesFlow','salesFuture','salesDeliveryActive','salesDeliveryPending','salesTransferIncoming'],warehouse:['warehouse','warehouseIncoming','warehousePreparing','warehouseIncomingRegular','warehousePreparingRegular','warehouseStores','warehouseTransferIncoming','visitsTotal'],dispatch:['dispatchPending','transportPending','transportPlanned']})){
  const result=get(role);for(const key of keys)assert.equal(result[key],admin[key],role+' '+key);
 }
 assert.equal(get('store',{branchNo:2}).store,1);assert(!calls.includes('../transport-planning'));assert(!calls.includes('../transport-sales-views'));assert(!calls.includes('../workload-queues'));
 assert.equal(get('driver',{driverId:'d'}).driverOpen,1);assert(!calls.includes('../transport-planning'));assert(!calls.includes('../transport-sales-views'));
 assert.deepEqual(get('production'),{notifications:0});assert(!calls.includes('../dispatch'));assert(!calls.includes('../transport-planning'));
});
