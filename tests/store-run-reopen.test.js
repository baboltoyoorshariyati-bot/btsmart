'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),{spawn}=require('node:child_process'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),net=require('node:net');
test('بازگشت تکمیل اشتباهی پیش و پس از پایان خودکار، بدون تغییر محموله‌ها',{timeout:90000},async()=>{
 const port=await new Promise(r=>{const s=net.createServer().listen(0,'127.0.0.1',()=>{const p=s.address().port;s.close(()=>r(p));});}),dir=fs.mkdtempSync(path.join(os.tmpdir(),'bt-reopen-')),base=`http://127.0.0.1:${port}`,pass='Changed!2345';
 const proc=spawn(process.execPath,['server.js'],{cwd:path.join(__dirname,'..'),env:{...process.env,PORT:String(port),HOST:'127.0.0.1',DATA_DIR:dir,ADMIN_INITIAL_PASSWORD:'Initial!2345'},stdio:['ignore','pipe','pipe']});
 try{await new Promise((resolve,reject)=>{const t=setTimeout(()=>reject(Error('startup')),15000);proc.stdout.on('data',d=>{if(String(d).includes('"listening"')){clearTimeout(t);resolve();}});proc.once('exit',c=>reject(Error('exit '+c)));});
 const call=async(method,url,body,cookie)=>{const r=await fetch(base+url,{method,headers:{...(cookie?{Cookie:cookie}:{}),...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined});return{status:r.status,data:await r.json(),cookie:(r.headers.get('set-cookie')||'').split(';')[0]};};
 const ok=async(method,url,body,cookie)=>{const r=await call(method,url,body,cookie);assert(r.status>=200&&r.status<300,url+' '+r.status+' '+JSON.stringify(r.data));return r.data;};
 const admin=(await call('POST','/api/login',{username:'admin',password:'Initial!2345'})).cookie;await ok('POST','/api/account/password',{currentPassword:'Initial!2345',newPassword:pass},admin);
 for(const [username,roleCode,extra] of [['rsales','sales',{}],['rwh','warehouse',{}],['rstore','store',{storeName:'شعبه ۱ حمزه کلا'}]])await ok('POST','/api/admin/users',{username,roleCode,fullName:username,position:'تست',password:pass,mustChangePassword:false,...extra},admin);
 const login=async username=>(await call('POST','/api/login',{username,password:pass})).cookie,sales=await login('rsales'),wh=await login('rwh'),shop=await login('rstore');
 const plannedDriver=(await ok('POST','/api/transport/drivers',{fullName:'راننده برنامه',phone:'09121119988'},admin)).driver,plannedVehicle=(await ok('POST','/api/transport/vehicles',{vehicleType:'وانت',plate:'34ب56789'},admin)).vehicle;
 await ok('PUT',`/api/transport/drivers/${plannedDriver.id}/resources`,{vehicleId:plannedVehicle.id,paymentDeviceId:''},admin);
 const items=[{productId:'p01',requestedQty:10,requestedUnit:'کیلوگرم'},{productId:'p02',requestedQty:10,requestedUnit:'کیلوگرم'}];
 async function order(extra={}){const o=(await ok('POST','/api/store/orders',{items,...extra},shop)).order;await ok('POST',`/api/store/orders/${o.id}/quick-send`,{},sales);await ok('POST',`/api/orders/${o.id}/warehouse/accept`,{},wh);await ok('POST',`/api/orders/${o.id}/warehouse/start-preparing`,{},wh);if(o.storeOrderKind!=='PARTIAL')for(const run of [1,2])await ok('POST',`/api/transport/plans/${o.id}/assign`,{run,driverId:plannedDriver.id,vehicleId:plannedVehicle.id},admin);return o;}
 // Mistaken R2 transfer and unavailable decision are reversible before any
 // document; weighing evidence is preserved, never silently discarded.
 const reversible=await order(),[ra,rb]=reversible.items.map(i=>i.id),ru=`/api/orders/${reversible.id}/store-run/`;
 await ok('POST',ru+'weights',{run:1,items:[{itemId:ra,deliveredKg:2}]},wh);
 await ok('POST',ru+'move',{itemId:ra},wh);
 await ok('POST',ru+'weights',{run:2,items:[{itemId:ra,deliveredKg:3}]},wh);
 let rev=(await ok('POST',ru+'out-of-stock',{itemId:ra,note:'اشتباه'},wh)).order;
 assert.equal(rev.storeRun.items.find(i=>i.itemId===ra).canRestoreShortage,true);
 assert.equal((await call('POST',ru+'restore-shortage',{itemId:ra},sales)).status,403);
 assert.equal((await call('POST',ru+'restore-shortage',{itemId:ra,expectedAt:'stale'},wh)).status,409);
 rev=(await ok('POST',ru+'restore-shortage',{itemId:ra,expectedAt:rev.items.find(i=>i.id===ra).shortageClosed.at},wh)).order;
 assert.equal(rev.storeRun.items.find(i=>i.itemId===ra).canReturnToFirst,true);
 assert.equal(rev.items.find(i=>i.id===ra).shortageClosed,null);
 assert.equal(rev.storeRun.items.find(i=>i.itemId===ra).totalKg,5);
 assert.equal((await call('POST',ru+'return-first',{itemId:ra},shop)).status,403);
 assert.equal((await call('POST',ru+'return-first',{itemId:ra,expectedAt:'stale',expectedWeightCount:1},wh)).status,409);
 assert.equal((await call('POST',ru+'return-first',{itemId:ra,expectedAt:rev.items.find(i=>i.id===ra).movedToR2.at,expectedWeightCount:0},wh)).status,409);
 rev=(await ok('POST',ru+'return-first',{itemId:ra,expectedAt:rev.items.find(i=>i.id===ra).movedToR2.at,expectedWeightCount:1},wh)).order;
 let reItem=rev.items.find(i=>i.id===ra);assert.equal(reItem.movedToR2,null);assert.equal(reItem.deliveredKg,5);
 assert.deepEqual(reItem.runR1.map(x=>x.kg),[2,3]);assert.equal(reItem.runR1[1].returnedFromRun,2);assert.equal(reItem.runR2.length,0);
 assert.equal((await call('POST',ru+'return-first',{itemId:ra},wh)).status,409);
 await ok('POST',ru+'weights',{run:1,items:[{itemId:ra,deliveredKg:1}]},wh);
 rev=(await ok('POST',ru+'move',{itemId:rb},wh)).order;
 let mb=rev.items.find(i=>i.id===rb).movedToR2.at;
 rev=(await ok('POST',ru+'return-first',{itemId:rb,expectedAt:mb,expectedWeightCount:0},wh)).order;
 assert.equal(rev.items.find(i=>i.id===rb).movedToR2,null);assert.equal(rev.items.find(i=>i.id===rb).deliveredKg||0,0);
 rev=(await ok('POST',ru+'move',{itemId:rb},wh)).order;mb=rev.items.find(i=>i.id===rb).movedToR2.at;
 const issued=(await ok('POST',ru+'send-run',{run:1},wh)).order;
 const issuedSnapshot=JSON.stringify(issued.storeRunOps.r1Shipment);assert(issued.storeWarehouseDocumentNos['1']);
 assert.equal(issued.storeRun.items.find(i=>i.itemId===rb).canReturnToFirst,false);
 assert.equal((await call('POST',ru+'return-first',{itemId:rb,expectedAt:mb,expectedWeightCount:0},wh)).status,409);
 rev=(await ok('POST',ru+'out-of-stock',{itemId:rb},wh)).order;
 assert.equal(rev.storeRun.items.find(i=>i.itemId===rb).canRestoreShortage,false);
 assert.equal((await call('POST',ru+'restore-shortage',{itemId:rb,expectedAt:rev.items.find(i=>i.id===rb).shortageClosed.at},wh)).status,409);
 rev=(await ok('GET',`/api/orders/${reversible.id}`,null,sales)).order;assert.equal(JSON.stringify(rev.storeRunOps.r1Shipment),issuedSnapshot);
 const historyEvents=(await ok('GET',`/api/sales/history/${reversible.id}`,null,sales)).events;
 assert(historyEvents.some(e=>e.action==='STORE_RUN_RETURN_R1'));assert(historyEvents.some(e=>e.action==='STORE_RUN_RESTORE_SHORTAGE'));
 const o=await order(),[a,b]=o.items.map(x=>x.id),url=`/api/orders/${o.id}/store-run/`;
 const post=(action,body)=>ok('POST',url+action,body,wh),weight=(id,run,kg)=>post('weights',{run,items:[{itemId:id,deliveredKg:kg}]});
 // Two prior weighings must be removed from the active total, yet retained as voided history.
 await weight(a,1,2);await weight(a,1,1);await post('complete',{itemId:a});assert.equal((await call('POST',url+'reopen-item',{itemId:a},sales)).status,403);
 let res=await post('reopen-item',{itemId:a});assert.equal(res.run,1);let item=res.order.items.find(i=>i.id===a);assert.equal(item.runR1.length,0);assert.equal(item.runR2.length,0);assert.equal(item.deliveredKg,0);assert.deepEqual(item.voidedRunWeighings[0].runR1.map(x=>x.kg),[2,1]);assert.equal(res.order.storeRun.items.find(i=>i.itemId===a).totalKg,0);assert.equal((await call('POST',url+'complete',{itemId:a},wh)).status,409);let persisted=(await ok('GET',`/api/orders/${o.id}`,null,sales)).order;assert.equal(persisted.items.find(i=>i.id===a).deliveredKg,0);assert.equal(persisted.items.find(i=>i.id===a).voidedRunWeighings[0].runR1.length,2);
 await weight(a,1,4);res=await post('complete',{itemId:a});assert.equal(res.order.storeRun.items.find(i=>i.itemId===a).totalKg,4);await post('send-run',{run:1});
 let before=(await ok('GET',`/api/orders/${o.id}`,null,sales)).order,shipment1=JSON.stringify(before.storeRunOps.r1Shipment);assert.equal((await call('POST',url+'reopen-item',{itemId:a},wh)).status,409);let after=(await ok('GET',`/api/orders/${o.id}`,null,sales)).order;assert.equal(JSON.stringify(after.storeRunOps.r1Shipment),shipment1);assert.equal(after.storeRun.items.find(i=>i.itemId===a).totalKg,4);
 // A separate product with weight in both unsent runs restarts at zero in run 1.
 await weight(b,1,2);await post('move',{itemId:b});await weight(b,2,3);await post('complete',{itemId:b});res=await post('reopen-item',{itemId:b});item=res.order.items.find(i=>i.id===b);assert.equal(res.run,1);assert.equal(item.deliveredKg,0);assert.equal(item.runR1.length,0);assert.equal(item.runR2.length,0);assert.equal(item.movedToR2,null);assert.equal(item.voidedRunWeighings[0].runR1[0].kg,2);assert.equal(item.voidedRunWeighings[0].runR2[0].kg,3);assert.equal(JSON.stringify(res.order.storeRunOps.r1Shipment),shipment1);
 await weight(b,1,5);await post('complete',{itemId:b});await post('send-run',{run:1});before=(await ok('GET',`/api/orders/${o.id}`,null,sales)).order;assert(before.storeRunOps.finalizedAt);assert.equal(before.storeRunOps.r1Shipment.weights[b],5);assert.equal((await call('POST',url+'reopen-item',{itemId:b},wh)).status,409);
 const day=x=>new Date(Date.now()+x*86400000).toISOString().slice(0,10);const history=(await ok('GET',`/api/warehouse/history?from=${day(-1)}&to=${day(1)}`,null,wh)).rows.find(x=>x.id===o.id);assert.equal(history.items.find(i=>i.itemId===b).reopenRun,null);assert.equal(history.items.find(i=>i.itemId===b).reopenBlocked,true);
 // Issued and handed-over documents never change, and a restart is refused.
 const actual=await order({items:[items[0]]}),ai=actual.items[0].id,au=`/api/orders/${actual.id}/store-run/`;
 await ok('POST',au+'weights',{run:1,items:[{itemId:ai,deliveredKg:2}]},wh);await ok('POST',au+'complete',{itemId:ai},wh);await ok('POST',au+'send-run',{run:1},wh);
 const driver=(await ok('POST','/api/transport/drivers',{fullName:'راننده تست بازگشت',phone:'09121113344'},admin)).driver,vehicle=(await ok('POST','/api/transport/vehicles',{vehicleType:'وانت',plate:'23ب45678'},admin)).vehicle;
 await ok('PUT',`/api/transport/drivers/${driver.id}/resources`,{vehicleId:vehicle.id,paymentDeviceId:''},admin);
 await ok('POST',`/api/transport/plans/${actual.id}/assign`,{run:1,driverId:driver.id,vehicleId:vehicle.id},admin);
 const doc=(await ok('GET',`/api/warehouse/store-documents/${actual.id}/1`,null,wh)).document;await ok('POST',`/api/warehouse/transport-handovers/${actual.id}`,{run:1,physicalHandoverConfirmed:true,handoverToken:doc.handoverToken},wh);
 assert.equal((await call('POST',au+'reopen-item',{itemId:ai},wh)).status,409);const docAfter=(await ok('GET',`/api/warehouse/store-documents/${actual.id}/1`,null,wh)).document;assert.deepEqual(docAfter.lines,doc.lines);assert.equal(docAfter.warehouseDocumentNo,doc.warehouseDocumentNo);
 // Partial orders restart their single service from zero too.
 const partial=await order({storeOrderKind:'PARTIAL',storePurpose:'STOCK'}),p=partial.items[0].id,p2=partial.items[1].id,pu=`/api/orders/${partial.id}/store-run/`;
 const partialBefore=(await ok('GET',`/api/orders/${partial.id}`,null,sales)).order;
 let marked=(await ok('POST',pu+'out-of-stock',{itemId:p2,note:'اشتباه'},wh)).order;assert.equal(marked.status,'WAREHOUSE_PREPARING');assert.equal(marked.storeRun.items.find(i=>i.itemId===p2).canRestoreShortage,true);
 const shortageAt=marked.items.find(i=>i.id===p2).shortageClosed.at;
 assert.equal((await call('POST',pu+'restore-shortage',{itemId:p2,expectedAt:shortageAt},sales)).status,403);assert.equal((await call('POST',pu+'restore-shortage',{itemId:p2,expectedAt:'stale'},wh)).status,409);
 let restored=(await ok('POST',pu+'restore-shortage',{itemId:p2,expectedAt:shortageAt},wh)).order;assert.equal(restored.items.find(i=>i.id===p2).shortageClosed,null);assert.deepEqual(restored.items.find(i=>i.id===p),partialBefore.items.find(i=>i.id===p));
 assert.equal((await call('POST',pu+'restore-shortage',{itemId:p2,expectedAt:shortageAt},wh)).status,409);
 await ok('POST',pu+'weights',{run:1,items:[{itemId:p,deliveredKg:1}]},wh);await ok('POST',pu+'complete',{itemId:p},wh);res=await ok('POST',pu+'reopen-item',{itemId:p},wh);assert.equal(res.run,1);assert.equal(res.order.items.find(i=>i.id===p).deliveredKg,0);await ok('POST',pu+'weights',{run:1,items:[{itemId:p,deliveredKg:2}]},wh);await ok('POST',pu+'complete',{itemId:p},wh);marked=(await ok('POST',pu+'out-of-stock',{itemId:p2},wh)).order;const partialShortageAt=marked.items.find(i=>i.id===p2).shortageClosed.at;assert.equal(marked.storeRun.items.find(i=>i.itemId===p2).canRestoreShortage,true);await ok('POST',pu+'send-run',{run:1},wh);assert.equal((await call('POST',pu+'restore-shortage',{itemId:p2,expectedAt:partialShortageAt},wh)).status,409);assert.equal((await call('POST',pu+'reopen-item',{itemId:p},wh)).status,409);
 // A closed partial order is not silently reopened from history.
 const emptyPartial=await order({storeOrderKind:'PARTIAL',storePurpose:'STOCK'}),epu=`/api/orders/${emptyPartial.id}/store-run/`;
 for(const i of emptyPartial.items)await ok('POST',epu+'out-of-stock',{itemId:i.id},wh);
 const endedPartial=(await ok('GET',`/api/orders/${emptyPartial.id}`,null,sales)).order,closedAt=endedPartial.items[0].shortageClosed.at;assert.equal(endedPartial.status,'OUT_OF_STOCK');assert.equal((await call('POST',epu+'restore-shortage',{itemId:emptyPartial.items[0].id,expectedAt:closedAt},wh)).status,409);assert.equal((await ok('GET',`/api/orders/${emptyPartial.id}`,null,sales)).order.status,'OUT_OF_STOCK');
 // A daily order with all products unavailable must not need the removed button.
 const empty=await order();for(const i of empty.items)await ok('POST',`/api/orders/${empty.id}/store-run/out-of-stock`,{itemId:i.id},wh);const ended=(await ok('GET',`/api/orders/${empty.id}`,null,sales)).order;assert.equal(ended.status,'OUT_OF_STOCK');assert(ended.warehouseCompletedAt);assert(!ended.storeRunOps.r1Shipment);assert(!ended.storeRunOps.r2Shipment);assert.equal((await call('POST',`/api/orders/${empty.id}/store-run/restore-shortage`,{itemId:empty.items[0].id},wh)).status,409);
 }finally{if(proc.exitCode===null&&proc.signalCode===null){const done=new Promise(r=>proc.once('exit',r));proc.kill('SIGTERM');await done;}fs.rmSync(dir,{recursive:true,force:true});}
});
