'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),net=require('node:net');

test('changed business deadline governs gate list and recipient entry across 17:00; handover requires that entry',{timeout:60000},async()=>{
 const port=await new Promise(r=>{const s=net.createServer().listen(0,'127.0.0.1',()=>{const p=s.address().port;s.close(()=>r(p));});});
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'bt-pickup-day-')),clockFile=path.join(dir,'time.txt'),clock=path.join(dir,'clock.js'),base=`http://127.0.0.1:${port}`;
 const setClock=t=>fs.writeFileSync(clockFile,t);
 setClock('2026-12-05T13:29:59.000Z'); // ۱۴ آذر ۱۶:۵۹:۵۹ تهران
 fs.writeFileSync(clock,`const fs=require('node:fs'),Native=Date,file=${JSON.stringify(clockFile)};global.Date=class extends Native{constructor(...a){super(...(a.length?a:[fs.readFileSync(file,'utf8')]))}static now(){return Native.parse(fs.readFileSync(file,'utf8'))}};`);
 const proc=spawn(process.execPath,['--require',clock,'server.js'],{cwd:path.join(__dirname,'..'),env:{...process.env,TZ:'Asia/Tehran',HOST:'127.0.0.1',PORT:String(port),DATA_DIR:dir,ADMIN_INITIAL_PASSWORD:'Initial!2345'},stdio:['ignore','pipe','pipe']});
 try{
  await new Promise((resolve,reject)=>{const t=setTimeout(()=>reject(Error('startup timeout')),15000);proc.stdout.on('data',d=>{if(String(d).includes('"listening"')){clearTimeout(t);resolve();}});proc.once('exit',c=>{clearTimeout(t);reject(Error('exit '+c));});});
  const call=async(method,url,body,cookie)=>{const r=await fetch(base+url,{method,headers:{...(cookie?{cookie}:{}),...(body!==undefined?{'content-type':'application/json'}:{})},...(body!==undefined?{body:JSON.stringify(body)}:{})});return {status:r.status,data:await r.json(),cookie:(r.headers.get('set-cookie')||'').split(';')[0]};};
  const ok=async(method,url,body,cookie)=>{const r=await call(method,url,body,cookie);assert(r.status>=200&&r.status<300,`${url} ${r.status} ${JSON.stringify(r.data)}`);return r.data;};
  const admin=(await call('POST','/api/login',{username:'admin',password:'Initial!2345'})).cookie;await ok('POST','/api/account/password',{currentPassword:'Initial!2345',newPassword:'Changed!2345'},admin);
  for(const [username,roleCode] of [['gate','gate'],['sales','sales'],['warehouse','warehouse']])await ok('POST','/api/admin/users',{username,roleCode,fullName:username,position:'آزمون',password:'Changed!2345',mustChangePassword:false},admin);
  const login=async name=>{const r=await call('POST','/api/login',{username:name,password:'Changed!2345'});assert.equal(r.status,200,JSON.stringify(r.data));return r.cookie;};
  let gate=await login('gate'),sales=await login('sales'),wh=await login('warehouse');
  const body={name:'مشتری آزمون',phone:'09121112233',deliveryMode:'PICKUP',immediate:true,items:[{productId:'p01',requestedQty:2,requestedUnit:'کیلوگرم'}]};
  const legacy=(order,deliveryDate)=>{const {DatabaseSync}=require('node:sqlite'),db=new DatabaseSync(path.join(dir,'baboltoyoor.db'));const raw=JSON.parse(db.prepare('SELECT payload FROM orders WHERE id=?').get(order.id).payload);delete raw.deliveryDatePolicy;raw.deliveryDate=deliveryDate;db.prepare('UPDATE orders SET payload=? WHERE id=?').run(JSON.stringify(raw),order.id);db.close();return order;};
  const order=legacy((await ok('POST','/api/orders/remote',body,sales)).order,'2026-12-05');
  const second=legacy((await ok('POST','/api/orders/remote',{...body,name:'مشتری دوم',phone:'09121112234'},sales)).order,'2026-12-05');
  const race=legacy((await ok('POST','/api/orders/remote',{...body,name:'مشتری سوم',phone:'09121112235'},sales)).order,'2026-12-05');
  const [editRace,entryRace]=await Promise.all([call('PUT',`/api/orders/${race.id}/shipping-day`,{expectedDueDay:'2026-12-05',businessDay:'2026-12-06',reason:'بررسی همزمان'},sales),call('POST',`/api/pickup/${race.id}/entry`,{name:'تحویل گیرنده',phone:'09121112244',noVehicle:true},gate)]);
  assert.equal(Number(editRace.status===200)+Number(entryRace.status===201),1,JSON.stringify({editRace,entryRace}));assert.equal(editRace.status===200?entryRace.status:editRace.status,409);
  assert.equal(order.shipmentBusinessDay,'2026-12-05');
  for(const o of [order,second])await ok('PUT',`/api/orders/${o.id}/shipping-day`,{expectedDueDay:'2026-12-05',businessDay:'2026-12-06',reason:'تغییر برنامه تحویل'},sales);
  await ok('POST',`/api/orders/${order.id}/warehouse/accept`,{},wh);
  const person={name:'تحویل گیرنده',phone:'09121112244',noVehicle:true};
  const hand={physicalHandoverConfirmed:true,items:[{itemId:order.items[0].id,deliveredKg:2}]};
  const list=async()=>(await ok('GET','/api/pickup/orders?view=entry',undefined,gate)).orders;
  assert(!(await list()).some(o=>o.id===order.id));
  const searched=(await ok('GET',`/api/pickup/orders?q=${order.orderNo}`,undefined,gate)).orders.find(o=>o.id===order.id);assert.equal(searched.entryAllowedNow,false);
  const review=await ok('GET',`/api/pickup/orders?view=review&q=${order.orderNo}`,undefined,gate);assert.equal(review.total,1);assert.equal(review.orders[0].id,order.id);assert.equal(review.orders[0].entryAllowedNow,false);assert(!JSON.stringify(review).includes('deposit'));assert.equal((await call('GET','/api/pickup/orders?view=review',undefined,wh)).status,403);
  assert.equal((await call('POST',`/api/pickup/${order.id}/entry`,person,gate)).status,409);
  assert.equal((await call('POST',`/api/pickup/${order.id}/handover`,hand,wh)).status,409);
  assert.equal((await call('POST',`/api/orders/${order.id}/warehouse`,hand,wh)).status,409);
  assert.equal((await ok('GET',`/api/orders/${order.id}`,undefined,sales)).order.items[0].deliveredKg,null);
  setClock('2026-12-05T13:30:00.000Z'); // ۱۷:۰۰ روز ۱۴ = آغاز روز کاری ۱۵
  const evening=legacy((await ok('POST','/api/orders/remote',{...body,name:'فوری پس از هفده',phone:'09121112236'},sales)).order,'2026-12-05');
  const future=legacy((await ok('POST','/api/orders/remote',{...body,name:'فوری با تاریخ آینده',phone:'09121112237'},sales)).order,'2026-12-06');
  assert((await list()).some(o=>o.id===evening.id));assert(!(await list()).some(o=>o.id===future.id),'separately chosen future calendar date is not silently overridden');
  const eligible=(await list()).find(o=>o.id===order.id);assert(eligible);assert.equal(eligible.scheduledBusinessDay,'2026-12-06');assert.equal(eligible.deliveryDate,'2026-12-05');assert.equal(eligible.entryAllowedNow,true);
  const visit=(await ok('POST',`/api/pickup/${order.id}/entry`,person,gate)).visit;assert.equal(visit.recipient.name,person.name);
  assert(!(await list()).some(o=>o.id===order.id));
  assert.equal((await call('PUT',`/api/orders/${order.id}/shipping-day`,{expectedDueDay:'2026-12-06',businessDay:'2026-12-07',reason:'تغییر بعد از ورود'},sales)).status,409);
  assert.equal((await call('POST',`/api/orders/${order.id}/warehouse`,hand,wh)).status,409);
  const delivered=await ok('POST',`/api/pickup/${order.id}/handover`,hand,wh);assert.equal(delivered.handover.document.recipient.name,person.name);assert.equal(delivered.handover.document.scheduledBusinessDay,'2026-12-06');
  const history=await ok('GET',`/api/admin/orders/${order.id}/history`,undefined,admin);assert(history.events.some(e=>e.action==='ORDER_SHIPPING_DAY_CHANGED'));assert(history.events.some(e=>e.action==='PICKUP_ENTRY'));assert(history.events.some(e=>e.action==='PICKUP_PHYSICAL_HANDOVER'));
  await ok('POST','/api/logout',{},gate);await ok('POST','/api/logout',{},wh);setClock('2026-12-06T13:29:59.000Z');gate=await login('gate');wh=await login('warehouse');
  assert((await list()).some(o=>o.id===second.id),'last second of the due business day remains eligible');
  assert((await list()).some(o=>o.id===evening.id),'immediate order created after 17 remains eligible the next calendar day');
  await ok('POST',`/api/orders/${evening.id}/warehouse/accept`,{},wh);await ok('POST',`/api/pickup/${evening.id}/entry`,person,gate);const eveningHandover=await ok('POST',`/api/pickup/${evening.id}/handover`,{physicalHandoverConfirmed:true,items:[{itemId:evening.items[0].id,deliveredKg:2}]},wh);assert.equal(eveningHandover.handover.document.recipient.name,person.name);
  setClock('2026-12-06T13:30:00.000Z');
  assert(!(await list()).some(o=>o.id===second.id));assert.equal((await call('POST',`/api/pickup/${second.id}/entry`,person,gate)).status,409);
 }finally{if(proc.exitCode===null&&proc.signalCode===null){const done=new Promise(r=>proc.once('exit',r));proc.kill('SIGTERM');await done;}fs.rmSync(dir,{recursive:true,force:true});}
});
