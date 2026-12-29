'use strict';
// جریان سفارش: فروشگاه ← تأیید فروش ← سفارش‌های آینده ← انبار ← تسویه ← خروج
const { atomicRoute: route, fail, normalizeRole } = require('../http');
const store = require('../store');
const validate = require('../validate');
const { withPickupOrderLock } = require('../pickup-legacy-guard');
const { CUSTOMER_CONTACT_ONLY, customerIdentity } = require('../customer-identity');
const storeOrderKind = require('../store-order-kind');
const { getProduct, enrichOrder, orderReadIndex, createNotification, notifyStore, notifyTransportReady, activateDueRemoteOrders, today, businessToday, businessDayOf, nowLocalMinute } = require('../domain');
const isGateExitAvailable = require('../gate-exit-availability');

function newDeliveryFields(body,type,deposit){try{return require('../transport-planning').deliveryFields(body,type,deposit);}catch(e){fail(e.status||400,e.message);}}

const ACTIVE = (i) => i.itemStatus !== 'CANCELLED';

// Distinct revision timestamps prevent same-millisecond consecutive edits from
// accepting a stale editor. Legacy clients may omit expectedUpdatedAt.
function nextStoreEditTime(order) {
  const previous = Date.parse(order.updatedAt);
  return new Date(Math.max(Date.now(), Number.isFinite(previous) ? previous + 1 : 0)).toISOString();
}
function assertStoreEditRevision(order, body) {
  if (body.expectedUpdatedAt !== undefined && body.expectedUpdatedAt !== order.updatedAt) fail(409, 'سفارش تغییر کرده است؛ دوباره آن را باز کنید.');
}

// Both draft saves and finalization re-read the order while holding the same SQLite lock.
function withWarehouseWrite(ctx,work){
 const initial=store.get().orders.find(o=>o.id===ctx.params.id);
 if(initial?.orderType==='REMOTE'&&initial.deliveryMode==='PICKUP')return withPickupOrderLock(ctx,work);
 return require('../transport-transaction')(work);
}


function findOrder(id) {
  const order = store.get().orders.find((o) => o.id === id);
  if (!order) fail(404, 'سفارش یافت نشد.');
  return order;
}

// اعتبارسنجی یک قلم سفارش و برگرداندن مقدار نرمال‌شده
function normalizeLine(x, { requireProduct = true } = {}) {
  const product = getProduct(String(x?.productId || ''));
  if (!product || !product.isActive) {
    if (requireProduct || x?.productId) fail(400, 'یکی از محصولات انتخاب‌شده معتبر نیست.');
  }
  return {
    product,
    productId: product?.id,
    requestedQty: validate.number(x?.requestedQty, { field: 'مقدار درخواستی', min: 0.001, max: validate.MAX_QTY }),
    requestedUnit: validate.unit(x?.requestedUnit),
    description: validate.text(x?.description, { field: 'توضیحات قلم', max: 300 }),
  };
}

function newItem(orderId, line) {
  return {
    id: store.uid(), orderId, productId: line.productId, requestedQty: line.requestedQty, requestedUnit: line.requestedUnit,
    description: line.description, deliveredKg: null, unitPrice: null, finalAmount: null, itemStatus: 'PENDING', returnReason: '',
  };
}

function newOrder(fields, registeredAt) {
  // v37.6.0 — سفارش‌های فروشگاه شمارهٔ شش‌رقمی سری شعبه (${40+branchNo} + ۴ رقم) می‌گیرند؛ بقیه همان سری سراسری
  const orderNo = fields.orderType === 'STORE' ? store.nextStoreOrderNumber(fields.branchNo ?? 1) : store.nextOrderNumber();
  const now=registeredAt||store.nowIso(),selectedDate=fields.scheduledAt||null;
  return {
    id: store.uid(), orderNo, createdAt: now, updatedAt: now, debtTrackingEnabled: fields.orderType !== 'STORE', ...fields,
    businessDueDay:fields.orderType==='STORE'&&!selectedDate?null:require('../business-day').newOrderDueDay(now,selectedDate),
  };
}

// v37.3.2 — تاریخ شمسی در متن اعلان‌ها (مقدار ذخیره‌شده همچنان ISO است)
function faDateLabel(iso) {
  try {
    const p = {};
    new Intl.DateTimeFormat('fa-IR-u-ca-persian-nu-arabext', { day: '2-digit', month: '2-digit', year: 'numeric' })
      .formatToParts(new Date(`${iso}T00:00:00`)).forEach((x) => { if (x.type !== 'literal') p[x.type] = x.value; });
    return p.year ? `${p.year}/${p.month}/${p.day}` : iso;
  } catch { return iso; }
}

// ---------- فروشگاه ----------
route('GET','/api/store/scope',{roles:['admin']},()=>{
 const db=store.get(),map=new Map();
 const add=(branchNo,name)=>{if(branchNo!=null&&!map.has(String(branchNo)))map.set(String(branchNo),{branchNo,storeName:require('../store-name').storeDisplayName(name,branchNo)});};
 for(const b of db.storeBranches||[])add(b.branchNo,b.name);
 for(const u of db.users.filter(u=>u.roleCode==='store'))add(u.branchNo,u.storeName);
 for(const o of db.orders.filter(o=>o.orderType==='STORE'))add(o.branchNo,o.storeName);
 return {body:{branches:[...map.values()].sort((a,b)=>Number(a.branchNo)-Number(b.branchNo)),stores:db.users.filter(u=>u.roleCode==='store').map(u=>({id:u.id,username:u.username,branchNo:u.branchNo,storeName:require('../store-name').storeDisplayName(u.storeName,u.branchNo),isActive:u.isActive}))}};
});

// A shipment is paged independently, including both services of one order.
route('GET','/api/store/deliveries',{roles:['store']},ctx=>{
 const kind=String(ctx.query.get('kind')||'inProgress');if(!['inProgress','delivered'].includes(kind))fail(400,'نوع فهرست تحویل معتبر نیست.');
 const from=String(ctx.query.get('from')||''),to=String(ctx.query.get('to')||'');
 const validDate=v=>!v||(/^\d{4}-\d{2}-\d{2}$/.test(v)&&!Number.isNaN(Date.parse(v+'T00:00:00Z'))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v);
 if(!validDate(from)||!validDate(to)||(from&&to&&from>to))fail(400,'بازه تاریخ معتبر نیست.');
 const {limit,offset}=require('../order-search').pagination(ctx.query,ctx.query.get('refreshBatch')==='1'?50:10,10),db=store.get();
 const page=require('../store-delivery-page').storeDeliveryPage(db,ctx.user,{kind,branchNo:String(ctx.query.get('branchNo')||''),q:String(ctx.query.get('q')||'').trim().slice(0,80),from,to,all:ctx.query.get('all')==='1',today:businessToday(),offset,limit});
 if(ctx.query.get('revision')&&ctx.query.get('revision')!==page.revision)fail(409,'فهرست تغییر کرده است؛ دوباره آن را دریافت کنید.');
 const index=orderReadIndex(page.records.map(r=>r.order));
 const orders=page.records.map(r=>{const o=enrichOrder(r.order,undefined,index),{signatureData,...dispatch}=r.dispatch;return {...o,dispatch:{...dispatch,hasSignature:!!signatureData},deliveryKey:r.key,payment:(o.payments||[]).find(p=>r.dispatch.run&&(p.deliveryRun||null)===(r.dispatch.run||null))||o.payment};});
 return {body:{orders,total:page.total,counts:page.counts,revision:page.revision,offset,limit}};
});

route('GET', '/api/store/orders', { roles: ['store'] }, (ctx) => {
  activateDueRemoteOrders();
  const requestedKind=ctx.query.get('kind'),requestedStatus=ctx.query.get('status');
  if(requestedStatus&&requestedStatus!=='STORE_PENDING_SALES')fail(400,'وضعیت سفارش فروشگاه معتبر نیست.');
  if(requestedKind&&!['BULK','PARTIAL'].includes(requestedKind))fail(400,'نوع سفارش فروشگاه معتبر نیست.');
  const search=require('../history-search'), q=String(ctx.query.get('q')||'').trim().slice(0,80),db=store.get();
  const from=String(ctx.query.get('from')||''),to=String(ctx.query.get('to')||'');
  const validDate=v=>!v||(/^\d{4}-\d{2}-\d{2}$/.test(v)&&!Number.isNaN(Date.parse(v+'T00:00:00Z'))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v);
  if(!validDate(from)||!validDate(to)||(from&&to&&from>to))fail(400,'بازه تاریخ معتبر نیست.');
  const scope={today:businessToday(),q,from,to,all:ctx.query.get('view')!=='daily'||ctx.query.get('all')==='1',activatedAt:db.meta?.businessDayActivatedAt};
  const searchValues=q?require('../store-order-search-values').orderSearchValues(db):null;
  const rows = db.orders.filter((o) => o.orderType === 'STORE' && (require('../store-access').admin(ctx.user)?(!ctx.query.get('branchNo')||String(o.branchNo)===ctx.query.get('branchNo')):require('../store-access').owns(ctx.user,o)) && (!requestedKind||storeOrderKind.kind(o)===requestedKind) && (!requestedStatus||o.status===requestedStatus) && require('../store-order-scope').storeOrderScope(o,scope) && (!q||search.matches(q,searchValues(o)))).slice().reverse();
  const revision = require('node:crypto').createHash('sha256').update(JSON.stringify(rows.map(o=>o.id))).digest('hex');
  if(ctx.query.get('revision') && ctx.query.get('revision')!==revision) fail(409,'فهرست تغییر کرده است؛ دوباره آن را دریافت کنید.');
  const parsedOffset = Number(ctx.query.get('offset') || 0), parsedLimit = Number(ctx.query.get('limit') || 100);
  if (!Number.isSafeInteger(parsedOffset) || parsedOffset < 0 || !Number.isSafeInteger(parsedLimit) || parsedLimit < 1 || parsedLimit > 100)
    fail(400, 'صفحه‌بندی سفارش‌های فروشگاه معتبر نیست.');
  const selected=rows.slice(parsedOffset,parsedOffset+parsedLimit);
  const index=orderReadIndex(selected);
  return { status: 200, body: { orders: selected.map(o=>enrichOrder(o,undefined,index)), total: rows.length, offset: parsedOffset, limit: parsedLimit, revision } };
});

route('POST', '/api/store/orders', { roles: ['store'], idempotent: true }, (ctx) => {
  const db = store.get();
  const b = ctx.body;
  const owner=require('../store-access').admin(ctx.user)?db.users.find(u=>u.id===b.storeId&&u.roleCode==='store'&&u.isActive):ctx.user;
  if(!owner)fail(400,'حساب فروشگاه مقصد را انتخاب کنید.');
  let spec;try{spec=storeOrderKind.normalizeNew(b);}catch(e){fail(e.status||400,e.message);}
  if(spec.storeOrderKind==='PARTIAL'&&process.env.BT_ENABLE_PARTIAL_STORE_ORDER==='0')fail(503,'ثبت سفارش جزئی موقتاً غیرفعال است.');
  if(spec.storeOrderKind==='PARTIAL'&&!require('../transport-planning').enabled())fail(503,'ثبت سفارش جزئی تا فعال‌شدن گردش ترابری ممکن نیست.');
  // New daily orders need no customer. Continue accepting both fields from
  // older clients; existing customer-linked orders must remain intact.
  const hasCustomer=spec.storePurpose==='CUSTOMER'||(spec.storeOrderKind==='BULK'&&(b.name!==undefined||b.phone!==undefined));
  const name = hasCustomer?validate.text(b.name, { field: 'نام مشتری', max: 120, required: true }):'';
  const phone = hasCustomer?validate.phone(b.phone,{required:spec.storeOrderKind!=='PARTIAL'}):'';
  validate.items(b.items);
  const lines = b.items.map((x) => normalizeLine(x));
  const notes = validate.text(b.notes, { field: 'یادداشت', max: 1000 });
  const branchNo = require('../order-numbers').checkBranchNo(owner.branchNo ?? 1);
  // Store contacts belong to this order only; do not create or link customer profiles.
  const order = newOrder({
    branchNo, visitId: null, customerId: null, ...(hasCustomer ? {customerName:name, customerPhone:phone} : {}), orderType: 'STORE', source: 'STORE_PORTAL', storeId: owner.id, ...spec,
    storeName: String(owner.storeName || owner.fullName || 'فروشگاه').trim(), scheduledDate: null, scheduledAt: null,
    approvalStatus: 'PENDING_SALES', status: 'STORE_PENDING_SALES', notes, createdBy: ctx.user.id, createdByName: ctx.user.fullName || ctx.user.username || '',
  });
  db.orders.push(order);
  lines.forEach((l) => db.orderItems.push({ ...newItem(order.id, l), description: l.description }));
  createNotification('sales', 'STORE_ORDER_PENDING', 'order', order.id, `سفارش ${require('../store-name').storeDisplayName(order.storeName,order.branchNo)} ${order.orderNo} برای تایید فروش ثبت شد.`);
  store.audit(ctx.user, 'CREATE_STORE_ORDER', 'order', order.id, { storeId: owner.id, storeName: order.storeName, orderNo: order.orderNo, itemCount: lines.length, items:lines.map(line=>({productId:line.productId,productName:getProduct(line.productId)?.name||'—',requestedQty:line.requestedQty,requestedUnit:line.requestedUnit,description:line.description||''})) }, ctx);
  store.save();
  return { status: 201, body: { order: enrichOrder(order) } };
});

route('PUT', '/api/store/orders/:id', { roles: ['store'] }, (ctx) => require('../transport-transaction')(() => {
  const db=store.get(), order=db.orders.find(o=>o.id===ctx.params.id);
  if(!order||order.orderType!=='STORE'||!require('../store-access').owns(ctx.user,order))fail(404,'سفارش فروشگاه یافت نشد.');
  if(!['STORE_PENDING_SALES','RETURNED_TO_STORE'].includes(order.status))fail(409,'ویرایش فقط پیش از بررسی فروش یا پس از ارجاع به فروشگاه مجاز است.');
  const returned=order.status==='RETURNED_TO_STORE';if(returned){assertPartialReturnEditable(order);if(ctx.body.expectedUpdatedAt===undefined)fail(409,'سفارش تغییر کرده است؛ دوباره آن را باز کنید.');}assertStoreEditRevision(order,ctx.body);
  const b=ctx.body, partial=storeOrderKind.isPartial(order);
  if(b.storeOrderKind!==undefined&&b.storeOrderKind!==storeOrderKind.kind(order))fail(409,'نوع سفارش قابل تغییر نیست.');
  const purpose=partial?(b.storePurpose??order.storePurpose):null;
  if(partial&&!['CUSTOMER','STOCK'].includes(purpose))fail(400,'هدف سفارش جزئی را انتخاب کنید.');
  const stock=purpose==='STOCK', updateCustomer=purpose==='CUSTOMER'||(!partial&&(b.name!==undefined||b.phone!==undefined));
  const name=updateCustomer?validate.text(b.name,{field:'نام مشتری',max:120,required:true}):'',phone=updateCustomer?validate.phone(b.phone,{required:!partial}):'';
  validate.items(b.items); const lines=b.items.map(normalizeLine);
  const notes=validate.text(b.notes,{field:'یادداشت',max:1000});
  // Keep historical customer links intact, but edits affect only the order's contact.
  if(updateCustomer){order.customerName=name;order.customerPhone=phone;}
  else if(stock){order.customerName='';order.customerPhone='';}
  if(partial)order.storePurpose=purpose;order.notes=notes;order.updatedAt=nextStoreEditTime(order);
  if(returned){
    const active=db.orderItems.filter(i=>i.orderId===order.id&&ACTIVE(i)),byId=new Map(active.map(i=>[i.id,i])),seen=new Set();
    for(const row of b.items){if(row.id&&(!byId.has(String(row.id))||seen.has(String(row.id))))fail(409,'اقلام سفارش تغییر کرده‌اند؛ سفارش را دوباره باز کنید.');if(row.id)seen.add(String(row.id));}
    for(const item of active.filter(i=>!seen.has(i.id))){const before={productId:item.productId,requestedQty:item.requestedQty,requestedUnit:item.requestedUnit,description:item.description||''};voidPartialChangedWeight(order,item,ctx);Object.assign(item,{itemStatus:'CANCELLED',deletedAt:store.nowIso(),deletedBy:ctx.user.id});store.audit(ctx.user,'DELETE_ORDER_ITEM','order_item',item.id,{orderId:order.id,before},ctx);}
    lines.forEach((line,index)=>{const id=b.items[index].id,item=id&&byId.get(String(id));if(!item){const added=newItem(order.id,line);db.orderItems.push(added);store.audit(ctx.user,'ADD_ORDER_ITEM','order_item',added.id,{orderId:order.id,productId:added.productId,requestedQty:added.requestedQty,requestedUnit:added.requestedUnit},ctx);return;}const before={productId:item.productId,requestedQty:item.requestedQty,requestedUnit:item.requestedUnit,description:item.description||''};const changed=before.productId!==line.productId||Number(before.requestedQty)!==line.requestedQty||before.requestedUnit!==line.requestedUnit||before.description!==line.description;if(changed)voidPartialChangedWeight(order,item,ctx);Object.assign(item,{productId:line.productId,requestedQty:line.requestedQty,requestedUnit:line.requestedUnit,description:line.description,itemStatus:'PENDING'});if(changed)store.audit(ctx.user,'UPDATE_ORDER_ITEM','order_item',item.id,{orderId:order.id,before,after:{productId:line.productId,requestedQty:line.requestedQty,requestedUnit:line.requestedUnit,description:line.description}},ctx);});
  }else{db.orderItems.filter(i=>i.orderId===order.id).forEach(i=>{i.itemStatus='CANCELLED';i.finalAmount=0;});lines.forEach(l=>db.orderItems.push({...newItem(order.id,l),description:l.description}));}
  store.audit(ctx.user,'UPDATE_STORE_ORDER','order',order.id,{orderNo:order.orderNo,itemCount:lines.length},ctx);store.save();
  return {status:200,body:{order:enrichOrder(order)}};
}));

// v37.20.0 — ویرایش سفارش ورودی فروشگاه در کارتابل فروش (تغییر مقدار/محصول، حذف و اضافهٔ قلم)
// فقط پیش از تأیید فروش مجاز است؛ پس از آن سفارش وارد چرخهٔ زمان‌بندی/انبار شده و قفل می‌شود.
route('PUT', '/api/store/orders/:id/sales-edit', { roles: ['sales'] }, (ctx) => {
  const db = store.get(), order = db.orders.find(o => o.id === ctx.params.id);
  if (!order || order.orderType !== 'STORE') fail(404, 'سفارش فروشگاه یافت نشد.');
  if (order.status !== 'STORE_PENDING_SALES') fail(409, 'ویرایش سفارش فروشگاه در کارتابل فروش فقط پیش از تأیید فروش مجاز است.');
  assertStoreEditRevision(order,ctx.body);
  const b = ctx.body;
  validate.items(b.items);
  const lines = b.items.map((x) => normalizeLine(x));
  const notes = b.notes === undefined ? undefined : validate.text(b.notes, { field: 'یادداشت', max: 1000 });
  const before = db.orderItems.filter((i) => i.orderId === order.id && ACTIVE(i))
    .map((i) => ({ productId: i.productId, requestedQty: i.requestedQty, requestedUnit: i.requestedUnit, description: i.description || '' }));
  db.orderItems.filter((i) => i.orderId === order.id && ACTIVE(i)).forEach((i) => { i.itemStatus = 'CANCELLED'; i.finalAmount = 0; });
  lines.forEach((l) => db.orderItems.push({ ...newItem(order.id, l), description: l.description }));
  if (notes !== undefined) order.notes = notes;
  order.updatedAt = nextStoreEditTime(order);
  const after = lines.map((l) => ({ productId: l.productId, requestedQty: l.requestedQty, requestedUnit: l.requestedUnit, description: l.description || '' }));
  store.audit(ctx.user, 'SALES_EDIT_STORE_ORDER', 'order', order.id, { orderNo: order.orderNo, storeName: order.storeName, before, after }, ctx);
  store.save();
  return { status: 200, body: { order: enrichOrder(order) } };
});

route('POST', '/api/store/orders/:id/confirm-receipt', { roles: ['store'], idempotent: true }, (ctx) => {
  const order=store.get().orders.find(o=>o.id===ctx.params.id);
  if(!order||order.orderType!=='STORE'||!require('../store-access').owns(ctx.user,order))fail(404,'سفارش فروشگاه یافت نشد یا متعلق به این فروشگاه نیست.');
  const runReq=Number(ctx.body?.run)===2?2:(Number(ctx.body?.run)===1?1:0);
  if(order.transportWorkflow===1)return require('../transport-transaction')(()=>{
    // Re-read within the transaction; store ownership and the per-run stage are mandatory.
    const current=store.get().orders.find(o=>o.id===ctx.params.id);
    if(!current||current.orderType!=='STORE'||!require('../store-access').owns(ctx.user,current))fail(404,'سفارش فروشگاه یافت نشد.');
    if(!runReq||!storeOrderKind.allowedRuns(current).includes(runReq))fail(400,'محموله معتبر نیست.');
    const key=String(runReq),trip=current.transportStoreTrips?.[key];
    if(!trip)fail(409,'ابتدا خروج این سرویس ثبت شود.');
    if(trip.status==='CLOSED')return {body:{order:enrichOrder(current),orderClosed:current.status==='CLOSED'}};
    if(trip.status!=='IN_TRANSIT' && !(trip.status==='RECEIPT_CONFIRMED'&&trip.storeReceiptConfirmedAt))fail(409,'این سرویس در وضعیت قابل تأیید نیست.');
    const now=store.nowIso(),alreadyConfirmed=!!trip.storeReceiptConfirmedAt;
    current.transportStoreTrips={...(current.transportStoreTrips||{}),[key]:{...trip,status:'CLOSED',storeReceiptConfirmedAt:trip.storeReceiptConfirmedAt||now,storeReceiptConfirmedBy:trip.storeReceiptConfirmedBy||ctx.user.id,closedAt:now}};current.updatedAt=now;
    const orderClosed=require('../store-transport').closeIfReady(store.get(),current,now);
    if(!alreadyConfirmed)createNotification('sales','STORE_RECEIPT_CONFIRMED','order',current.id,`فروشگاه دریافت سرویس ${runReq===1?'اول':'دوم'} سفارش ${current.orderNo||'—'} را تأیید کرد.`,{run:runReq});
    store.audit(ctx.user,'STORE_TRANSPORT_RECEIPT_CONFIRMED','order',current.id,{run:runReq,storeId:current.storeId,orderClosed,previouslyConfirmed:alreadyConfirmed},ctx);
    return {body:{order:enrichOrder(current),orderClosed:current.status==='CLOSED'}};
  });
  if(runReq){ // v37.5.0 — تأیید دریافت محمولهٔ هر سرویس، جداگانه
    const SR=require('../store-runs');
    if(!SR.isStoreRunOrder(order))fail(409,'این سفارش ارسال سرویسی ندارد.');
    const real=(order.dispatch&&order.dispatch.run===runReq)?order.dispatch:((Array.isArray(order.dispatches)?order.dispatches:[]).find((x)=>x&&x.run===runReq)||null);
    if(!real)fail(404,`محمولهٔ سرویس ${runReq===2?'دوم':'اول'} برای این سفارش یافت نشد.`);
    if(!['DELIVERED','SALES_FINALIZED','CLOSED'].includes(real.status))fail(409,'تأیید دریافت فقط پس از ثبت تحویل این محموله توسط راننده مجاز است.');
    if(!real.storeReceiptConfirmedAt){
      real.storeReceiptConfirmedAt=store.nowIso();real.storeReceiptConfirmedBy=ctx.user.id;order.updatedAt=store.nowIso();
      createNotification('sales','STORE_RECEIPT_CONFIRMED','order',order.id,`${require('../store-name').storeDisplayName(order.storeName,order.branchNo)} دریافت محمولهٔ سرویس ${runReq===2?'دوم':'اول'} سفارش ${order.orderNo} را تأیید کرد.`,{run:runReq});
      store.audit(ctx.user,'STORE_RUN_RECEIPT_CONFIRMED','order',order.id,{orderNo:order.orderNo,storeId:order.storeId,run:runReq,deliveredAt:real.deliveredAt},ctx);
      store.save();
    }
    return {status:200,body:{order:enrichOrder(order)}};
  }
  if(!order.dispatch||!['DELIVERED','SALES_FINALIZED','CLOSED'].includes(order.dispatch.status))fail(409,'تأیید دریافت فقط پس از ثبت تحویل توسط راننده مجاز است.');
  if(!order.storeReceiptConfirmedAt){
    order.storeReceiptConfirmedAt=store.nowIso();order.storeReceiptConfirmedBy=ctx.user.id;order.updatedAt=store.nowIso();
    createNotification('sales','STORE_RECEIPT_CONFIRMED','order',order.id,`${require('../store-name').storeDisplayName(order.storeName,order.branchNo)} دریافت سفارش ${order.orderNo} را تأیید کرد.`);
    store.audit(ctx.user,'STORE_RECEIPT_CONFIRMED','order',order.id,{orderNo:order.orderNo,storeId:order.storeId,deliveredAt:order.dispatch.deliveredAt},ctx);
    store.save();
  }
  return {status:200,body:{order:enrichOrder(order)}};
});

route('GET', '/api/store/orders/:id', { roles: ['store'] }, (ctx) => {
  activateDueRemoteOrders();
  const order = store.get().orders.find((o) => o.id === ctx.params.id);
  if (!order || order.orderType !== 'STORE' || !require('../store-access').owns(ctx.user,order)) fail(404, 'سفارش فروشگاه پیدا نشد یا متعلق به این فروشگاه نیست.');
  const view = enrichOrder(order);
  view.storeRequestRows = require('../store-request-rows')(order, view.items || [], getProduct);
  return { status: 200, body: { order: view } };
});

route('POST', '/api/store/orders/:id/cancel', { roles: ['store'] }, (ctx) => {
  const order = store.get().orders.find((o) => o.id === ctx.params.id);
  if (!order || order.orderType !== 'STORE' || !require('../store-access').owns(ctx.user,order)) fail(404, 'سفارش فروشگاه یافت نشد.');
  if (order.status !== 'STORE_PENDING_SALES') fail(409, 'پس از تایید فروش، لغو سفارش از کارتابل فروشگاه مجاز نیست.');
  const reason = validate.text(ctx.body.reason || 'لغو توسط فروشگاه', { field: 'دلیل لغو', max: 300 });
  order.status = 'CANCELLED'; order.approvalStatus = 'CANCELLED'; order.cancelReason = reason; order.updatedAt = store.nowIso();
  store.get().orderItems.filter((i) => i.orderId === order.id).forEach((i) => { i.itemStatus = 'CANCELLED'; i.finalAmount = 0; });
  store.audit(ctx.user, 'CANCEL_STORE_ORDER', 'order', order.id, { reason }, ctx);
  store.save();
  return { status: 200, body: { order: enrichOrder(order) } };
});

// Sales may cancel only while the order is in its own queue, and never erase a physical or financial history.
route('POST', '/api/sales/store-orders/:id/cancel', { roles: ['sales'], idempotent: true }, ctx => withWarehouseWrite(ctx, () => {
  const db = store.get(), order = findOrder(ctx.params.id);
  if (order.orderType !== 'STORE') fail(404, 'سفارش فروشگاه یافت نشد.');
  if (!['STORE_PENDING_SALES', 'SCHEDULED_REMOTE', 'RETURNED_TO_SALES'].includes(order.status)) fail(409, 'لغو فقط برای سفارش نزد فروش یا ارجاع‌شده به فروش مجاز است.');
  require('../store-order-additions').assertNoPending(order);
  const items = db.orderItems.filter(i => i.orderId === order.id);
  require('../last-item-cancellation')(ctx.body, order, items);
  if(ctx.body?.lastItemCancellation&&((order.storeWeightCorrections||[]).some(r=>['PENDING_SALES','PENDING_WAREHOUSE','PENDING_SALES_FINAL','PENDING_MANAGER'].includes(r.status))||(order.documentEdits||[]).some(r=>['PENDING_WAREHOUSE','PENDING_SALES_REVIEW'].includes(r.status))))fail(409,'ابتدا درخواست اصلاح باز سفارش تعیین تکلیف شود.');
  if (order.warehouseCompletedAt || order.warehouseDocumentNo || Object.keys(order.storeWarehouseDocumentNos || {}).length || order.storeRunOps?.r1Shipment || order.storeRunOps?.r2Shipment || order.storeRunOps?.finalizedAt || order.warehouseHandover || Object.keys(order.transportHandovers || {}).length || Object.keys(order.transportStoreTrips || {}).length || order.transportInvoice || order.transportDeparture || order.dispatch || (order.dispatches || []).length || order.payment || db.payments.some(p => p.orderId === order.id) || items.some(i => i.sentRun1 || i.sentRun2 || i.itemStatus === 'DELIVERED' || i.warehouseStatus === 'DELIVERED') || db.audit.some(a => a.entityType === 'order' && a.entityId === order.id && (['WAREHOUSE_PHYSICAL_HANDOVER','PICKUP_PHYSICAL_HANDOVER','TRANSPORT_WAREHOUSE_HANDOVER'].includes(a.action) || (a.action === 'WAREHOUSE_FINALIZE' && !require('../no-goods-audit')(order, a)))))
    fail(409, 'سفارش سابقه ارسال، تحویل یا سند مالی دارد؛ لغو مستقیم مجاز نیست.');
  const reason = validate.text(ctx.body?.reason, { field: 'دلیل لغو', max: 300, required: true });
  const previousStatus = order.status, now = store.nowIso();
  Object.assign(order, { status: 'CANCELLED', approvalStatus: 'CANCELLED', cancelReason: reason, cancelledAt: now, cancelledBy: ctx.user.id, updatedAt: now });
  order.storeCancellationRequests = (order.storeCancellationRequests || []).map(r => r.status === 'PENDING' ? { ...r, status:'REVIEWED', resolution:'سفارش توسط فروش لغو شد: ' + reason, reviewedAt:now, reviewedBy:ctx.user.id } : r);
  items.filter(ACTIVE).forEach(i => { i.itemStatus = 'CANCELLED'; i.finalAmount = 0; });
  store.audit(ctx.user, 'CANCEL_STORE_ORDER', 'order', order.id, { reason, previousStatus }, ctx);
  notifyStore(order, 'STORE_ORDER_UPDATE', `سفارش ${order.orderNo || '—'} توسط فروش لغو شد: ${reason}`);
  if (previousStatus === 'RETURNED_TO_SALES') createNotification('warehouse', 'STORE_ORDER_UPDATE', 'order', order.id, `سفارش فروشگاه ${order.orderNo || '—'} توسط فروش لغو شد.`);
  if (Object.keys(order.transportAssignments || {}).length) createNotification('dispatch', 'STORE_ORDER_UPDATE', 'order', order.id, `سفارش فروشگاه ${order.orderNo || '—'} لغو شد؛ تخصیص آن پیگیری نشود.`);
  store.save();
  return { status: 200, body: { order: enrichOrder(order) } };
}));

route('POST', '/api/store/orders/:id/quick-send', { roles: ['sales'], idempotent: true }, (ctx) => {
  const db=store.get();
  const order=db.orders.find(o=>o.id===ctx.params.id);
  if(!order||order.orderType!=='STORE')fail(404,'سفارش فروشگاه یافت نشد.');
  if(!['STORE_PENDING_SALES','SCHEDULED_REMOTE'].includes(order.status))fail(409,'ارسال سریع فقط برای سفارش فروشگاهی منتظر تأیید یا زمان‌بندی‌شده مجاز است.');
  if(storeOrderKind.isPartial(order)&&!require('../transport-planning').enabled())fail(503,'گردش ترابری سفارش جزئی فعال نیست.');
  const fromStatus=order.status;
  const at=nowLocalMinute();
  if ((order.transportWorkflow===1 || ctx.body.transportWorkflow===true) && order.status==='SCHEDULED_REMOTE' && order.scheduledAt>at) fail(409,'سفارش زمان‌بندی‌شده تا موعد مقرر فعال نمی‌شود.');
  const dispatchPlace=validate.text(ctx.body.dispatchPlace||order.dispatchPlace||order.storeName,{field:'محل ارسال',max:200});
  const newDelivery=newDeliveryFields(ctx.body,'STORE',null);
  Object.assign(order,{...newDelivery,status:'WAREHOUSE_PENDING',approvalStatus:'APPROVED',scheduledDate:at.slice(0,10),scheduledAt:at,scheduleSetAt:store.nowIso(),businessDueDay:require('../business-day').newOrderDueDay(store.nowIso(),at),dispatchPlace,approvedBy:ctx.user.id,approvedAt:store.nowIso(),quickSentAt:store.nowIso(),quickSentBy:ctx.user.id,activatedAt:store.nowIso(),updatedAt:store.nowIso()});
  createNotification('warehouse','STORE_ORDER_QUICK_SENT','order',order.id,`سفارش ${require('../store-name').storeDisplayName(order.storeName,order.branchNo)} ${order.orderNo} با ارسال سریع وارد صف انبار شد.`);
  notifyTransportReady(order);
  notifyStore(order,'STORE_ORDER_UPDATE',`سفارش ${order.orderNo} تأیید و به انبار ارسال شد.`);
  store.audit(ctx.user,'QUICK_SEND_STORE_ORDER','order',order.id,{orderNo:order.orderNo,dispatchPlace,scheduledAt:at,fromStatus},ctx);
  store.save();
  return {status:200,body:{order:enrichOrder(order)}};
});

route('POST', '/api/store/orders/:id/approve', { roles: ['sales'], idempotent: true }, (ctx) => {
  const order = store.get().orders.find((o) => o.id === ctx.params.id);
  if (!order || order.orderType !== 'STORE') fail(404, 'سفارش فروشگاه یافت نشد.');
  if (order.status !== 'STORE_PENDING_SALES') fail(409, 'این سفارش قبلاً بررسی شده است.');
  if(storeOrderKind.isPartial(order)&&!require('../transport-planning').enabled())fail(503,'گردش ترابری سفارش جزئی فعال نیست.');
  const scheduledAt = validate.digitsToAscii(ctx.body.scheduledAt || '').trim();
  if (!validate.localDateTime(scheduledAt)) fail(400, 'تاریخ یا ساعت ارسال معتبر نیست؛ ساعت باید ۲۴ ساعته و به شکل 08:30 باشد.');
  if (scheduledAt < nowLocalMinute()) fail(400, 'تاریخ و ساعت ارسال نمی‌تواند قبل از زمان فعلی باشد.');
  const dispatchPlace = validate.text(ctx.body.dispatchPlace || order.storeName, { field: 'محل ارسال', max: 200 });
  const newDelivery=newDeliveryFields(ctx.body,'STORE',null);
  Object.assign(order, {
    ...newDelivery, scheduledDate: scheduledAt.slice(0, 10), scheduledAt, scheduleSetAt:store.nowIso(), businessDueDay:require('../business-day').newOrderDueDay(store.nowIso(),scheduledAt), dispatchPlace, approvalStatus: 'APPROVED',
    approvedBy: ctx.user.id, approvedAt: store.nowIso(), updatedAt: store.nowIso(),
  });
  const due = scheduledAt <= nowLocalMinute();
  order.status = due ? 'WAREHOUSE_PENDING' : 'SCHEDULED_REMOTE';
  createNotification(due ? 'warehouse' : 'sales', 'STORE_ORDER_APPROVED', 'order', order.id,
    due ? `سفارش ${require('../store-name').storeDisplayName(order.storeName,order.branchNo)} تایید شد و در صف انبار قرار گرفت.` : `سفارش ${require('../store-name').storeDisplayName(order.storeName,order.branchNo)} تایید و برای ${scheduledAt.replace('T', ' ')} برنامه‌ریزی شد.`);
  if(due)notifyTransportReady(order);
  notifyStore(order,'STORE_ORDER_UPDATE',`سفارش ${order.orderNo} تأیید و زمان ارسال آن تعیین شد.`);
  store.audit(ctx.user, 'APPROVE_STORE_ORDER', 'order', order.id, { scheduledAt, due, dispatchPlace, storeId: order.storeId }, ctx);
  store.save();
  return { status: 200, body: { order: enrichOrder(order) } };
});

// تاریخ تحویل مستقل از زمان ورود به انبار است؛ در داده‌های قدیمی می‌تواند ثبت نشده باشد.
function optionalDeliveryDate(value) {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value !== 'string') fail(400, 'تاریخ تحویل معتبر نیست.');
  const date = validate.digitsToAscii(value).trim();
  if (!validate.localDateTime(`${date}T12:00`)) fail(400, 'تاریخ تحویل معتبر نیست.');
  return date;
}

// بیعانه دریافت مستقل است و تا صدور فاکتور هرگز به collection پرداخت‌های نهایی اضافه نمی‌شود.
function normalizeDeposit(value, db, user) {
  if (value == null) return null;
  if (typeof value !== 'object' || Array.isArray(value)) fail(400, 'اطلاعات بیعانه معتبر نیست.');
  const type = String(value.type || '').toUpperCase();
  if (!['CASH', 'POS', 'CARD_TRANSFER'].includes(type)) fail(400, 'روش دریافت بیعانه معتبر نیست.');
  const amount = validate.number(value.amount, { field: 'مبلغ بیعانه', min: 1, max: validate.MAX_MONEY });
  if (!Number.isSafeInteger(amount)) fail(400, 'مبلغ بیعانه باید تعداد صحیح ریال باشد.');
  const [row] = require('../settlement-methods').cleanRows([{...value, type, amount}], amount, db);
  return { ...row, status: 'RECEIVED', receivedAt: store.nowIso(), receivedBy: user.id };
}

// ---------- سفارش‌های آینده (غیرحضوری) ----------
route('POST', '/api/orders/remote', { roles: ['sales'], idempotent: true }, (ctx) => {
  const db = store.get();
  const b = ctx.body;
  const name = validate.text(b.name, { field: 'نام مشتری', max: 120, required: true });
  const phone = validate.phone(b.phone);
  if (b.immediate !== undefined && typeof b.immediate !== 'boolean') fail(400, 'نوع ثبت فوری معتبر نیست.');
  const immediate=b.immediate===true;
  const byDeliveryDay=b.warehouseEntryByDeliveryDay===true;
  if (byDeliveryDay && immediate) fail(400,'زمان‌بندی روز تحویل برای سفارش فوری مجاز نیست.');
  if (immediate && ['scheduledAt','scheduledDate','scheduledTime'].some(k=>b[k]!==undefined && b[k]!==null && b[k]!=='')) fail(400, 'برای سفارش فوری زمان‌بندی جداگانه ارسال نکنید.');
  const registeredAt=store.nowIso(), entryMinute=require('../business-day').localMinute(registeredAt), currentDate=entryMinute.slice(0,10);
  const deliveryDate = optionalDeliveryDate(b.deliveryDate);
  if (byDeliveryDay && (!deliveryDate || deliveryDate < require('../business-day').businessDay(registeredAt))) fail(400,'تاریخ تحویل معتبر از روز کاری جاری به بعد الزامی است.');
  // scheduledAt remains a compatibility field; activation uses the business day, not 08:00.
  const scheduledDate = immediate ? currentDate : byDeliveryDay ? deliveryDate : validate.digitsToAscii(b.scheduledDate || (b.scheduledAt && String(b.scheduledAt).slice(0,10)) || currentDate).slice(0, 10);
  const scheduledTime = validate.digitsToAscii(b.scheduledTime || '08:00').slice(0, 5);
  const scheduledAt = immediate ? entryMinute : byDeliveryDay ? `${deliveryDate}T08:00` : validate.digitsToAscii(b.scheduledAt || `${scheduledDate}T${scheduledTime}`);
  if (immediate && deliveryDate) fail(400, 'تاریخ تحویل فقط برای سفارش آتی قابل تعیین است.');
  const deposit = normalizeDeposit(b.deposit, db, ctx.user);
  if (!validate.localDateTime(scheduledAt)) fail(400, 'تاریخ یا ساعت سفارش معتبر نیست؛ ساعت باید ۲۴ ساعته و به شکل 08:30 باشد.');
  if (scheduledAt.slice(0,10) !== scheduledDate) fail(400, 'تاریخ سفارش با زمان ورود به انبار یکسان نیست.');
  if (scheduledDate < currentDate) fail(400, 'تاریخ سفارش نمی‌تواند قبل از امروز باشد.');
  validate.items(b.items);
  const lines = b.items.map((x) => normalizeLine(x));
  const notes = validate.text(b.notes, { field: 'یادداشت', max: 1000 });
  const newDelivery=newDeliveryFields(b,'REMOTE',deposit);
  const dispatchPlace = newDelivery.deliveryMode==='PICKUP'?'':validate.text(b.dispatchPlace, { field: 'محل ارسال', max: 200 });
  if(require('../pickup-feature').enabled() && !newDelivery.deliveryMode) fail(503,'با وجود تحویل‌های ناتمام، خاموش کردن گردش ترابری مانع ثبت سفارش غیرحضوری تازه است.');
  const scheduledDue = require('../business-day').newOrderDueDay(registeredAt, scheduledAt);
  if (deliveryDate && deliveryDate < scheduledDue) fail(400, 'تاریخ تحویل نمی‌تواند قبل از موعد کاری سفارش باشد.');
  // All customer-writing paths share the same phone identity checks.
  const customer = require('../customers').upsertCustomer(db, { customerId: b.customerId, customerCode: b.customerCode, name, phone });
  const due = immediate || (byDeliveryDay ? deliveryDate <= require('../business-day').businessDay(registeredAt) : scheduledAt <= entryMinute);
  const order = newOrder({
    ...newDelivery, ...(byDeliveryDay ? {warehouseEntryByDeliveryDay:true} : {}), ...(require('../pickup-feature').enabled() && newDelivery.deliveryMode === 'PICKUP' ? {pickupWorkflow:1} : {}), visitId: null, customerId: customer.id, orderType: 'REMOTE', source: 'SALES_REMOTE', remoteEntryMode:immediate?'IMMEDIATE':'FUTURE', deliveryDatePolicy:2, ...(deliveryDate ? {shippingDueBusinessDay:deliveryDate,deliveryDateControlsDue:true} : {}), scheduledDate, scheduledAt, deliveryDate, deposit,
    status: due ? 'WAREHOUSE_PENDING' : 'SCHEDULED_REMOTE', notes,
    dispatchPlace, createdBy: ctx.user.id, createdByName: ctx.user.fullName || ctx.user.username || '',
  }, registeredAt);
  db.orders.push(order);
  lines.forEach((l) => db.orderItems.push(newItem(order.id, l)));
  if(due) createNotification('warehouse', 'NEW_REMOTE_ORDER', 'order', order.id, due
    ? `سفارش غیرحضوری ${order.orderNo} برای امروز ثبت شد و در صف انبار قرار گرفت.`
    : `سفارش غیرحضوری ${order.orderNo} برای تاریخ ${faDateLabel(scheduledDate)} ثبت شد.`);
  if(due)notifyTransportReady(order);
  if(order.pickupWorkflow===1) createNotification('gate','NEW_PICKUP_ORDER','order',order.id,`سفارش غیرحضوری ${order.orderNo} با تحویل در انبار ثبت شد.`);
  store.audit(ctx.user, 'CREATE_REMOTE_ORDER', 'order', order.id, { customerId: customer.id, ...(immediate ? {remoteEntryMode:'IMMEDIATE'} : {}), scheduledDate, scheduledAt, deliveryDate, deposit, orderNo: order.orderNo, itemCount: lines.length, items:lines.map(line=>({productId:line.productId,productName:getProduct(line.productId)?.name||'—',requestedQty:line.requestedQty,requestedUnit:line.requestedUnit,description:line.description||''})) }, ctx);
  store.save();
  return { status: 201, body: { order: enrichOrder(order) } };
});

// Change the delivery route without editing item lines or the warehouse draft.
// The same SQLite write lock serializes this against assignment, entry and handover.
route('PUT', '/api/orders/:id/delivery-mode', { roles: ['sales'] }, ctx => require('../transport-transaction')(() => {
 const db=store.get(), order=findOrder(ctx.params.id), body=ctx.body||{};
 if(!['REMOTE','ONSITE'].includes(order.orderType))fail(409,'تغییر روش فقط برای سفارش مشتری مجاز است.');
 if(!['SCHEDULED_REMOTE','WAREHOUSE_PENDING','WAREHOUSE_PREPARING','RETURNED_TO_SALES'].includes(order.status))fail(409,'وضعیت سفارش برای تغییر روش مجاز نیست.');
 if(!require('../transport-planning').enabled())fail(409,'گردش پخش غیرفعال است.');
 if(order.transportWorkflow!==1 && order.transportWorkflow!=null)fail(409,'گردش سفارش نامعتبر است؛ بررسی مدیر لازم است.');
 if(order.deliveryMode && !['PICKUP','DELIVERY'].includes(order.deliveryMode))fail(409,'روش قبلی سفارش نامعتبر است؛ بررسی مدیر لازم است.');
 if(!['PICKUP','DELIVERY'].includes(body.deliveryMode))fail(400,'روش تحویل معتبر را انتخاب کنید.');
 if(body.expectedDeliveryMode!==(order.deliveryMode||'')||body.expectedUpdatedAt!==order.updatedAt)fail(409,'سفارش تغییر کرده است؛ جزئیات را دوباره باز کنید.');
 if(order.orderType==='REMOTE'&&(order.visitId||order.pickupRecipient||db.visits.some(v=>v.orderId===order.id)))fail(409,'پس از ثبت ورود تحویل‌گیرنده، تغییر روش مجاز نیست.');
 if(order.pickupCancellation||order.pickupHandover||order.warehouseCompletedAt||order.warehouseDocumentNo||order.warehouseHandover||order.transportInvoice||order.transportDeparture||order.dispatch||(order.dispatches||[]).length||order.payment||db.payments.some(p=>p.orderId===order.id)||Object.keys(order.transportHandovers||{}).length||db.orderItems.some(i=>i.orderId===order.id&&(i.itemStatus==='DELIVERED'||i.warehouseStatus==='DELIVERED'||(i.deliveredKg!=null&&(!Number.isFinite(Number(i.deliveredKg))||Number(i.deliveredKg)!==0))))||!require('../shipping-deadline').canChange(order,db.audit)||db.audit.some(a=>a.entityType==='order'&&a.entityId===order.id&&a.action==='WAREHOUSE_FINALIZE'&&!require('../no-goods-audit')(order,a)))fail(409,'پس از صدور سند انبار یا تحویل فیزیکی، تغییر روش مجاز نیست.');
 if(body.deliveryMode==='PICKUP'&&order.orderType==='REMOTE'&&!require('../pickup-feature').enabled())fail(409,'گردش تحویل در انبار غیرفعال است.');
 if(body.deliveryMode===order.deliveryMode&&order.transportWorkflow===1)return {body:{order:enrichOrder(order)}};
 const dispatchPlace=body.deliveryMode==='DELIVERY'?validate.text(body.dispatchPlace,{field:'محل ارسال',max:200,required:true}):'';
 const before={deliveryMode:order.deliveryMode,dispatchPlace:order.dispatchPlace||'',assignments:order.transportAssignments||{}};
 const now=store.nowIso();
 if(body.deliveryMode==='PICKUP'){
  const previous=Object.entries(order.transportAssignments||{});
  if(previous.length)order.transportAssignmentHistory=[...(order.transportAssignmentHistory||[]),...previous.map(([run,a])=>({run:Number(run),...a,replacedAt:now,replacedBy:ctx.user.id,reason:'DELIVERY_MODE_CHANGED'}))];
  order.transportAssignments={};
 }
 Object.assign(order,{transportWorkflow:1,deliveryMode:body.deliveryMode,dispatchPlace,pickupWorkflow:order.orderType==='REMOTE'&&body.deliveryMode==='PICKUP'?1:null,updatedAt:nextStoreEditTime(order)});
 store.audit(ctx.user,'ORDER_DELIVERY_MODE_CHANGED','order',order.id,{before,after:{deliveryMode:order.deliveryMode,dispatchPlace},cancelledAssignments:before.assignments},ctx);
 const label=body.deliveryMode==='PICKUP'?'تحویل در انبار':'ارسال توسط پخش';
 for(const role of ['warehouse','dispatch'])createNotification(role,'ORDER_DELIVERY_MODE_CHANGED','order',order.id,`روش تحویل سفارش ${order.orderNo||'—'} به ${label} تغییر کرد؛ تخصیص قبلی پخش در صورت وجود لغو شد.`);
 return {body:{order:enrichOrder(order)}};
}));

route('PUT', '/api/orders/:id/remote', { roles: ['sales'] }, (ctx) => withWarehouseWrite(ctx, () => {
  const order = store.get().orders.find((o) => o.id === ctx.params.id);
  if (!order || order.orderType !== 'REMOTE') fail(404, 'سفارش غیرحضوری یافت نشد.');
  if (!['SCHEDULED_REMOTE','WAREHOUSE_PENDING'].includes(order.status)||order.warehouseAcceptedAt||order.pickupHandover||Object.keys(order.transportHandovers||{}).length) fail(409, 'ویرایش مستقیم فقط پیش از تأیید انبار مجاز است.');
  const b = ctx.body;
  if(b.expectedUpdatedAt!==undefined&&b.expectedUpdatedAt!==order.updatedAt)fail(409,'سفارش تغییر کرده است؛ دوباره آن را باز کنید.');
  if(order.status==='WAREHOUSE_PENDING'&&['scheduledAt','scheduledDate','scheduledTime'].some(k=>Object.prototype.hasOwnProperty.call(b,k)))fail(409,'زمان سفارش فعال‌شده قابل تغییر نیست؛ اقلام و توضیحات قابل ویرایش هستند.');
  if (Object.prototype.hasOwnProperty.call(b, 'deposit')) fail(400, 'بیعانه ثبت‌شده از طریق ویرایش زمان سفارش تغییر نمی‌کند.');
  const hasMode = Object.prototype.hasOwnProperty.call(b, 'deliveryMode');
  const mode = hasMode ? String(b.deliveryMode || '') : (order.deliveryMode || '');
  if (hasMode && !['PICKUP', 'DELIVERY'].includes(mode)) fail(400, 'روش تحویل معتبر را انتخاب کنید.');
  if (Object.prototype.hasOwnProperty.call(b, 'expectedDeliveryMode') && b.expectedDeliveryMode !== (order.deliveryMode || '')) fail(409, 'روش تحویل سفارش تغییر کرده است؛ سفارش را دوباره باز کنید.');
  const modeChanged = hasMode && mode !== order.deliveryMode;
  if (modeChanged) {
    const db = store.get();
    if (!require('../transport-planning').enabled() || order.transportWorkflow !== 1) fail(409, 'تغییر روش تحویل برای گردش قدیمی یا غیرفعال مجاز نیست.');
    if (order.dispatch || order.visitId || order.pickupRecipient || order.pickupCancellation || order.pickupHandover || order.warehouseCompletedAt || order.transportInvoice || order.transportDeparture || Object.keys(order.transportAssignments || {}).length || Object.keys(order.transportHandovers || {}).length || db.visits.some(v => v.orderId === order.id))
      fail(409, 'پس از تخصیص پخش یا ثبت مراجعه و عملیات تحویل، تغییر روش تحویل مجاز نیست؛ ابتدا وضعیت سفارش بررسی شود.');
    if (mode === 'DELIVERY' && order.deposit) fail(409, 'سفارش دارای بیعانه قابل ارسال توسط پخش نیست.');
    if (mode === 'PICKUP' && !require('../pickup-feature').enabled()) fail(409, 'گردش تحویل در انبار غیرفعال است؛ تغییر روش تحویل مجاز نیست.');
  }
  const nextDelivery = Object.prototype.hasOwnProperty.call(b, 'deliveryDate') ? optionalDeliveryDate(b.deliveryDate) : (order.deliveryDate || null);
  if(order.warehouseEntryByDeliveryDay && !nextDelivery) fail(400,'تاریخ تحویل الزامی است.');
  if(order.warehouseEntryByDeliveryDay && order.status!=='SCHEDULED_REMOTE' && nextDelivery!==(order.deliveryDate||null) && nextDelivery!==require('../business-day').businessDay(new Date())) fail(409,'سفارش وارد انبار شده است؛ انتقال به روز کاری دیگر نیازمند بررسی انبار است.');
  const scheduledDate = validate.digitsToAscii((order.warehouseEntryByDeliveryDay && order.status==='SCHEDULED_REMOTE' ? nextDelivery : null) || b.scheduledDate || (b.scheduledAt && String(b.scheduledAt).slice(0,10)) || order.scheduledDate).slice(0, 10);
  const scheduledTime = validate.digitsToAscii(b.scheduledTime || String(order.scheduledAt || '').slice(11, 16) || '08:00').slice(0, 5);
  const scheduledAt = validate.digitsToAscii((order.warehouseEntryByDeliveryDay && order.status==='SCHEDULED_REMOTE' ? `${scheduledDate}T08:00` : null) || b.scheduledAt || `${scheduledDate}T${scheduledTime}`);
  const deliveryDate = nextDelivery;
  if (!validate.localDateTime(scheduledAt)) fail(400, 'تاریخ یا ساعت سفارش معتبر نیست؛ ساعت باید ۲۴ ساعته و به شکل 08:30 باشد.');
  if (scheduledAt.slice(0,10) !== scheduledDate) fail(400, 'تاریخ سفارش با زمان ورود به انبار یکسان نیست.');
  if (order.status==='SCHEDULED_REMOTE' && scheduledDate < today()) fail(400, 'تاریخ سفارش نمی‌تواند قبل از امروز باشد.');
  const scheduleChanged = scheduledAt !== order.scheduledAt, dateChanged = deliveryDate !== (order.deliveryDate || null);
  const scheduleNow = store.nowIso();
  const beforeDue = require('../shipping-deadline').dueDay(order,store.get().meta?.businessDayActivatedAt);
  if (order.deliveryDatePolicy === 2) {
    if ((scheduleChanged || dateChanged) && !require('../shipping-deadline').canChange(order,store.get().audit)) fail(409,'پس از تحویل فیزیکی تغییر تاریخ مجاز نیست.');
    if (order.remoteEntryMode === 'IMMEDIATE' && deliveryDate) fail(400, 'تاریخ تحویل فقط برای سفارش آتی قابل تعیین است.');
    const base = scheduleChanged ? require('../business-day').newOrderDueDay(scheduleNow, scheduledAt) : require('../business-day').orderScheduledDay({...order,shippingDueBusinessDay:null}, store.get().meta?.businessDayActivatedAt);
    const priorOverride = order.deliveryDateControlsDue ? order.deliveryDatePreviousShippingDueDay : order.shippingDueBusinessDay;
    const minimum = order.warehouseEntryByDeliveryDay ? require('../business-day').businessDay(scheduleNow) : (priorOverride && priorOverride > base ? priorOverride : base);
    if (deliveryDate && (deliveryDate < minimum || (dateChanged && deliveryDate < require('../business-day').businessDay(scheduleNow)))) fail(400, 'تاریخ تحویل نمی‌تواند قبل از موعد کاری سفارش یا روز کاری جاری باشد.');
    if ((scheduleChanged || dateChanged) && store.get().visits.some(v=>v.orderId===order.id && v.status==='PICKUP_PRESENT')) fail(409, 'پیش از تغییر تاریخ، مراجعهٔ باز باید تعیین تکلیف شود.');
  } else if(require('../pickup-feature').enabled() && mode==='PICKUP' && (!deliveryDate || deliveryDate<today())) fail(400,'تاریخ تحویل معتبر از امروز به بعد الزامی است.');
  let editedItems;
  if (Object.prototype.hasOwnProperty.call(b,'items')) {
    validate.items(b.items);
    const lines=b.items.map(x=>normalizeLine(x));
    editedItems=lines.map(line=>newItem(order.id,line));
  }
  const dispatchPlace = mode === 'PICKUP' && modeChanged ? '' : validate.text(b.dispatchPlace ?? order.dispatchPlace, { field: 'محل ارسال', max: 200, required: modeChanged && mode === 'DELIVERY' });
  const notes = validate.text(b.notes ?? order.notes, { field: 'یادداشت', max: 1000 });
  const before = { items: store.get().orderItems.filter(i=>i.orderId===order.id), scheduledDate: order.scheduledDate, scheduledAt: order.scheduledAt, deliveryDate: order.deliveryDate || null, deliveryMode: order.deliveryMode || '', dispatchPlace: order.dispatchPlace, notes: order.notes };
  Object.assign(order, {
    scheduledDate, scheduledAt, deliveryDate, dispatchPlace, notes, updatedAt: nextStoreEditTime(order),
    ...(scheduleChanged ? {scheduleSetAt:scheduleNow,businessDueDay:require('../business-day').newOrderDueDay(scheduleNow,scheduledAt)} : {}),
    ...(order.deliveryDatePolicy === 2 && order.remoteEntryMode === 'FUTURE' && (dateChanged || (scheduleChanged && deliveryDate)) ? (deliveryDate ? {shippingDueBusinessDay:deliveryDate,deliveryDateControlsDue:true,deliveryDatePreviousShippingDueDay:order.deliveryDateControlsDue ? (order.deliveryDatePreviousShippingDueDay||null) : (order.shippingDueBusinessDay||null)} : order.deliveryDateControlsDue ? {shippingDueBusinessDay:order.deliveryDatePreviousShippingDueDay||null,deliveryDateControlsDue:false,deliveryDatePreviousShippingDueDay:null} : {}) : {}),
    ...(modeChanged ? { deliveryMode: mode, pickupWorkflow: mode === 'PICKUP' ? 1 : null } : {}),
  });
  if (modeChanged && order.status === 'WAREHOUSE_PENDING') {
    const label = mode === 'PICKUP' ? 'تحویل در انبار' : 'ارسال توسط پخش';
    createNotification('warehouse', 'ORDER_DELIVERY_MODE_CHANGED', 'order', order.id, `روش تحویل سفارش ${order.orderNo || '—'} به ${label} تغییر کرد.`);
    createNotification('dispatch', 'ORDER_DELIVERY_MODE_CHANGED', 'order', order.id, `روش تحویل سفارش ${order.orderNo || '—'} به ${label} تغییر کرد.`);
  }
  if(editedItems){const db=store.get();db.orderItems=db.orderItems.filter(i=>i.orderId!==order.id);db.orderItems.push(...editedItems);}
  const afterDue = require('../shipping-deadline').dueDay(order,store.get().meta?.businessDayActivatedAt);
  if(beforeDue!==afterDue) createNotification('warehouse','ORDER_SHIPPING_DAY_CHANGED','order',order.id,`موعد کاری سفارش ${order.orderNo||'—'} تغییر کرد.`);
  store.audit(ctx.user, 'UPDATE_REMOTE_ORDER', 'order', order.id, { before, beforeDue, afterDue, after: { items:store.get().orderItems.filter(i=>i.orderId===order.id),scheduledDate, scheduledAt, deliveryDate, deliveryMode: order.deliveryMode || '', dispatchPlace: order.dispatchPlace, notes: order.notes } }, ctx);
  store.save();
  return { status: 200, body: { order: enrichOrder(order) } };
}));

route('POST', '/api/orders/:id/cancel-remote', { roles: ['sales'] }, (ctx) => withPickupOrderLock(ctx, () => {
  const db = store.get();
  const order = findOrder(ctx.params.id);
  if (order.orderType !== 'REMOTE') fail(404, 'سفارش غیرحضوری یافت نشد.');
  require('../customer-order-additions').assertNoPending(order);
  if (!['SCHEDULED_REMOTE', 'WAREHOUSE_PENDING', 'WAREHOUSE_PREPARING', 'RETURNED_TO_SALES'].includes(order.status)) fail(409, 'این سفارش در وضعیت قابل لغو نیست؛ وضعیت تحویل و تسویه را بررسی کنید.');
  const wasInWarehouse = ['WAREHOUSE_PENDING','WAREHOUSE_PREPARING'].includes(order.status);
  if (wasInWarehouse && ctx.body.confirmedNoGoods !== true) fail(400, 'برای لغو، ابتدا تأیید کنید هیچ کالایی تحویل نشده است.');
  // Preparation drafts and transport assignments are not handovers. Historical
  // delivery, documents, open visits, or payments must never be silently erased.
  const items = db.orderItems.filter(i=>i.orderId===order.id);
  require('../last-item-cancellation')(ctx.body, order, items);
  if (order.visitId || db.visits.some(v=>v.orderId===order.id && v.status==='PICKUP_PRESENT') || order.pickupCancellation || order.pickupHandover || order.warehouseCompletedAt || order.warehouseDocumentNo || order.warehouseHandover || order.transportInvoice || order.transportDeparture || order.dispatch || Object.keys(order.transportHandovers||{}).length || order.payment || db.payments.some(p=>p.orderId===order.id) || items.some(i=>i.itemStatus==='DELIVERED'||i.warehouseStatus==='DELIVERED'||(i.deliveredKg!=null&&(!Number.isFinite(Number(i.deliveredKg))||Number(i.deliveredKg)!==0))) || db.audit.some(a=>a.entityType==='order'&&a.entityId===order.id&&(['WAREHOUSE_PHYSICAL_HANDOVER','PICKUP_PHYSICAL_HANDOVER','TRANSPORT_WAREHOUSE_HANDOVER'].includes(a.action)||(a.action==='WAREHOUSE_FINALIZE'&&!require('../no-goods-audit')(order,a)))))
    fail(409, 'سفارش سابقه مراجعه، تحویل یا سند مالی دارد؛ لغو مستقیم مجاز نیست و باید از مسیر مربوط بررسی شود.');
  const cancelReason = validate.text(ctx.body.reason || 'لغو توسط فروش', { field: 'دلیل لغو', max: 300 });
  order.status = 'CANCELLED';
  if (order.deposit?.status === 'RECEIVED') order.deposit = { ...order.deposit, status: Number(order.deposit.amount) > Number(order.deposit.refundedAmount || 0) ? 'REFUND_REQUIRED' : 'REFUNDED' };
  order.cancelReason = cancelReason;
  order.cancelledAt = store.nowIso(); order.cancelledBy = ctx.user.id;
  order.updatedAt = order.cancelledAt;
  if (wasInWarehouse) createNotification('warehouse', 'REMOTE_ORDER_CANCELLED', 'order', order.id, `سفارش غیرحضوری ${order.orderNo} توسط فروش لغو شد؛ آماده‌سازی متوقف شود.`);
  if (Object.keys(order.transportAssignments||{}).length) createNotification('dispatch', 'REMOTE_ORDER_CANCELLED', 'order', order.id, `سفارش غیرحضوری ${order.orderNo} توسط فروش لغو شد؛ تخصیص آن پیگیری نشود.`);
  db.orderItems.filter((i) => i.orderId === order.id && ACTIVE(i)).forEach((i) => { i.itemStatus = 'CANCELLED'; i.finalAmount = 0; });
  store.audit(ctx.user, 'CANCEL_REMOTE_ORDER', 'order', order.id, { reason: order.cancelReason, deposit: order.deposit || null }, ctx);
  store.save();
  return { status: 200, body: { order: enrichOrder(order) } };
}));

// لغو سفارش وجه را جابه‌جا نمی‌کند؛ فروش پس از استرداد دستی، آن را با ثبت سابقه تأیید می‌کند.
route('GET', '/api/deposit-refunds', { roles: ['sales', 'admin'] }, () => {
  const orders = store.get().orders.filter(o => o.orderType === 'REMOTE' && o.status === 'CANCELLED' && o.deposit?.status === 'REFUND_REQUIRED').map(enrichOrder);
  return { status: 200, body: { orders } };
});
route('POST', '/api/orders/:id/deposit-refund', { roles: ['sales', 'admin'], idempotent: true }, (ctx) => withPickupOrderLock(ctx, () => {
  const order = findOrder(ctx.params.id);
  if (order.orderType !== 'REMOTE' || order.status !== 'CANCELLED' || order.deposit?.status !== 'REFUND_REQUIRED') fail(409, 'این سفارش بیعانه در انتظار استرداد ندارد.');
  const reference = validate.text(ctx.body.reference || '', { field: 'توضیح یا شماره پیگیری استرداد', max: 250, required: true });
  const refundAmount = Number(order.deposit.amount) - Number(order.deposit.refundedAmount || 0);
  const refund = { amount: refundAmount, reference, at: store.nowIso(), by: ctx.user.id };
  order.deposit = { ...order.deposit, status: 'REFUNDED', refundedAmount: Number(order.deposit.amount), refunds: [...(order.deposit.refunds || []), refund], refundReference: reference, refundedAt: refund.at, refundedBy: ctx.user.id };
  order.updatedAt = store.nowIso();
  store.audit(ctx.user, 'DEPOSIT_REFUNDED_MANUALLY', 'order', order.id, { deposit: order.deposit }, ctx);
  store.save();
  return { status: 200, body: { order: enrichOrder(order) } };
}));

// ثبت استرداد اضافه‌پرداخت فقط بعد از انتقال وجه توسط فروش انجام می‌شود.
route('POST', '/api/orders/:id/deposit-partial-refund', { roles: ['sales', 'admin'], idempotent: true }, (ctx) => withPickupOrderLock(ctx, () => {
  const order = findOrder(ctx.params.id);
  if (order.orderType !== 'REMOTE' || order.status !== 'SETTLEMENT_PENDING' || order.dispatch || order.deposit?.status !== 'RECEIVED') fail(409, 'ثبت استرداد بیعانه برای این سفارش مجاز نیست.');
  const alreadyRefunded = Number(order.deposit.refundedAmount || 0);
  if (ctx.body.expectedRefundedAmount !== alreadyRefunded) fail(409, 'اطلاعات استرداد تغییر کرده است؛ سفارش را دوباره باز و بررسی کنید.');
  const remaining = Number(order.deposit.amount) - alreadyRefunded;
  const amount = validate.number(ctx.body.amount, { field: 'مبلغ استرداد', min: 1, max: remaining });
  if (!Number.isSafeInteger(amount)) fail(400, 'مبلغ استرداد باید تعداد صحیح ریال باشد.');
  const reference = validate.text(ctx.body.reference, { field: 'توضیح یا شماره پیگیری استرداد', max: 250, required: true });
  const refund = { amount, reference, at: store.nowIso(), by: ctx.user.id };
  order.deposit = { ...order.deposit, refundedAmount: Number(order.deposit.refundedAmount || 0) + amount, refunds: [...(order.deposit.refunds || []), refund] };
  order.updatedAt = store.nowIso();
  store.audit(ctx.user, 'DEPOSIT_PARTIAL_REFUND_MANUALLY', 'order', order.id, { refund, remaining: remaining - amount }, ctx);
  store.save();
  return { status: 200, body: { order: enrichOrder(order) } };
}));

// Change only the physical delivery business day.  Do not alter activation
// timestamps, warehouse weights or immutable documents already handed over.
route('PUT','/api/orders/:id/shipping-day',{roles:['sales','admin']},ctx=>withWarehouseWrite(ctx,()=>{
 const db=store.get(),order=findOrder(ctx.params.id),deadline=require('../shipping-deadline');
 if(!deadline.canChange(order,db.audit))fail(409,'تغییر موعد فقط پیش از نخستین تحویل فیزیکی سفارش مجاز است.');
 if(order.orderType==='REMOTE'&&order.deliveryMode==='PICKUP'&&db.visits.some(v=>v.orderId===order.id&&v.status==='PICKUP_PRESENT'))fail(409,'پیش از تغییر موعد، مراجعهٔ باز تحویل‌گیرنده باید تعیین تکلیف شود.');
 const before=deadline.dueDay(order,db.meta?.businessDayActivatedAt);
 if(!Object.hasOwn(ctx.body,'expectedDueDay')||ctx.body.expectedDueDay!==before)fail(409,'موعد سفارش تغییر کرده است؛ سفارش را دوباره باز کنید.');
 const day=validate.digitsToAscii(ctx.body.businessDay||'').trim();
 if(!validate.localDateTime(day+'T12:00'))fail(400,'تاریخ معتبر نیست.');
 if(day<require('../business-day').businessDay(new Date()))fail(400,'تاریخ نمی‌تواند قبل از روز کاری جاری باشد.');
 if(order.warehouseEntryByDeliveryDay && order.status!=='SCHEDULED_REMOTE' && day!==require('../business-day').businessDay(new Date()))fail(409,'سفارش وارد انبار شده است؛ انتقال به روز کاری دیگر نیازمند بررسی انبار است.');
 if(day===before)fail(409,'موعد جدید با موعد فعلی یکسان است.');
 const reason=validate.text(ctx.body.reason,{field:'علت تغییر موعد',max:300,required:true}),now=store.nowIso();
 const previousDeliveryDate=order.deliveryDate || null;
 if(order.deliveryDatePolicy===2 && order.remoteEntryMode==='FUTURE' && previousDeliveryDate){
  const base=require('../business-day').orderScheduledDay({...order,shippingDueBusinessDay:null},db.meta?.businessDayActivatedAt);
  if(!order.warehouseEntryByDeliveryDay && base && day<base)fail(400,'موعد و تاریخ تحویل نمی‌توانند قبل از روز کاری ورود به انبار باشند.');
  if(order.warehouseEntryByDeliveryDay && order.status==='SCHEDULED_REMOTE')Object.assign(order,{scheduledDate:day,scheduledAt:day+'T08:00',scheduleSetAt:now,businessDueDay:day});
  order.deliveryDate=day;order.deliveryDateControlsDue=true;order.deliveryDatePreviousShippingDueDay=null;
 }
 order.shippingDueBusinessDay=day;order.updatedAt=now;
 if(order.orderType==='REMOTE'&&order.deliveryMode==='PICKUP'&&!order.warehouseCompletedAt)order.pickupWorkflow=1;
 store.audit(ctx.user,'ORDER_SHIPPING_DAY_CHANGED','order',order.id,{before,after:day,reason,...(previousDeliveryDate!==(order.deliveryDate||null)?{deliveryDateBefore:previousDeliveryDate,deliveryDateAfter:order.deliveryDate||null}: {})},ctx);
 createNotification('warehouse','ORDER_SHIPPING_DAY_CHANGED','order',order.id,`روز کاری تحویل سفارش ${order.orderNo||'—'} تغییر کرد.`);
 notifyStore(order,'ORDER_SHIPPING_DAY_CHANGED',`روز کاری تحویل سفارش ${order.orderNo||'—'} توسط فروش تغییر کرد.`);
 store.save();return {body:{order:enrichOrder(order)}};
}));

// Cancel one unissued order line under the same write lock as warehouse drafts
// and finalization. No delivered document, payment or physical handover is
// rewritten by this endpoint; later-stage corrections require a separate flow.
route('POST','/api/orders/:id/items/:itemId/cancel-before-document',{roles:['sales','admin'],idempotent:true},ctx=>withWarehouseWrite(ctx,()=>{
 const db=store.get(),order=findOrder(ctx.params.id),item=db.orderItems.find(i=>i.orderId===order.id&&i.id===ctx.params.itemId&&ACTIVE(i));
 if(!item)fail(404,'ردیف فعال سفارش یافت نشد.');
 if(!['STORE_PENDING_SALES','SCHEDULED_REMOTE','WAREHOUSE_PENDING','WAREHOUSE_PREPARING','RETURNED_TO_SALES','RETURNED_TO_STORE'].includes(order.status))fail(409,'در وضعیت فعلی لغو پیش از صدور سند مجاز نیست.');
 if(!Object.hasOwn(ctx.body||{},'expectedUpdatedAt')||ctx.body.expectedUpdatedAt!==order.updatedAt)fail(409,'سفارش تغییر کرده است؛ دوباره آن را باز کنید.');
 if(db.orderItems.filter(i=>i.orderId===order.id&&ACTIVE(i)).length<=1)fail(409,'این آخرین قلم فعال است؛ از مسیر لغو کل سفارش استفاده کنید.');
 const finalized=order.pickupCancellation||order.cancellation||order.warehouseCompletedAt||order.warehouseDocumentNo||Object.keys(order.storeWarehouseDocumentNos||{}).length||order.storeRunOps?.r1Shipment||order.storeRunOps?.r2Shipment||order.storeRunOps?.finalizedAt||order.pickupHandover||order.warehouseHandover||Object.keys(order.transportHandovers||{}).length||Object.keys(order.transportStoreTrips||{}).length||order.transportInvoice||order.transportDeparture||order.dispatch||(order.dispatches||[]).length||order.payment||db.payments.some(p=>p.orderId===order.id)||db.audit.some(a=>a.entityType==='order'&&a.entityId===order.id&&(['WAREHOUSE_PHYSICAL_HANDOVER','PICKUP_PHYSICAL_HANDOVER','TRANSPORT_WAREHOUSE_HANDOVER'].includes(a.action)||(a.action==='WAREHOUSE_FINALIZE'&&!require('../no-goods-audit')(order,a))));
 if(finalized)fail(409,'برای سفارش سند یا سابقهٔ تحویل/تسویه وجود دارد؛ از مسیر بررسی سند استفاده کنید.');
 if(db.orderItems.some(i=>i.orderId===order.id&&(i.sentRun1||i.sentRun2||i.itemStatus==='DELIVERED'||i.warehouseStatus==='DELIVERED'||(order.orderType!=='STORE'&&i.deliveredKg!=null&&(!Number.isFinite(Number(i.deliveredKg))||Number(i.deliveredKg)!==0)))))fail(409,'برای این سفارش سابقه یا وضعیت تحویل ثبت شده و لغو مستقیم مجاز نیست.');
 require('../customer-order-additions').assertNoPending(order);if(order.orderType==='STORE')require('../store-order-additions').assertNoPending(order);
 if((order.storeCancellationRequests||[]).some(r=>r.status==='PENDING'))fail(409,'ابتدا درخواست لغو کل سفارش تعیین تکلیف شود.');
 if((order.storeWeightCorrections||[]).some(r=>['PENDING_SALES','PENDING_WAREHOUSE','PENDING_SALES_FINAL','PENDING_MANAGER'].includes(r.status))||(order.documentEdits||[]).some(r=>['PENDING_WAREHOUSE','PENDING_SALES_REVIEW'].includes(r.status)))fail(409,'ابتدا درخواست اصلاح باز این سفارش تعیین تکلیف شود.');
 const reason=validate.text(ctx.body?.reason||'',{field:'دلیل لغو ردیف',max:300,required:true}),now=nextStoreEditTime(order),before=JSON.parse(JSON.stringify(item));
 const draft=order.warehouseWeightDraft;if(draft){if(!Number.isSafeInteger(draft.revision)||draft.revision<0||!Array.isArray(draft.items))fail(409,'پیش‌نویس انبار نامعتبر است؛ بررسی مدیر لازم است.');order.warehouseWeightDraft={...draft,revision:draft.revision+1,items:draft.items.filter(row=>row.itemId!==item.id),savedAt:now};}
 Object.assign(item,{itemStatus:'CANCELLED',deletedAt:now,deletedBy:ctx.user.id,returnReason:reason,finalAmount:0});order.updatedAt=now;
 store.audit(ctx.user,'ORDER_ITEM_CANCELLED_BEFORE_DOCUMENT','order_item',item.id,{orderId:order.id,reason,before,draftRevision:order.warehouseWeightDraft?.revision??null},ctx);
 if(['WAREHOUSE_PENDING','WAREHOUSE_PREPARING'].includes(order.status))createNotification('warehouse','ORDER_UPDATED','order',order.id,`یک ردیف سفارش ${order.orderNo||'—'} پیش از صدور سند توسط فروش لغو شد.`);
 notifyStore(order,'STORE_ORDER_UPDATE',`یک ردیف سفارش ${order.orderNo||'—'} توسط فروش لغو شد.`);store.save();return {body:{order:enrichOrder(order)}};
}));

// Sales may amend an order until warehouse accepts it. Keep item identities and
// cancelled rows so earlier activity is still attributable to the same order.
route('PUT','/api/orders/:id/pre-warehouse-edit',{roles:['sales']},ctx=>withWarehouseWrite(ctx,()=>{
 const db=store.get(),order=findOrder(ctx.params.id),body=ctx.body;
 if(!['WAREHOUSE_PENDING','SCHEDULED_REMOTE'].includes(order.status)||order.warehouseAcceptedAt||order.warehousePreparationStartedAt||order.warehouseCompletedAt||order.pickupHandover||order.warehouseHandover||Object.keys(order.transportHandovers||{}).length||order.storeRunOps?.r1Shipment||order.storeRunOps?.r2Shipment)fail(409,'ویرایش سفارش فقط پیش از تأیید انبار مجاز است.');
 if(!Object.hasOwn(body,'expectedUpdatedAt')||body.expectedUpdatedAt!==order.updatedAt)fail(409,'سفارش تغییر کرده است؛ دوباره آن را باز کنید.');
 require('../customer-order-additions').assertNoPending(order);
 if(order.orderType==='STORE')require('../store-order-additions').assertNoPending(order);
 const active=db.orderItems.filter(i=>i.orderId===order.id&&ACTIVE(i)),byId=new Map(active.map(i=>[i.id,i]));
 const incoming=Array.isArray(body.items)?body.items:[];
 if(!incoming.length||incoming.length>100)fail(400,'تعداد اقلام سفارش معتبر نیست.');
 const seen=new Set();
 const lines=incoming.map(x=>{
  const id=x?.id?String(x.id):null;
  if(id&&(!byId.has(id)||seen.has(id)))fail(400,'یکی از اقلام سفارش معتبر نیست.');
  if(id)seen.add(id);
  return {id,...normalizeLine(x)};
 });
 const notes=Object.hasOwn(body,'notes')?validate.text(body.notes,{field:'یادداشت سفارش',max:1000}):order.notes||'';
 const now=nextStoreEditTime(order),changes=[];
 for(const item of active)if(!seen.has(item.id)){
  const before={productId:item.productId,requestedQty:item.requestedQty,requestedUnit:item.requestedUnit,description:item.description||''};
  Object.assign(item,{itemStatus:'CANCELLED',deletedAt:now,deletedBy:ctx.user.id,returnReason:'حذف توسط فروش پیش از تأیید انبار'});
  store.audit(ctx.user,'DELETE_ORDER_ITEM','order_item',item.id,{orderId:order.id,before},ctx);changes.push(item.id);
 }
 for(const line of lines){
  if(!line.id){const item=newItem(order.id,line);db.orderItems.push(item);store.audit(ctx.user,'ADD_ORDER_ITEM','order_item',item.id,{orderId:order.id,productId:item.productId,requestedQty:item.requestedQty,requestedUnit:item.requestedUnit,description:item.description},ctx);changes.push(item.id);continue;}
  const item=byId.get(line.id),before={productId:item.productId,requestedQty:item.requestedQty,requestedUnit:item.requestedUnit,description:item.description||''},after={productId:line.productId,requestedQty:line.requestedQty,requestedUnit:line.requestedUnit,description:line.description};
  if(JSON.stringify(before)!==JSON.stringify(after)){Object.assign(item,after);store.audit(ctx.user,'UPDATE_ORDER_ITEM','order_item',item.id,{orderId:order.id,before,after},ctx);changes.push(item.id);}
 }
 const previousNotes=order.notes||'';order.notes=notes;order.updatedAt=now;
 store.audit(ctx.user,'SALES_EDIT_BEFORE_WAREHOUSE','order',order.id,{itemIds:changes,notesBefore:previousNotes,notesAfter:notes},ctx);
 if(order.status==='WAREHOUSE_PENDING')createNotification('warehouse','ORDER_UPDATED','order',order.id,`سفارش ${order.orderNo||'—'} پیش از تأیید انبار توسط فروش ویرایش شد.`);
 notifyStore(order,'ORDER_UPDATED',`سفارش ${order.orderNo||'—'} توسط فروش ویرایش شد.`);
 store.save();return {body:{order:enrichOrder(order)}};
}));

// ---------- سفارش حضوری ----------
route('POST', '/api/orders', { roles: ['sales'], idempotent: true }, (ctx) => {
  const db = store.get();
  const b = ctx.body;
  const visit = db.visits.find((v) => v.id === String(b.visitId || ''));
  if (!visit) fail(404, 'ورودی یافت نشد.');
  if (visit.status !== 'WAITING_SALES') fail(409, 'این مراجعه دیگر در صف ثبت سفارش فروش نیست.');
  validate.items(b.items);
  const lines = b.items.map((x) => normalizeLine(x));
  const newDelivery=newDeliveryFields(b,'ONSITE',null);
  const order = newOrder({
    ...newDelivery, visitId: visit.id, customerId: visit.customerId, orderType: 'ONSITE', source: 'SALES_COUNTER', scheduledDate: null,
    status: 'WAREHOUSE_PENDING', notes: validate.text(b.notes, { field: 'یادداشت', max: 1000 }), createdBy: ctx.user.id, createdByName: ctx.user.fullName || ctx.user.username || '',
  });
  db.orders.push(order);
  lines.forEach((l) => db.orderItems.push(newItem(order.id, l)));
  visit.status = 'ORDERED';
  createNotification('warehouse', 'NEW_ORDER', 'order', order.id, `سفارش جدید ${order.orderNo} برای انبار ارسال شد.`);
  notifyTransportReady(order);
  store.audit(ctx.user, 'CREATE_ORDER', 'order', order.id, { visitId: visit.id, orderNo: order.orderNo, itemCount: lines.length, items:lines.map(line=>({productId:line.productId,productName:getProduct(line.productId)?.name||'—',requestedQty:line.requestedQty,requestedUnit:line.requestedUnit,description:line.description||''})) }, ctx);
  store.save();
  return { status: 201, body: { order: enrichOrder(order) } };
});

// فهرست سفارش‌ها با جستجو و صفحه‌بندی در Backend
route('GET', '/api/orders', { roles: ['admin', 'gate', 'sales', 'warehouse'] }, (ctx) => {
  activateDueRemoteOrders();
  const db = store.get();
  const role = normalizeRole(ctx.user.roleCode);
  const status = ctx.query.get('status');
  const q = String(ctx.query.get('q') || '').trim().toLowerCase().slice(0, 80);
  const {queryOrders,pagination} = require('../order-search');
  const {limit,offset} = pagination(ctx.query);
  const warehouseRegular=ctx.query.get('scope')==='warehouse-regular' && ['warehouse','admin'].includes(role);
  const pendingCustomerAdditions=warehouseRegular&&ctx.query.get('pendingCustomerAdditions')==='1';
  const page = queryOrders({role,status,q,limit,offset,warehouseRegular,pendingCustomerAdditions,includeRevision:warehouseRegular});
  if(warehouseRegular&&ctx.query.get('revision')&&ctx.query.get('revision')!==page.revision)fail(409,'فهرست تغییر کرده است؛ دوباره آن را دریافت کنید.');
  const total = page.total, selected = page.orders;
  const readIndex = orderReadIndex(selected);
  const legacyReturns = new Map();
  if (selected.some(o => o.status === 'RETURNED_TO_SALES' && !o.warehouseReturn)) {
    for (const e of db.audit) if (e.action === 'RETURN_TO_SALES' && e.entityType === 'order' && e.details?.reason) legacyReturns.set(e.entityId, e);
  }
  return { status: 200, body: { orders: selected.map(o => role==='gate'?require('../gate-order-view')(enrichOrder(o,legacyReturns,readIndex),db):enrichOrder(o, legacyReturns, readIndex)), total, limit, offset, ...(warehouseRegular?{revision:page.revision}:{}) } };
});

// One ordered gate queue joins three existing workflows. Active pickup orders
// are excluded from the regular queue even when they are not yet ready to exit.
route('GET','/api/gate/exit-page',{roles:['gate','admin']},ctx=>{
  activateDueRemoteOrders();
  const db=store.get(),sql=store.sql,repo=require('../sql-repos');
  const {limit,offset}=require('../order-search').pagination(ctx.query,100,10);
  const pickupEnabled=require('../pickup-feature').enabled();
  const visits=pickupEnabled?new Map(db.visits.filter(v=>v.status==='PICKUP_PRESENT').map(v=>[v.id,v])):null;
  const active=pickupEnabled?db.orders.filter(o=>o.orderType==='REMOTE'&&o.deliveryMode==='PICKUP'&&o.visitId).map(order=>({order,visit:visits.get(order.visitId)})).filter(x=>x.visit&&x.visit.orderId===x.order.id):[];
  const activeIds=new Set(active.map(x=>x.order.id)),ordersById=new Map(db.orders.map(o=>[o.id,o]));
  const regular=sql.all("SELECT id FROM orders WHERE status='SETTLED' AND COALESCE(json_extract(payload,'$.dispatch'),0)=0 ORDER BY rowid DESC").filter(r=>!activeIds.has(r.id)&&!ordersById.get(r.id)?.customerExit).filter(r=>require('../gate-release').ready(ordersById.get(r.id),db)).map(r=>({kind:'regular',id:r.id}));
  const pickups=active.filter(({order})=>order.pickupCancellation?.status==='EXIT_APPROVED'||(order.status==='SETTLED'&&order.pickupHandover&&require('../gate-release').ready(order,db))).map(x=>({kind:'pickup',id:x.order.id,...x}));
  const cancelled=sql.all("SELECT id FROM visits WHERE status='CANCELLED_EXIT_PENDING' ORDER BY rowid DESC").map(r=>({kind:'cancelled',id:r.id}));
  const customerExits=db.orders.filter(o=>require('../sales-exit').customerPending(o,db)).map(o=>({kind:'customer',id:o.id,order:o}));
  let rows=[...regular,...pickups,...cancelled,...customerExits];
  const id=ctx.query.get('id');if(id)rows=rows.filter(r=>r.id===id);
  const revision=require('node:crypto').createHash('sha256').update(JSON.stringify(rows.map(r=>[r.kind,r.id]))).digest('hex');
  if(ctx.query.get('revision')&&ctx.query.get('revision')!==revision)fail(409,'فهرست تغییر کرده است؛ دوباره آن را دریافت کنید.');
  const selected=rows.slice(offset,offset+limit),orderById=new Map(),orderByVisit=new Map();
  const cancelledVisits=new Map(),wantedOrderIds=new Set(),wantedVisitIds=new Set();
  for(const row of selected){
    if(row.kind==='regular')wantedOrderIds.add(row.id);
    else if(row.kind==='cancelled'){const visit=repo.repos.visits.find(row.id);cancelledVisits.set(row.id,visit);wantedVisitIds.add(visit.id);if(visit.orderId)wantedOrderIds.add(visit.orderId);}
  }
  // Keep only references needed by this page. For linked visits preserve the
  // original latest-created tie behaviour and direct-order precedence.
  for(const order of db.orders){
    if(wantedOrderIds.has(order.id))orderById.set(order.id,order);
    if(order.visitId&&wantedVisitIds.has(order.visitId)){const previous=orderByVisit.get(order.visitId);if(!previous||String(order.createdAt||'')>String(previous.createdAt||''))orderByVisit.set(order.visitId,order);}
  }
  for(const r of selected)if(r.kind==='regular')r.order=orderById.get(r.id);
  const index=orderReadIndex(selected.filter(r=>r.kind==='regular').map(r=>r.order));
  const customerIds=new Set(selected.filter(r=>r.kind==='pickup').map(r=>r.order.customerId)),customers=new Map();
  if(customerIds.size)for(const customer of db.customers)if(customerIds.has(customer.id))customers.set(customer.id,customer);
  const project=r=>{
    if(r.kind==='regular')return {kind:r.kind,value:require('../gate-order-view')(enrichOrder(r.order,undefined,index),db)};
    if(r.kind==='pickup')return {kind:r.kind,value:require('../pickup-active-view').pickupActiveView(db,r.order,r.visit,customers)};
    if(r.kind==='customer'){const v=db.visits.find(v=>v.id===r.order.customerExit.visitId),c=db.customers.find(c=>c.id===v?.customerId);return {kind:r.kind,value:{id:r.order.id,orderNo:r.order.orderNo||'—',customerName:c?.name||'—',phone:c?.phone||'',plate:v?.plate||'',visitId:v?.id,scheduledBusinessDay:require('../business-day').orderScheduledDay(r.order,db.meta?.businessDayActivatedAt)}};}
    const v=cancelledVisits.get(r.id),o=(v.orderId&&orderById.get(v.orderId))||orderByVisit.get(v.id);
    return {kind:r.kind,value:{...v,createdBusinessDay:require('../business-day').eventDay(v.createdAt,db.meta?.businessDayActivatedAt),customer:repo.lookups.customerOf(v.customerId),order:o?{id:o.id,orderNo:o.orderNo||'—',status:o.status,createdAt:o.createdAt,scheduledAt:o.scheduledAt||null,scheduledBusinessDay:require('../business-day').orderScheduledDay(o,db.meta?.businessDayActivatedAt),gateExitAvailable:isGateExitAvailable(o)}:null}};
  };
  return {body:{rows:selected.map(project),total:rows.length,offset,limit,revision}};
});

// Warehouse store queues use the same row order as /api/orders, but select
// and enrich only the requested page. No day cutoff applies to open work.
route('GET','/api/warehouse/store-queue',{roles:['admin','warehouse']},ctx=>{
  const kind=ctx.query.get('kind')||'incoming';
  if(!['incoming','preparing','additions'].includes(kind))fail(400,'نوع صف انبار معتبر نیست.');
  const {limit,offset}=require('../order-search').pagination(ctx.query,200,10);
  const sql=store.sql;
  // Match JavaScript truthiness for legacy finalizedAt values, not just NULL.
  const finalizedType="json_type(o.payload,'$.storeRunOps.finalizedAt')",finalizedValue="json_extract(o.payload,'$.storeRunOps.finalizedAt')";
  const finalized=`(CASE WHEN ${finalizedType} IN ('object','array','true') THEN 1 WHEN ${finalizedType}='text' THEN ${finalizedValue}<>'' WHEN ${finalizedType} IN ('integer','real') THEN ${finalizedValue}<>0 ELSE 0 END)`;
  const active=`o.order_type='STORE' AND (o.status='WAREHOUSE_PENDING' OR (o.status='WAREHOUSE_PREPARING' AND NOT ${finalized}))`;
  const additions="EXISTS (SELECT 1 FROM json_each(CASE WHEN json_type(o.payload,'$.storeAdditionRequests')='array' THEN json_extract(o.payload,'$.storeAdditionRequests') ELSE '[]' END) r WHERE CASE WHEN r.type='object' THEN json_extract(r.value,'$.status') END='PENDING_WAREHOUSE')";
  const where=active+(kind==='incoming'?" AND o.status='WAREHOUSE_PENDING'":kind==='preparing'?" AND o.status='WAREHOUSE_PREPARING'":` AND ${additions}`);
  const orderBy=kind==='additions'?"CASE WHEN o.status='WAREHOUSE_PENDING' THEN 0 ELSE 1 END, o.rowid DESC":"o.rowid DESC";
  const grouped=sql.all(`SELECT o.status,COUNT(*) AS n FROM orders o WHERE ${active} GROUP BY o.status`);
  const countOf=status=>Number(grouped.find(r=>r.status===status)?.n||0);
  const counts={incoming:countOf('WAREHOUSE_PENDING'),preparing:countOf('WAREHOUSE_PREPARING')};
  const ids=sql.all(`SELECT o.id FROM orders o WHERE ${where} ORDER BY ${orderBy}`).map(r=>r.id);
  const revision=require('node:crypto').createHash('sha256').update(JSON.stringify([kind,ids])).digest('hex');
  if(ctx.query.get('revision')&&ctx.query.get('revision')!==revision)fail(409,'فهرست تغییر کرده است؛ دوباره آن را دریافت کنید.');
  const selected=sql.all(`SELECT o.payload FROM orders o WHERE ${where} ORDER BY ${orderBy} LIMIT ? OFFSET ?`,[limit,offset]).map(r=>JSON.parse(r.payload)),index=orderReadIndex(selected);
  return {body:{orders:selected.map(o=>enrichOrder(o,undefined,index)),total:ids.length,offset,limit,revision,counts}};
});

route('GET', '/api/orders/:id', { roles: ['admin', 'gate', 'sales', 'warehouse', 'driver'] }, (ctx) => {
  const order = findOrder(ctx.params.id);
  const role = normalizeRole(ctx.user.roleCode);
  // v37.27.0 — راننده فقط جزئیات محموله‌ای را می‌بیند که به خودش واگذار شده است؛
  // پاسخ محدود به همان سرویس است (بدون پرداخت‌ها، بدون خدمه‌برهای دیگر، بدون دادهٔ امضا).
  if (role === 'driver') {
    const dispatchLib = require('../dispatch');
    if (!ctx.user.driverId) fail(403, 'این حساب به هیچ راننده‌ای متصل نیست.', 'FORBIDDEN');
    const views = dispatchLib.dispatchViews(order).filter((v) => v.dispatch && v.dispatch.driverId === ctx.user.driverId);
    if (!views.length) fail(403, 'این سفارش در فهرست تحویل شما نیست.', 'FORBIDDEN');
    const runQ = Number(ctx.query.get('run')) || null;
    const view = views.find((v) => (v.dispatch.run || null) === runQ)
      || views.find((v) => dispatchLib.OPEN_STATUSES.includes(v.dispatch.status))
      || views[views.length - 1];
    const scoped = dispatchLib.publicOrder({ ...order, dispatch: view.dispatch });
    const { payments, payment, visit, dispatchRuns, storeRun, ...rest } = scoped; // eslint-disable-line no-unused-vars
    rest.storeRunOps = order.storeRunOps || {};
    return { status: 200, body: { order: rest } };
  }
  if (role === 'gate' && (!['SETTLED', 'EXITED'].includes(order.status) || order.dispatch || order.customerExit || (order.status==='SETTLED'&&!require('../gate-release').ready(order,store.get())))) fail(403, 'این سفارش از گردش پخش خارج شده و به کارتابل نگهبانی ارجاع نمی‌شود.', 'FORBIDDEN');
  if (role === 'warehouse' && !['WAREHOUSE_PENDING', 'WAREHOUSE_PREPARING'].includes(order.status)) fail(403, 'دسترسی برای این نقش مجاز نیست.', 'FORBIDDEN');
  return { status: 200, body: { order: role==='gate'?require('../gate-order-view')(enrichOrder(order),store.get()):enrichOrder(order) } };
});

route('GET', '/api/warehouse/visit-order-details/:id', { roles: ['warehouse', 'admin'] }, (ctx) => {
  const order = findOrder(ctx.params.id);
  const db = store.get();
  const linkedVisit = (db.visits || []).some(visit => visit.orderId === order.id || visit.id === order.visitId);
  const linkedOrderId = (order.visitId && (db.visits || []).some(visit => visit.id === order.visitId)) || !!linkedVisit;
  // Warehouse history exposes only orders linked to visits, at every stage;
  // the dossier below is warehouse-scoped and contains no financial data.
  if (normalizeRole(ctx.user.roleCode) !== 'admin' && !linkedOrderId)
    fail(404, 'سفارش به سابقهٔ مراجعه پیوند نخورده است.');

  const trips = Object.values(order.transportStoreTrips || {}).filter(trip => !!trip?.departedAt);
  const view = require('../gate-order-view')(
    order.dispatch ? require('../dispatch').publicOrder(order) : enrichOrder(order)
  );
  let records;
  if (trips.length) {
    records = trips.map(trip => ({
      serviceRun: trip.run || null,
      items: (trip.lines || []).map(line => ({
        id: line.itemId || '',
        itemStatus: 'DELIVERED',
        product: { name: line.productName || '—' },
        deliveredKg: line.deliveredKg,
      })),
    }));
  } else {
    const documentItems = order.pickupHandover?.document?.items;
    const items = documentItems
      ? documentItems.map(line => ({
        id: line.itemId || '',
        itemStatus: line.outOfStock ? 'OUT_OF_STOCK' : 'DELIVERED',
        product: { name: line.productName || '—' },
        deliveredKg: line.deliveredKg,
      }))
      : (view.items || []).map(item => ({
        id: item.id || '',
        itemStatus: item.itemStatus,
        product: { name: item.product?.name || '—' },
        deliveredKg: item.deliveredKg,
      }));
    records = [{ serviceRun: view.dispatch?.run || null, items }];
  }

  // v37.50.0 — خروجی قبلی فقط شماره/نوع سفارش و نام مشتری را می‌داد و هیچ‌جا
  // در UI نمایش داده نمی‌شد؛ اکنون پروندهٔ کامل بدون دادهٔ مالی برمی‌گردد.
  const dossier = require('../warehouse-order-dossier')(store.get(), order);
  return {
    status: 200,
    body: {
      order: {
        ...dossier.order,
        id: view.id || order.id,
        orderNo: view.orderNo || '—',
        orderType: view.orderType,
        storeName: view.storeName || null,
        customer: { ...dossier.customer, name: view.customer?.name || dossier.customer.name || '' },
      },
      customer: dossier.customer,
      visit: dossier.visit,
      stages: dossier.stages,
      items: dossier.items,
      events: dossier.events,
      records,
    },
  };
});

route('GET','/api/gate/exit-history',{roles:['gate','admin']},ctx=>{
 const db=store.get(),q=validate.digitsToAscii(String(ctx.query.get('q')||'').trim().toLowerCase()).slice(0,80),id=String(ctx.query.get('id')||'').trim().slice(0,160);
 const rows=db.orders.flatMap(o=>{
   const trips=Object.values(o.transportStoreTrips||{}).filter(t=>t.departedAt);
   if(trips.length)return trips.map(t=>({...require('../gate-order-view')(enrichOrder(o)),id:o.id+':'+t.run,exitedAt:t.departedAt,serviceRun:t.run,items:(t.lines||[]).map(l=>({id:l.itemId,product:{name:l.productName},deliveredKg:l.deliveredKg,itemStatus:'DELIVERED'}))}));
   if(o.status!=='EXITED'&&!o.dispatch?.gateExitAt&&!o.dispatch?.gateFinalExitAt&&!o.transportDeparture)return [];
   const view=require('../gate-order-view')(o.dispatch?require('../dispatch').publicOrder(o):enrichOrder(o));
   const doc=o.pickupHandover?.document;
   if(doc)view.items=(doc.items||[]).map(l=>({id:l.itemId,product:{name:l.productName},deliveredKg:l.deliveredKg,itemStatus:l.outOfStock?'OUT_OF_STOCK':'DELIVERED'}));
   return [view];
 }).filter(o=>(!id||o.id===id||String(o.id||'').startsWith(id+':'))&&(!q||[o.orderNo,o.customer?.name,o.customer?.phone].some(x=>validate.digitsToAscii(String(x||'').toLowerCase()).includes(q)))).sort((a,b)=>String(b.exitedAt||b.dispatch?.gateExitAt||b.updatedAt||'').localeCompare(String(a.exitedAt||a.dispatch?.gateExitAt||a.updatedAt||''))).slice(0,100);
 return {body:{orders:rows}};
});

// ---------- انبار ----------
route('POST', '/api/orders/:id/warehouse/accept', { roles: ['warehouse'], idempotent: true }, (ctx) => withPickupOrderLock(ctx, () => {
  const order = findOrder(ctx.params.id);
  if (order.status !== 'WAREHOUSE_PENDING') fail(409, 'این سفارش در بخش سفارش‌های ورودی نیست.');
  const now = store.nowIso();
  Object.assign(order, { status: 'WAREHOUSE_PREPARING', warehouseAcceptedAt: now, warehouseAcceptedBy: ctx.user.id, warehousePreparationStartedAt: null, warehousePreparationStartedBy: null, updatedAt: now });
  notifyStore(order,'STORE_ORDER_UPDATE',`سفارش ${order.orderNo} در انبار دریافت شد.`);
  store.audit(ctx.user, 'WAREHOUSE_ACCEPT_ORDER', 'order', order.id, { from: 'WAREHOUSE_PENDING', to: 'WAREHOUSE_PREPARING' }, ctx);
  store.save();
  return { status: 200, body: { order: enrichOrder(order) } };
}));

route('POST', '/api/orders/:id/warehouse/start-preparing', { roles: ['warehouse'] }, (ctx) => withPickupOrderLock(ctx, () => {
  const order = findOrder(ctx.params.id);
  if (order.status !== 'WAREHOUSE_PREPARING') fail(409, 'این سفارش ابتدا باید توسط انبار تأیید و وارد آماده‌سازی شود.');
  if (!order.warehousePreparationStartedAt) {
    Object.assign(order, { warehousePreparationStartedAt: store.nowIso(), warehousePreparationStartedBy: ctx.user.id, updatedAt: store.nowIso() });
    notifyStore(order,'STORE_ORDER_UPDATE',`آماده‌سازی سفارش ${order.orderNo} آغاز شد.`);
    store.audit(ctx.user, 'WAREHOUSE_START_PREPARING', 'order', order.id, {}, ctx);
    store.save();
  }
  return { status: 200, body: { order: enrichOrder(order) } };
}));

route('POST', '/api/orders/:id/warehouse/reopen-preparing', { roles: ['sales'] }, (ctx) => withPickupOrderLock(ctx, () => {
  const db = store.get();
  const order = findOrder(ctx.params.id);
  if (order.status !== 'SETTLEMENT_PENDING') fail(409, 'فقط سفارش آماده تسویه می‌تواند به آماده‌سازی انبار برگردد.');
  if((order.postDocumentLineCancellations||[]).length)fail(409,'برای این سند لغو قلم بررسی‌شده ثبت شده است؛ بازگشایی آماده‌سازی مجاز نیست.');
  if (order.dispatch || (order.transportWorkflow===1 && order.transportHandovers?.['0'])) fail(409, 'پس از واگذاری به پخش، بازگشت از این مسیر ممکن نیست.');
  db.orderItems.filter((i) => i.orderId === order.id && ACTIVE(i)).forEach((i) => Object.assign(i, { itemStatus: 'PENDING', deliveredKg: null, unitPrice: null, finalAmount: null, warehouseStatus: null }));
  if (order.storeRunOps?.finalizedAt) {
    if (order.orderType === 'STORE' && !require('../store-order-kind').isPartial(order)) order.storeAdditionClosedAt ||= order.storeRunOps.finalizedAt;
    order.storeRunOps = { ...order.storeRunOps, finalizedAt: null, finalizedBy: null, finalizedByName: null };
  } // v37.35.0 — بازگشت به آماده‌سازی یعنی کار انبار دوباره باز است
  Object.assign(order, { status: 'WAREHOUSE_PREPARING', warehouseReopenedAt: store.nowIso(), warehouseReopenedBy: ctx.user.id, warehousePreparationStartedAt: null, warehousePreparationStartedBy: null, updatedAt: store.nowIso() });
  createNotification('warehouse', 'REOPEN_PREPARING', 'order', order.id, `سفارش ${order.orderNo || '—'} برای بررسی مجدد و آماده‌سازی به انبار برگشت داده شد.`);
  store.audit(ctx.user, 'REOPEN_WAREHOUSE_PREPARING', 'order', order.id, { from: 'SETTLEMENT_PENDING', to: 'WAREHOUSE_PREPARING' }, ctx);
  store.save();
  return { status: 200, body: { order: enrichOrder(order) } };
}));

// Save a replaceable preparation draft without creating delivery, a document or a settlement.
route('POST', '/api/orders/:id/warehouse/draft', { roles: ['warehouse'], idempotent: true }, (ctx) => withWarehouseWrite(ctx, () => {
  const db=store.get(),order=findOrder(ctx.params.id),now=store.nowIso();
  const draft=require('../warehouse-weight-draft').prepare(order,db.orderItems,ctx.body,ctx.user,now);
  order.warehouseWeightDraft=draft;order.updatedAt=now;
  store.audit(ctx.user,'WAREHOUSE_DRAFT_SAVED','order',order.id,{revision:draft.revision,items:draft.items,documentNote:draft.documentNote},ctx);
  store.save();return {status:200,body:{draft}};
}));

// Sales explicitly reviews and repairs the specific legacy zero-delivery state.
route('POST', '/api/orders/:id/recover-no-goods', { roles: ['sales'], idempotent: true }, (ctx) => withWarehouseWrite(ctx, () => {
  if (ctx.body.confirmedNoGoods !== true) fail(400, 'ابتدا نبود تحویل و بررسی وضعیت سفارش را تأیید کنید.');
  const order=findOrder(ctx.params.id);
  require('../warehouse-no-goods').recoverLegacy(order,ctx,store.nowIso());
  return {status:200,body:{order:enrichOrder(order)}};
}));

// ثبت وزن نهایی: همه اقلام فعال باید وزن (یا وضعیت ناموجود) داشته باشند
route('POST', '/api/orders/:id/warehouse', { roles: ['warehouse'], idempotent: true }, (ctx) => withWarehouseWrite(ctx, () => {
  const db = store.get();
  const order = findOrder(ctx.params.id);
  if (order.status !== 'WAREHOUSE_PREPARING') fail(409, 'این سفارش ابتدا باید توسط انبار تأیید و وارد آماده‌سازی شود.');
  require('../customer-order-additions').assertNoPending(order);
  if (order.orderType === 'STORE') fail(409, 'سفارش فروشگاه فقط با عملیات سرویس اول/دوم و «پایان عملیات ارسال امروز» نهایی می‌شود.'); // v37.4.0
  require('../warehouse-weight-draft').checkRevision(order,ctx.body.draftRevision,!!order.warehouseWeightDraft);
  const updates = Array.isArray(ctx.body.items) ? ctx.body.items : [];
  const active = db.orderItems.filter((i) => i.orderId === order.id && ACTIVE(i));
  const byId = new Map(updates.map((x) => [String(x?.itemId), x]));
  const plan = active.map((item) => {
    const x = byId.get(item.id);
    if (!x) fail(400, `وزن قلم «${getProduct(item.productId)?.name || item.productId}» ثبت نشده است.`);
    const note = require('../warehouse-item-note').normalize(x.note);
    if (x.outOfStock) return { item, status: 'OUT_OF_STOCK', kg: 0, note };
    const weighing = require('../warehouse-weighing').weighingsFor(x.weighings);
    const kg = weighing ? weighing.netKg : validate.number(x.deliveredKg, { field: 'وزن تحویلی', min: 0.001, max: validate.MAX_QTY });
    return { item, status: 'DELIVERED', kg, weighings: weighing?.rows || null, note };
  });
  if (!plan.length) fail(409, 'هیچ قلم فعالی برای ثبت وزن وجود ندارد.');
  const sealNumbers=require('../warehouse-seals').fromBody(ctx.body,order.warehouseWeightDraft?.sealNumbers||[]);
  const documentNote=require('../warehouse-weight-draft').documentNote(ctx.body,order.warehouseWeightDraft?.documentNote||'');
  const confirmed=ctx.body.physicalHandoverConfirmed===true;
  const hasGoods=plan.some(p=>p.kg>0);
  if (!hasGoods) {
    require('../warehouse-no-goods').returnUnavailable(order, plan, ctx, store.nowIso());
    return { status: 200, body: { order: enrichOrder(order), handover: null, allUnavailable: true } };
  }
  if(confirmed)require('../shipping-deadline').assertHandoverDay(order,db.meta?.businessDayActivatedAt);
  const assignment=order.transportAssignments?.['0'];
  if(confirmed&&hasGoods&&order.deliveryMode==='DELIVERY'&&(!assignment?.driverId||!assignment?.driverName||!assignment?.vehicleId||!assignment?.vehiclePlate))fail(409,'ابتدا راننده و خودرو را برای تحویل فیزیکی تعیین کنید.');
  const documentNo = require('../warehouse-document-numbers').assignWarehouseDocumentNumber(db, order);
  const now = store.nowIso();
  for (const p of plan) { Object.assign(p.item, { itemStatus: p.status, deliveredKg: p.kg, returnReason: '', warehouseStatus: p.status, warehouseWeighings: p.weighings || null }); require('../warehouse-item-note').record(p.item, p.note, ctx.user, now); } // v37.3.5: نتیجهٔ انبار حتی اگر فروش بعداً قلم را لغو کند حفظ می‌شود
  Object.assign(order, { status: 'SETTLEMENT_PENDING', warehouseCompletedAt: now, warehouseCompletedBy: ctx.user.id, warehouseSealNumbers:sealNumbers, warehouseDocumentNote:documentNote, warehouseWeightDraft:null, updatedAt: now });
  createNotification('sales', 'WAREHOUSE_DONE', 'order', order.id, `وزن نهایی سفارش ${order.orderNo || '—'} ثبت شد و برای تسویه فروش ارسال شد.`);
  store.audit(ctx.user, 'WAREHOUSE_FINALIZE', 'order', order.id, { warehouseDocumentNo: documentNo, sealNumbers, documentNote, items: plan.map((p) => ({ itemId: p.item.id, status: p.status, deliveredKg: p.kg, weighings: p.weighings || null, productName: getProduct(p.item.productId)?.name || '—', requestedQty: p.item.requestedQty, requestedUnit: p.item.requestedUnit, description: p.item.description || '', note: p.note })) }, ctx);
  let handover=null;
  if(confirmed&&hasGoods){
    const doc=warehouseDeliveredDocuments(db).find(d=>d.id===order.id);
    if(!doc)fail(409,'سند تحویل انبار آماده نیست.');
    handover={run:0,handedOverAt:now,handedOverBy:ctx.user.id,physicalHandoverConfirmed:true,signedPaperConfirmed:false,document:JSON.parse(JSON.stringify(doc))};
    if(order.deliveryMode==='DELIVERY'){
      Object.assign(handover,{driverId:assignment.driverId,driverName:assignment.driverName,driverPhone:assignment.driverPhone,vehicleId:assignment.vehicleId,vehicleType:assignment.vehicleType,vehiclePlate:assignment.vehiclePlate});
      order.transportHandovers={...(order.transportHandovers||{}),'0':handover};
      createNotification('dispatch','TRANSPORT_WAREHOUSE_HANDOVER','order',order.id,`تحویل فیزیکی سفارش ${order.orderNo||'—'} به راننده در انبار ثبت شد.`);
      store.audit(ctx.user,'TRANSPORT_WAREHOUSE_HANDOVER','order',order.id,{run:0,warehouseDocumentNo:documentNo,physicalHandoverConfirmed:true,driverId:assignment.driverId},ctx);
    }else{order.warehouseHandover=handover;store.audit(ctx.user,'WAREHOUSE_PHYSICAL_HANDOVER','order',order.id,{warehouseDocumentNo:documentNo,physicalHandoverConfirmed:true},ctx);}
  }
  store.save();
  return { status: 200, body: { order: enrichOrder(order),handover } };
}));

// Read-only warehouse documents. Weight and stock result come from the latest
// finalization audit, not from subsequent sales edits or payment information.
function warehouseDeliveredDocuments(db, { includePendingEdits = false, onlyIds = null } = {}) {
function projectCancelledDocumentLines(order,doc){
 const cancellations=order.postDocumentLineCancellations||[];if(!cancellations.length)return doc;
 const byId=new Map(cancellations.map(row=>[row.itemId,row]));
 const items=(doc.items||[]).map(line=>byId.has(line.itemId)?{...line,deliveredKg:0,cancelledAfterDocument:true,originalDeliveredKg:byId.get(line.itemId).originalDeliveredKg,weighings:null,missingWeighings:true}:line);
 // Subsequent document edits contain only still-active rows. Keep the cancelled
 // row visible from its original snapshot rather than inventing a new delivery.
 for(const row of cancellations)if(!items.some(line=>line.itemId===row.itemId)&&row.originalLine)items.push({...row.originalLine,deliveredKg:0,cancelledAfterDocument:true,originalDeliveredKg:row.originalDeliveredKg,weighings:null,missingWeighings:true});
 return {...doc,items,deliveredKg:+items.reduce((sum,line)=>sum+Number(line.deliveredKg||0),0).toFixed(3),correctedDocument:true};
}
  const lastEvent = new Map();
  for (const e of db.audit) if ((!onlyIds || onlyIds.has(e.entityId)) && e.entityType === 'order' && ['WAREHOUSE_FINALIZE','WAREHOUSE_DOCUMENT_EDITED','REOPEN_WAREHOUSE_PREPARING'].includes(e.action)) lastEvent.set(e.entityId, e);
  const itemsByOrder = new Map();
  for (const item of db.orderItems) { if(onlyIds && !onlyIds.has(item.orderId))continue; const a=itemsByOrder.get(item.orderId)||[]; a.push(item); itemsByOrder.set(item.orderId,a); }
  const customers=new Map(db.customers.map(c=>[c.id,c])), users=new Map(db.users.map(u=>[u.id,u]));
  const documents=[];
  for (const o of db.orders) {
    if (onlyIds && !onlyIds.has(o.id)) continue;
    if (o.orderType === 'STORE' || !o.warehouseCompletedAt) continue;
    if (!includePendingEdits && (o.documentEdits || []).some(edit => edit.status === 'PENDING_WAREHOUSE')) continue;
    const event=lastEvent.get(o.id);
    if (event?.action === 'REOPEN_WAREHOUSE_PREPARING' || ['WAREHOUSE_PENDING','WAREHOUSE_PREPARING','RETURNED_TO_SALES'].includes(o.status)) continue;
    const originals=itemsByOrder.get(o.id)||[], byId=new Map(originals.map(i=>[i.id,i]));
    const recorded=['WAREHOUSE_FINALIZE','WAREHOUSE_DOCUMENT_EDITED'].includes(event?.action) && Array.isArray(event.details?.items) ? event.details.items : null;
    const items=(recorded || originals.filter(i=>['DELIVERED','OUT_OF_STOCK'].includes(i.warehouseStatus||i.itemStatus)).map(i=>({itemId:i.id,status:i.warehouseStatus||i.itemStatus,deliveredKg:i.deliveredKg}))).map(r=>{
      const i=byId.get(r.itemId)||{};
      return { itemId:r.itemId, productId:r.productId || i.productId || '', productName:r.productName || getProduct(i.productId)?.name || '—', requestedQty:r.requestedQty ?? i.requestedQty ?? null, requestedUnit:r.requestedUnit ?? i.requestedUnit ?? '', description:r.description ?? i.description ?? '', warehouseNote:r.note ?? i.warehouseNote ?? '', deliveredKg:Number(r.deliveredKg || 0), weighings:r.weighings || null, outOfStock:r.status==='OUT_OF_STOCK' || (i.warehouseStatus||i.itemStatus)==='OUT_OF_STOCK' };
    }).filter(line=>!line.outOfStock); // قلم ناموجود در سند انبار نمی‌آید
    const c=customers.get(o.customerId), u=users.get(o.warehouseCompletedBy || event?.userId);
    // قلم ناموجود در سند انبار نمایش داده نمی‌شود؛ سند ذخیره‌شده هم هنگام خواندن پالایش می‌شود.
    const recordedById=new Map((recorded||[]).map(line=>[line.itemId,line]));
    const enrichSavedDocument=saved=>({...saved,notes:saved.notes??o.notes??'',items:(saved.items||[]).map(line=>{const item=byId.get(line.itemId),snapshot=recordedById.get(line.itemId);return {...line,itemId:line.itemId||item?.id||'',productId:line.productId||item?.productId||'',description:line.description??snapshot?.description??item?.description??'',warehouseNote:line.warehouseNote??snapshot?.note??item?.warehouseNote??''};}).filter(line=>!line.outOfStock)});
    const currentDocument=saved=>{
      const doc=enrichSavedDocument(saved);
      if(Array.isArray(o.warehouseDocumentCorrection)){
        const corrected=new Map(o.warehouseDocumentCorrection.map(line=>[line.itemId,line]));
        doc.items=doc.items.map(line=>corrected.has(line.itemId)?{...line,...corrected.get(line.itemId)}:line);
        doc.deliveredKg=+doc.items.reduce((sum,line)=>sum+Number(line.deliveredKg||0),0).toFixed(3);
        doc.correctedDocument=true;
      }
      return doc;
    };
    if(o.pickupHandover?.document){documents.push(projectCancelledDocumentLines(o,{...currentDocument(o.pickupHandover.document),status:o.status,createdAt:o.createdAt||o.pickupHandover.document.createdAt,scheduledAt:o.scheduledAt||null,scheduledBusinessDay:require('../business-day').orderScheduledDay(o,db.meta?.businessDayActivatedAt)}));continue;}
    const handover=o.transportHandovers?.['0'],assignment=o.transportAssignments?.['0']||{};
    if(o.transportWorkflow===1 && handover?.document){
      const saved=currentDocument(handover.document);
      documents.push(projectCancelledDocumentLines(o,{...saved,createdAt:o.createdAt||saved.createdAt,scheduledAt:o.scheduledAt||null,scheduledBusinessDay:require('../business-day').orderScheduledDay(o,db.meta?.businessDayActivatedAt),deliveryMode:'DELIVERY',handedOverToDriver:true,
        handedOverAt:saved.handedOverAt||handover.handedOverAt||null,
        driverName:saved.driverName||handover.driverName||'',driverPhone:saved.driverPhone||handover.driverPhone||'',
        vehicleType:saved.vehicleType||handover.vehicleType||'',vehiclePlate:saved.vehiclePlate||handover.vehiclePlate||''}));
      continue;
    }
    const transport=o.deliveryMode==='DELIVERY' ? {
      deliveryMode:'DELIVERY',handedOverToDriver:!!handover?.physicalHandoverConfirmed,handedOverAt:handover?.handedOverAt||null,
      driverName:handover?.driverName||assignment.driverName||o.driverName||'',
      driverPhone:handover?.driverPhone||assignment.driverPhone||o.driverPhone||'',
      vehicleType:handover?.vehicleType||assignment.vehicleType||'',vehiclePlate:handover?.vehiclePlate||assignment.vehiclePlate||'',
    } : {};
    documents.push(projectCancelledDocumentLines(o,{...transport,id:o.id,warehouseDocumentNo:o.warehouseDocumentNo||'',orderNo:o.orderNo||'—',orderType:o.orderType||'',status:o.status,createdAt:o.createdAt,scheduledAt:o.scheduledAt||null,scheduledBusinessDay:require('../business-day').orderScheduledDay(o,db.meta?.businessDayActivatedAt),completedAt:o.warehouseCompletedAt,completedBy:u?.fullName||u?.username||event?.username||'—',customerName:c?.name||'—',customerPhone:c?.phone||'',dispatchPlace:o.dispatchPlace||'',deliveryDate:o.deliveryDate||null,notes:o.notes||'',correctedDocument:!!(o.warehouseDocumentEditHistory||[]).length,documentNote:o.warehouseDocumentNote||'',sealNumbers:event?.details?.sealNumbers||o.warehouseSealNumbers||[],items,deliveredKg:+items.reduce((sum,i)=>sum+i.deliveredKg,0).toFixed(3),legacy:!recorded || recorded.some(r=>!Object.hasOwn(r,'productName'))}));
  }
  return documents.sort((a,b)=>String(b.completedAt||'').localeCompare(String(a.completedAt||'')) || String(a.id).localeCompare(String(b.id)));
}
route('GET','/api/warehouse/delivered',{roles:['admin','warehouse']},ctx=>{
  const q=String(ctx.query.get('q')||'').trim().slice(0,80),from=String(ctx.query.get('from')||''),to=String(ctx.query.get('to')||'');
  const validDate=v=>!v||(/^\d{4}-\d{2}-\d{2}$/.test(v)&&!Number.isNaN(Date.parse(v+'T00:00:00Z'))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v);
  if(!validDate(from)||!validDate(to)||(from&&to&&from>to))fail(400,'بازه تاریخ معتبر نیست.');
  const {limit,offset}=require('../order-search').pagination(ctx.query,50,50),db=store.get();
  // Older API callers keep their historical all-record scope unless they opt
  // into the daily view. The interface always opts in and requests ten rows.
  const page=require('../warehouse-delivered-page').warehouseDeliveredPage(db,{q,from,to,all:ctx.query.get('view')!=='daily'||ctx.query.get('all')==='1',today:businessToday(),offset,limit});
  if(ctx.query.get('revision')&&ctx.query.get('revision')!==page.revision)fail(409,'فهرست تغییر کرده است؛ دوباره آن را دریافت کنید.');
  const byId=new Map(warehouseDeliveredDocuments(db,{onlyIds:new Set(page.ids)}).map(doc=>[doc.id,doc]));
  const orders=page.ids.map(id=>byId.get(id)).filter(Boolean).map(({items,notes,...o})=>({...o,itemCount:items.length}));
  return {status:200,body:{orders,total:page.total,offset,limit,revision:page.revision}};
});
route('GET','/api/warehouse/delivered/:id',{roles:['admin','warehouse']},ctx=>{
  const order=warehouseDeliveredDocuments(store.get()).find(o=>o.id===ctx.params.id);
  if(!order) fail(404,'سند انبار یافت نشد یا سفارش برای آماده‌سازی مجدد باز شده است.');
  if(order.deliveryMode==='DELIVERY'&&!order.driverName)fail(409,'ابتدا ترابری راننده و خودرو را تعیین کند.');
  const source=store.get().orders.find(o=>o.id===order.id);
  const token=order.deliveryMode==='DELIVERY'&&!source.transportHandovers?.['0']?require('../transport-planning').handoverToken(source,0,order):null;
  return {status:200,body:{order:token?{...order,handoverToken:token}:order}};
});


// Sales may view/print the issued customer warehouse document but cannot
// obtain an actionable handover token or private weighing breakdowns.
route('GET','/api/sales/warehouse-documents/:id',{roles:['sales','admin']},ctx=>{
  const doc=warehouseDeliveredDocuments(store.get()).find(d=>d.id===ctx.params.id);
  if(!doc) fail(404,'سند انبار یافت نشد یا در حال اصلاح است.');
  const fields=['id','warehouseDocumentNo','orderNo','orderType','status','createdAt','scheduledBusinessDay','completedAt','handedOverAt','customerName','customerPhone','deliveryMode','driverName','driverPhone','vehicleType','vehiclePlate','notes','documentNote','sealNumbers'];
  const document=Object.fromEntries(fields.filter(key=>doc[key]!==undefined).map(key=>[key,doc[key]]));
  for(const key of ['recipient','pickupRecipient'])if(doc[key])document[key]=Object.fromEntries(['name','phone','carType','vehicleType','plate'].filter(field=>doc[key][field]!==undefined).map(field=>[field,doc[key][field]]));
  document.salesPreviewBeforeHandover=doc.deliveryMode==='DELIVERY'&&!doc.handedOverToDriver;
  document.items=(doc.items||[]).map(line=>({itemId:line.itemId,productName:line.productName,description:line.description||'',warehouseNote:line.warehouseNote||'',deliveredKg:line.deliveredKg,outOfStock:!!line.outOfStock}));
  return {status:200,body:{document}};
});


// This records physical handover, never customer delivery, payment, or a
// signature. The printed document must still be signed by the driver on paper.
// Older clients may also explicitly attest to an existing paper signature.
route('POST','/api/warehouse/transport-handovers/:id',{roles:['warehouse'],idempotent:true},ctx=>require('../transport-transaction')(()=>{
  const db=store.get(), order=findOrder(ctx.params.id), run=Number(ctx.body?.run??0);
  try{require('../transport-planning').assertEnabled();}catch(e){fail(e.status||503,e.message);}
  if(order.transportWorkflow!==1 || order.deliveryMode!=='DELIVERY')fail(409,'این سفارش در گردش جدید پخش نیست.');
  if(order.orderType==='STORE' ? !storeOrderKind.allowedRuns(order).includes(run) : run!==0)fail(400,'شماره سرویس معتبر نیست.');
  require('../store-weight-correction-guard').assertNoPendingBeforeHandover(order,run);
  const key=String(run), previous=order.transportHandovers?.[key];
  if(previous)return {body:{handover:previous}};
  if(!['WAREHOUSE_PREPARING','SETTLEMENT_PENDING'].includes(order.status))fail(409,'سفارش در وضعیت قابل تحویل نیست.');
  if(ctx.body?.physicalHandoverConfirmed!==true && ctx.body?.signedPaperConfirmed!==true)fail(400,'تحویل فیزیکی کالا به راننده را تأیید کنید.');
  require('../shipping-deadline').assertHandoverDay(order,db.meta?.businessDayActivatedAt);
  const assigned=order.transportAssignments?.[key];
  if(!assigned?.driverId||!assigned?.driverName||!assigned?.vehicleId||!assigned?.vehiclePlate)fail(409,'ابتدا راننده و خودرو توسط ترابری تعیین شوند.');
  const doc=order.orderType==='STORE' ? require('../store-run-print').warehouseServiceDocument(db,order,run,getProduct) : warehouseDeliveredDocuments(db).find(d=>d.id===order.id);
  if(!doc||!(order.orderType==='STORE'?doc.lines?.length:doc.items?.some(i=>!i.outOfStock&&i.deliveredKg>0)))fail(409,'ابتدا اقلام و وزن نهایی این سرویس در انبار ثبت شود.');
  const expected=require('../transport-planning').handoverToken(order,run,doc);
  if(ctx.body?.handoverToken!==expected)fail(409,'سند یا تخصیص تغییر کرده است؛ سند را دوباره بررسی و چاپ کنید.');
  const now=store.nowIso();
  const handover={run,driverId:assigned.driverId,driverName:assigned.driverName,driverPhone:assigned.driverPhone,vehicleId:assigned.vehicleId,vehicleType:assigned.vehicleType,vehiclePlate:assigned.vehiclePlate,handedOverAt:now,handedOverBy:ctx.user.id,physicalHandoverConfirmed:true,signedPaperConfirmed:ctx.body?.signedPaperConfirmed===true,document:JSON.parse(JSON.stringify(doc))};
  order.transportHandovers={...(order.transportHandovers||{}),[key]:handover};order.updatedAt=now;
  store.audit(ctx.user,'TRANSPORT_WAREHOUSE_HANDOVER','order',order.id,{run,driverId:assigned.driverId,driverName:assigned.driverName,vehicleId:assigned.vehicleId,vehiclePlate:assigned.vehiclePlate,warehouseDocumentNo:doc.warehouseDocumentNo,physicalHandoverConfirmed:true,signedPaperConfirmed:ctx.body?.signedPaperConfirmed===true},ctx);
  createNotification('sales','TRANSPORT_WAREHOUSE_HANDOVER','order',order.id,`تحویل فیزیکی سفارش ${order.orderNo||'—'} به راننده در انبار ثبت شد.`,{run});
  createNotification('dispatch','TRANSPORT_WAREHOUSE_HANDOVER','order',order.id,`تحویل فیزیکی ${run?`سرویس ${run===1?'اول':'دوم'} `:''}سفارش ${order.orderNo||'—'} به راننده در انبار ثبت شد.`,{run});
  return {body:{handover}};
}));

// ---------- v37.3.4 — سوابق و گزارش انبار ----------
// سفارش‌هایی که وزن نهایی‌شان در انبار ثبت شده (warehouseCompletedAt) و ارجاع‌های انبار به فروش، در یک بازهٔ تاریخ محلی
function whLocalDay(iso) { return businessDayOf(iso); }
const WH_DAY = /^\d{4}-\d{2}-\d{2}$/;

// ---------- v37.11.0 — آمار زندهٔ سفارشات ورودی امروز (داشبورد انبار) ----------
// «ورودی امروز» یعنی سفارشی که امروز وارد صف انبار شده است (زمان فعال‌شدن سفارش زمان‌بندی‌شده
// یا زمان ایجاد سفارش فوری)، در هر وضعیتی که الان باشد؛ حتی اگر آماده‌سازی/تحویل آن تمام شده باشد.
// فقط سفارش‌های لغوشده شمرده نمی‌شوند. مقادیر هر محصول به تفکیک واحد سفارش جمع می‌شود.
route('GET', '/api/warehouse/today-stats', { roles: ['admin', 'warehouse'] }, () => {
  activateDueRemoteOrders();
  const db = store.get();
  const day = businessToday();
  const r3 = (n) => +Number(n || 0).toFixed(3);
  const {totals,byProduct}=require('../warehouse-incoming-today').incomingToday(db,day);

  // مستقل از سفارش‌های ورودی، محصولاتی را هم جمع می‌کنیم که امروز در انبار
  // وزن نهایی‌شان ثبت شده است؛ مبنا همان وضعیت ثبت‌شدهٔ انبار است، نه تغییرات فروش.
  const deliveredByProd = new Map();
  const itemsByOrder=new Map();
  for(const item of db.orderItems){const items=itemsByOrder.get(item.orderId)||[];items.push(item);itemsByOrder.set(item.orderId,items);}
  const deliveredTotals = { orders: 0, items: 0, products: 0, deliveredKg: 0, outOfStock: 0 };
  for (const o of db.orders) {
    if (!o.warehouseCompletedAt || whLocalDay(o.warehouseCompletedAt) !== day) continue;
    deliveredTotals.orders += 1;
    const seen = new Set();
    for (const it of itemsByOrder.get(o.id)||[]) {
      const status = it.warehouseStatus || it.itemStatus;
      if (!['DELIVERED', 'OUT_OF_STOCK'].includes(status)) continue;
      deliveredTotals.items += 1;
      const kg = status === 'DELIVERED' ? Number(it.deliveredKg || 0) : 0;
      deliveredTotals.deliveredKg = r3(deliveredTotals.deliveredKg + kg);
      if (status === 'OUT_OF_STOCK') deliveredTotals.outOfStock += 1;
      let row = deliveredByProd.get(it.productId);
      if (!row) {
        const pr = getProduct(it.productId);
        row = { productId: it.productId, productName: pr?.name || 'کالای حذف‌شده', quickCode: pr?.quickCode || '', orders: 0, lines: 0, deliveredKg: 0, outOfStock: 0 };
        deliveredByProd.set(it.productId, row);
      }
      row.lines += 1;
      row.deliveredKg = r3(row.deliveredKg + kg);
      if (status === 'OUT_OF_STOCK') row.outOfStock += 1;
      if (!seen.has(it.productId)) { row.orders += 1; seen.add(it.productId); }
    }
  }
  const deliveredByProduct = [...deliveredByProd.values()].sort((a, b) => b.deliveredKg - a.deliveredKg || b.orders - a.orders || a.productName.localeCompare(b.productName, 'fa'));
  deliveredTotals.products = deliveredByProduct.length;
  return { status: 200, body: { date: day, totals, byProduct, deliveredTotals, deliveredByProduct } };
});
route('GET', '/api/warehouse/history', { roles: ['admin', 'warehouse'] }, (ctx) => {
  const db = store.get();
  let from = String(ctx.query.get('from') || ''); let to = String(ctx.query.get('to') || '');
  if (!WH_DAY.test(to)) to = businessToday();
  if (!WH_DAY.test(from)) from = to;
  if (from > to) [from, to] = [to, from];
  const q = String(ctx.query.get('q') || '').trim().toLowerCase().slice(0, 80);
  const onlyOos = ctx.query.get('result') === 'oos';
  const onlyType = String(ctx.query.get('orderType') || '').toUpperCase(); // v37.36.0 — سربرگ «سوابق و گزارشات» فروشگاه‌های انبار فقط سفارش‌های فروشگاهی را می‌خواهد
  // The warehouse tabs need only the unfiltered history count, not documents,
  // item details, return events or product summaries. Keep date/type semantics.
  if (ctx.query.get('countOnly') === '1' && !q && !onlyOos) {
    const orders=db.orders.filter(o=>o.warehouseCompletedAt && (!onlyType || String(o.orderType||'')===onlyType) && (()=>{const day=whLocalDay(o.warehouseCompletedAt);return !(day<from||day>to);})()).length;
    return {status:200,body:{from,to,summary:{orders}}};
  }
  const SRH = require('../store-runs');
  // Build per-request lookups once; preserve original first-match and item order.
  const firstById=rows=>{const map=new Map();for(const row of rows)if(!map.has(row.id))map.set(row.id,row);return map;};
  const customers=firstById(db.customers),users=firstById(db.users),orders=firstById(db.orders),products=firstById(db.products);
  const groupByOrder=rows=>{const map=new Map();for(const row of rows){const list=map.get(row.orderId)||[];list.push(row);map.set(row.orderId,list);}return map;};
  const itemsByOrder=groupByOrder(db.orderItems),paymentsByOrder=groupByOrder(db.payments);
  const lookupProduct=id=>products.get(id);
  const userName = (id) => { const u = users.get(id); return u ? (u.fullName || u.username) : ''; };
  const finalizer = new Map();
  for (const e of db.audit) if (e.action === 'WAREHOUSE_FINALIZE' && e.entityId) finalizer.set(e.entityId, e.userId);
  const rows = [];
  for (const o of db.orders) {
    if (!o.warehouseCompletedAt) continue;
    if (onlyType && String(o.orderType || '') !== onlyType) continue;
    const day = whLocalDay(o.warehouseCompletedAt);
    if (day < from || day > to) continue;
    const c = customers.get(o.customerId);
    const items = (itemsByOrder.get(o.id)||[])
      .filter((i) => ['DELIVERED', 'OUT_OF_STOCK'].includes(i.warehouseStatus || i.itemStatus))
      .map((i) => { const pr = lookupProduct(i.productId); return {
        itemId: i.id, reopenRun: o.orderType==='STORE' ? require('../store-runs').completionReopenRun(o,i) : null, reopenBlocked: o.orderType==='STORE' && !!i.runCompleted && !require('../store-runs').completionReopenRun(o,i),
        productId: i.productId, productName: pr?.name || '—', quickCode: pr?.quickCode || '',
        requestedQty: i.requestedQty, requestedUnit: i.requestedUnit, deliveredKg: Number(i.deliveredKg || 0),
        outOfStock: (i.warehouseStatus || i.itemStatus) === 'OUT_OF_STOCK', description: i.description || '',
        r1Kg: o.orderType === 'STORE' ? SRH.r1Kg(i) : null, r2Kg: o.orderType === 'STORE' ? SRH.r2Kg(i) : null }; });
    const customerName = o.orderType === 'STORE' ? require('../store-name').storeDisplayName(o.storeName,o.branchNo) : (c?.name || o.storeName || '—');
    if (q && ![o.orderNo, customerName, c?.phone, o.dispatchPlace].some((v) => String(v || '').toLowerCase().includes(q))
      && !items.some((i) => `${i.productName} ${i.quickCode}`.toLowerCase().includes(q))) continue;
    const oos = items.filter((i) => i.outOfStock).length;
    if (onlyOos && !oos) continue;
    rows.push({
      id: o.id, orderNo: o.orderNo || '—', orderType: o.orderType || '', storeOrderKind: o.orderType==='STORE'?storeOrderKind.kind(o):null, status: o.status, day,
      customerName, customerPhone: o.orderType === 'STORE' ? '' : (c?.phone || ''), dispatchPlace: o.dispatchPlace || '', deliveryDate: o.deliveryDate || null,
      createdAt: o.createdAt, scheduledAt:o.scheduledAt||null, scheduledBusinessDay:require('../business-day').orderScheduledDay(o,db.meta?.businessDayActivatedAt), acceptedAt: o.warehouseAcceptedAt || null, completedAt: o.warehouseCompletedAt,
      completedBy: userName(o.warehouseCompletedBy || finalizer.get(o.id)) || '—',
      printRuns: o.orderType === 'STORE' ? [1,2].filter(run => require('../store-run-print').serviceDocument({...db,orderItems:itemsByOrder.get(o.id)||[],payments:paymentsByOrder.get(o.id)||[]},o,run,lookupProduct)) : [],
      items, itemCount: items.length, outOfStock: oos,
      deliveredKg: +items.reduce((s, i) => s + i.deliveredKg, 0).toFixed(3),
    });
  }
  rows.sort((a, b) => (a.completedAt < b.completedAt ? 1 : -1));
  const itemCount = rows.reduce((s, r) => s + r.itemCount, 0);
  const outOfStock = rows.reduce((s, r) => s + r.outOfStock, 0);
  const deliveredKg = +rows.reduce((s, r) => s + r.deliveredKg, 0).toFixed(3);
  const prod = new Map();
  for (const r of rows) for (const i of r.items) {
    const k = i.productId || i.productName;
    const x = prod.get(k) || { productName: i.productName, quickCode: i.quickCode, orders: 0, deliveredKg: 0, outOfStock: 0 };
    x.orders += 1; x.deliveredKg = +(x.deliveredKg + i.deliveredKg).toFixed(3); if (i.outOfStock) x.outOfStock += 1;
    prod.set(k, x);
  }
  const byProduct = [...prod.values()].sort((a, b) => b.deliveredKg - a.deliveredKg);
  // ارجاع‌های انبار به فروش در همین بازه (از تاریخچهٔ ممیزی؛ فقط اقدام کاربران انبار)
  const whUsers = new Set(db.users.filter((u) => normalizeRole(u.roleCode) === 'warehouse').map((u) => u.id));
  const returns = db.audit.filter((e) => e.action === 'RETURN_TO_SALES' && whUsers.has(e.userId))
    .filter((e) => { const d = whLocalDay(e.createdAt); return d >= from && d <= to; })
    .filter((e) => { if (!onlyType) return true; const o = orders.get(e.entityId); return !!o && String(o.orderType || '') === onlyType; })
    .map((e) => { const o = orders.get(e.entityId); const c = o && customers.get(o.customerId);
      return { orderId: e.entityId, orderNo: o?.orderNo || '—', customerName: o?.orderType === 'STORE' ? require('../store-name').storeDisplayName(o.storeName,o.branchNo) : (c?.name || o?.storeName || '—'),
        reason: e.details?.reason || '', at: e.createdAt, atBusinessDay:require('../business-day').eventDay(e.createdAt,db.meta?.businessDayActivatedAt), orderCreatedAt:o?.createdAt||null, scheduledBusinessDay:require('../business-day').orderScheduledDay(o,db.meta?.businessDayActivatedAt), by: userName(e.userId) || e.username || '—' }; })
    .reverse();
  return {
    status: 200,
    body: {
      from, to, rows, returns,
      summary: { orders: rows.length, itemCount, outOfStock, deliveredKg, returned: returns.length, byProduct },
    },
  };
});

// Read-only warehouse dossier remains available after handover, including store
// service documents, without exposing payment or invoice information.
route('GET', '/api/warehouse/order-dossier/:id', { roles: ['admin', 'warehouse'] }, (ctx) => {
  const order = findOrder(ctx.params.id);
  if (!order.warehouseAcceptedAt && !order.warehousePreparationStartedAt && !order.warehouseCompletedAt && !order.warehouseDocumentNo && !order.storeRunOps?.r1Shipment && !order.storeRunOps?.r2Shipment && !Object.keys(order.transportHandovers || {}).length && !order.pickupHandover) fail(404, 'این سفارش هنوز سند یا سابقهٔ انبار ندارد.');
  return {body:require('../warehouse-order-dossier')(store.get(),order)};
});

route('GET', '/api/warehouse/history/:id', { roles: ['admin', 'warehouse'] }, (ctx) => {
  const db = store.get();
  const order = findOrder(ctx.params.id);
  if (!order.warehouseCompletedAt) fail(404, 'سفارش در سوابق انبار پیدا نشد.');

  const users = new Map(db.users.map((user) => [user.id, user]));
  const actor = (id, fallback = '') => {
    if (!id) return fallback ? { name: fallback, username: fallback } : null;
    const user = users.get(id);
    return { id, name: user?.fullName || user?.username || fallback || '—', username: user?.username || fallback || '' };
  };
  const visit = db.visits.find((row) => row.id === order.visitId) || null;
  const customer = db.customers.find((row) => row.id === (order.customerId || visit?.customerId)) || null;
  const itemRows = db.orderItems.filter((item) => item.orderId === order.id);
  const itemIds = new Set(itemRows.map((item) => item.id));
  const createEvent = db.audit.find((event) => event.entityType === 'order' && event.entityId === order.id
    && ['CREATE_ORDER', 'CREATE_REMOTE_ORDER', 'CREATE_STORE_ORDER'].includes(event.action));
  const visitEvent = visit && db.audit.find((event) => event.entityType === 'visit' && event.entityId === visit.id && event.action === 'CREATE_VISIT');

  const warehouseActions = new Set([
    'CREATE_VISIT', 'CREATE_ORDER', 'CREATE_REMOTE_ORDER', 'CREATE_STORE_ORDER', 'UPDATE_STORE_ORDER',
    'SALES_EDIT_STORE_ORDER', 'SALES_EDIT_BEFORE_WAREHOUSE', 'APPROVE_STORE_ORDER', 'QUICK_SEND_STORE_ORDER', 'WAREHOUSE_ACCEPT_ORDER',
    'WAREHOUSE_START_PREPARING', 'WAREHOUSE_DRAFT_SAVED', 'WAREHOUSE_FINALIZE', 'WAREHOUSE_DOCUMENT_EDITED',
    'WAREHOUSE_DOCUMENT_EDIT_REQUESTED', 'REOPEN_WAREHOUSE_PREPARING', 'RETURN_TO_SALES', 'RESUBMIT_TO_WAREHOUSE',
    'WAREHOUSE_PHYSICAL_HANDOVER', 'TRANSPORT_WAREHOUSE_HANDOVER', 'TRANSPORT_PLAN_ASSIGNED',
  ]);
  const relatedEvents = db.audit.filter((event) => {
    const orderEvent = event.entityType === 'order' && event.entityId === order.id;
    const itemEvent = event.entityType === 'order_item'
      && (event.details?.orderId === order.id || itemIds.has(event.entityId));
    const visitRegistration = !!visit && event.entityType === 'visit' && event.entityId === visit.id;
    const isWarehouseAction = warehouseActions.has(event.action) || String(event.action || '').startsWith('STORE_RUN_')
      || ['STORE_ORDER_OUT_OF_STOCK', 'STORE_PARTIAL_OUT_OF_STOCK'].includes(event.action);
    return isWarehouseAction && (orderEvent || itemEvent || visitRegistration);
  }).sort((a, b) => Number(a.seq || 0) - Number(b.seq || 0)).map((event) => ({
    seq: event.seq || 0,
    action: event.action,
    entityType: event.entityType,
    entityId: event.entityId,
    createdAt: event.createdAt,
    user: actor(event.userId, event.username || ''),
    details: event.details || {},
  }));

  const eventFor = (actions) => [...relatedEvents].reverse().find((event) => actions.includes(event.action));
  const stage = (key, label, at, userId, actions) => {
    const event = eventFor(actions);
    return {
      key, label,
      at: at || event?.createdAt || null,
      user: actor(userId) || event?.user || null,
    };
  };
  const creatorActor = order.createdByName ? {...(actor(order.createdBy)||{}),name:order.createdByName}
    : (users.has(order.createdBy) ? actor(order.createdBy) : null) || (createEvent && actor(createEvent.userId, createEvent.username || '')) || null;
  const stages = [
    {...stage('registered', 'ثبت سفارش', order.createdAt, order.createdBy, ['CREATE_ORDER', 'CREATE_REMOTE_ORDER', 'CREATE_STORE_ORDER']), user:creatorActor},
    ...(visit ? [stage('visit', 'ثبت مراجعهٔ اولیه', visit.createdAt, visit.createdBy, ['CREATE_VISIT'])] : []),
    stage('warehouseAccepted', 'دریافت سفارش در انبار', order.warehouseAcceptedAt, order.warehouseAcceptedBy, ['WAREHOUSE_ACCEPT_ORDER']),
    stage('preparationStarted', 'شروع آماده‌سازی / وزن‌کشی', order.warehousePreparationStartedAt, order.warehousePreparationStartedBy, ['WAREHOUSE_START_PREPARING', 'STORE_RUN_R1_WEIGHT', 'STORE_RUN_R2_WEIGHT']),
    stage('warehouseCompleted', 'ثبت وزن نهایی انبار', order.warehouseCompletedAt, order.warehouseCompletedBy || order.storeRunOps?.finalizedBy, ['WAREHOUSE_FINALIZE', 'WAREHOUSE_DOCUMENT_EDITED', 'STORE_RUN_DAY_FINALIZED', 'STORE_ORDER_OUT_OF_STOCK', 'STORE_PARTIAL_OUT_OF_STOCK']),
  ].filter((entry) => entry.at || entry.user);

  const snapshots = new Map();
  for (const event of db.audit) {
    if (event.entityType !== 'order' || event.entityId !== order.id
      || !['WAREHOUSE_FINALIZE', 'WAREHOUSE_DOCUMENT_EDITED'].includes(event.action)
      || !Array.isArray(event.details?.items)) continue;
    for (const line of event.details.items) if (line.itemId) snapshots.set(line.itemId, line);
  }
  const products = new Map(db.products.map((product) => [product.id, product]));
  const items = itemRows.map((item) => {
    const snapshot = snapshots.get(item.id) || {};
    const runEntries = (rows) => (Array.isArray(rows) ? rows : []).map((entry) => ({
      kg: Number(entry.kg || 0), at: entry.at || null, user: actor(entry.by, entry.byName || ''),
      note: entry.note || '', weighings: entry.weighings || null,
    }));
    return {
      id: item.id,
      productName: snapshot.productName || products.get(item.productId)?.name || '—',
      requestedQty: snapshot.requestedQty ?? item.requestedQty ?? null,
      requestedUnit: snapshot.requestedUnit ?? item.requestedUnit ?? '',
      description: snapshot.description ?? item.description ?? '',
      status: snapshot.status || item.warehouseStatus || item.itemStatus || '',
      deliveredKg: Number(snapshot.deliveredKg ?? item.deliveredKg ?? 0),
      outOfStock: (snapshot.status || item.warehouseStatus || item.itemStatus) === 'OUT_OF_STOCK',
      weighings: snapshot.weighings || item.warehouseWeighings || null,
      runR1: runEntries(item.runR1),
      runR2: runEntries(item.runR2),
    };
  });

  const profile = customer && !(order.orderType === 'STORE' && Object.hasOwn(order,'customerName')) ? Object.fromEntries([
    'id', 'code', 'name', 'phone', 'phone2', 'nationalId', 'company', 'district', 'address',
    'plate', 'vehicleType', 'carType', 'notes', 'createdAt', 'lastVisitAt',
  ].map((key) => [key, customer[key] ?? ''])) : {
    name: order.customerName || '', phone: order.customerPhone || '', plate: '', vehicleType: '',
    phone2: '', nationalId: '', company: '', district: '', address: '', carType: '', notes: '',
  };
  const storeName = order.orderType === 'STORE'
    ? require('../store-name').storeDisplayName(order.storeName, order.branchNo)
    : (order.storeName || '');
  return {
    status: 200,
    body: {
      order: {
        id: order.id, orderNo: order.orderNo || '—', orderType: order.orderType || '', status: order.status || '',
        source: order.source || '', storeName, branchNo: order.branchNo ?? null, storeOrderKind: order.storeOrderKind || '',
        storePurpose: order.storePurpose || '', deliveryMode: order.deliveryMode || '', createdAt: order.createdAt || null,
        createdBy: creatorActor,
        updatedAt: order.updatedAt || null, scheduledAt: order.scheduledAt || null,
        scheduledDate: order.scheduledDate || null, deliveryDate: order.deliveryDate || null, warehouseEntryByDeliveryDay: !!order.warehouseEntryByDeliveryDay,
        dispatchPlace: order.dispatchPlace || '', notes: order.notes || '',
        warehouseDocumentNo: order.warehouseDocumentNo || '',
      },
      customer: profile,
      visit: visit ? {
        id: visit.id, status: visit.status || '', purpose: visit.purpose || '', district: visit.district || '',
        plate: visit.plate || '', vehicleType: visit.vehicleType || '', carType: visit.carType || '',
        createdAt: visit.createdAt || null, createdBy: actor(visit.createdBy) || (visitEvent && actor(visitEvent.userId, visitEvent.username || '')) || null,
      } : null,
      stages,
      items,
      events: relatedEvents,
    },
  };
});

route('POST', '/api/orders/:id/return-sales', { roles: ['warehouse', 'sales'] }, (ctx) => withWarehouseWrite(ctx, () => {
  const db = store.get();
  const order = findOrder(ctx.params.id);
  if (!['WAREHOUSE_PENDING', 'WAREHOUSE_PREPARING', 'RETURNED_TO_SALES'].includes(order.status)) fail(409, 'این سفارش در وضعیت قابل ارجاع به فروش نیست.');
  // The last-line shortcut may refer a store order back to sales only before
  // any document or physical handover. It is not a warehouse confirmation and
  // it does not itself cancel the order: the usual whole-order route follows.
  if(ctx.body?.lastItemCancellation){
    const items=db.orderItems.filter(i=>i.orderId===order.id);
    if(normalizeRole(ctx.user.roleCode)!=='sales'||order.orderType!=='STORE'||!['WAREHOUSE_PENDING','WAREHOUSE_PREPARING'].includes(order.status)||ctx.body.confirmedNoGoods!==true||ctx.body.itemId)fail(409,'ارجاع برای لغو کل در این وضعیت مجاز نیست.');
    require('../last-item-cancellation')(ctx.body,order,items);
    if(order.pickupCancellation||order.cancellation||order.warehouseCompletedAt||order.warehouseDocumentNo||Object.keys(order.storeWarehouseDocumentNos||{}).length||order.storeRunOps?.r1Shipment||order.storeRunOps?.r2Shipment||order.storeRunOps?.finalizedAt||order.pickupHandover||order.warehouseHandover||Object.keys(order.transportHandovers||{}).length||Object.keys(order.transportStoreTrips||{}).length||order.transportInvoice||order.transportDeparture||order.dispatch||(order.dispatches||[]).length||order.payment||db.payments.some(p=>p.orderId===order.id)||items.some(i=>i.sentRun1||i.sentRun2||i.itemStatus==='DELIVERED'||i.warehouseStatus==='DELIVERED')||db.audit.some(a=>a.entityType==='order'&&a.entityId===order.id&&(['WAREHOUSE_PHYSICAL_HANDOVER','PICKUP_PHYSICAL_HANDOVER','TRANSPORT_WAREHOUSE_HANDOVER'].includes(a.action)||(a.action==='WAREHOUSE_FINALIZE'&&!require('../no-goods-audit')(order,a)))))fail(409,'سابقهٔ سند یا تحویل وجود دارد؛ لغو مستقیم مجاز نیست.');
    if((order.storeCancellationRequests||[]).some(r=>r.status==='PENDING')||(order.storeWeightCorrections||[]).some(r=>['PENDING_SALES','PENDING_WAREHOUSE','PENDING_SALES_FINAL','PENDING_MANAGER'].includes(r.status))||(order.documentEdits||[]).some(r=>['PENDING_WAREHOUSE','PENDING_SALES_REVIEW'].includes(r.status)))fail(409,'ابتدا درخواست باز سفارش تعیین تکلیف شود.');
  }
  if(order.orderType==='STORE'&&storeOrderKind.isPartial(order))assertPartialReturnEditable(order);
  require('../store-order-additions').assertNoPending(order);
  require('../customer-order-additions').assertNoPending(order);
  if(order.transportWorkflow===1 && Object.keys(order.transportHandovers||{}).length)fail(409,'پس از تحویل فیزیکی یک سرویس، ارجاع یکجای سفارش مجاز نیست.');
  const reason = validate.text(ctx.body.reason || 'نیاز به اصلاح', { field: 'دلیل ارجاع', max: 300 });
  if(order.warehouseWeightDraft)order.warehouseWeightDraft={revision:require('../warehouse-weight-draft').revision(order)+1,items:[],savedAt:store.nowIso(),savedBy:ctx.user.id};
  order.status = 'RETURNED_TO_SALES'; order.updatedAt = ctx.body?.lastItemCancellation ? nextStoreEditTime(order) : store.nowIso();
  order.warehouseReturn = { reason, at: order.updatedAt, itemId: ctx.body.itemId ? String(ctx.body.itemId) : null };
  // v37.35.0 — ارجاع به فروش یعنی کار انبار دوباره باز شده است؛ نشان «پایان کار انبار» پاک
  // می‌شود تا سفارش پس از ارسال مجدد بتواند به فهرست آماده‌سازی برگردد (سوابق وزنی حفظ می‌شود).
  if (order.storeRunOps?.finalizedAt) {
    if (order.orderType === 'STORE' && !require('../store-order-kind').isPartial(order)) order.storeAdditionClosedAt ||= order.storeRunOps.finalizedAt;
    order.storeRunOps = { ...order.storeRunOps, finalizedAt: null, finalizedBy: null, finalizedByName: null };
  }
  const itemId = ctx.body.itemId ? String(ctx.body.itemId) : null;
  if (itemId) {
    const item = db.orderItems.find((i) => i.id === itemId && i.orderId === order.id);
    if (item) Object.assign(item, { itemStatus: 'RETURNED_TO_SALES', returnReason: reason });
  } else {
    db.orderItems.filter((i) => i.orderId === order.id && ACTIVE(i)).forEach((i) => Object.assign(i, { itemStatus: 'RETURNED_TO_SALES', returnReason: reason }));
  }
  createNotification('sales', 'RETURN_FROM_WAREHOUSE', 'order', order.id, `سفارش ${order.orderNo || '—'} برای اصلاح به فروش برگشت خورد.`);
  if(ctx.body?.lastItemCancellation)createNotification('warehouse','STORE_ORDER_UPDATE','order',order.id,`فروش سفارش ${order.orderNo||'—'} را برای بررسی لغو کل به فروش بازگرداند؛ آماده‌سازی متوقف شود.`);
  notifyStore(order,'STORE_ORDER_UPDATE',`سفارش ${order.orderNo} برای اصلاح به فروش ارجاع شد.`);
  store.audit(ctx.user, 'RETURN_TO_SALES', 'order', order.id, { itemId, reason }, ctx);
  store.save();
  return { status: 200, body: { order: enrichOrder(order) } };
}));


// Only unsent partial-order weighings may be voided; keep a complete audit trail.
function voidPartialChangedWeight(order,item,ctx){
 if(item.sentRun1||item.sentRun2||order.storeRunOps?.r1Shipment||order.transportHandovers?.['1']||order.transportStoreTrips?.['1'])fail(409,'وزن ارسال‌شده یا تحویل‌شده قابل تغییر نیست.');
 if((item.runR1||[]).length||(item.runR2||[]).length||item.runR1CorrectedKg!=null||item.runR2CorrectedKg!=null||item.runCompleted||item.shortageClosed||item.movedToR2){
  const now=store.nowIso(),voided={at:now,by:ctx.user.id,byName:ctx.user.fullName||ctx.user.username||'',runR1:JSON.parse(JSON.stringify(item.runR1||[])),runR2:JSON.parse(JSON.stringify(item.runR2||[])),runR1CorrectedKg:item.runR1CorrectedKg??null,runR2CorrectedKg:item.runR2CorrectedKg??null,movedToR2:item.movedToR2||null,completed:item.runCompleted||null,shortageClosed:item.shortageClosed||null,reason:'اصلاح قلم در سفارش جزئی برگشتی'};
  item.voidedRunWeighings=[...(item.voidedRunWeighings||[]),voided];
  Object.assign(item,{runR1:[],runR2:[],runCompleted:null,shortageClosed:null,movedToR2:null,deliveredKg:0,warehouseStatus:null});
  delete item.runR1CorrectedKg;delete item.runR2CorrectedKg;
  store.audit(ctx.user,'STORE_RUN_ITEM_REOPENED','order_item',item.id,{orderId:order.id,voided,reason:voided.reason},ctx);
 }
}
function assertPartialReturnEditable(order){
 if(order.orderType!=='STORE'||!storeOrderKind.isPartial(order))fail(409,'ارجاع به فروشگاه فقط برای سفارش جزئی مجاز است.');
 const db=store.get();
 if(order.storeRunOps?.r1Shipment||order.storeRunOps?.r2Shipment||order.storeRunOps?.finalizedAt||order.warehouseCompletedAt||Object.keys(order.storeWarehouseDocumentNos||{}).length||Object.keys(order.transportHandovers||{}).length||Object.keys(order.transportStoreTrips||{}).length||order.dispatch||(order.dispatches||[]).length||order.payment||db.payments.some(p=>p.orderId===order.id)||db.orderItems.some(i=>i.orderId===order.id&&(i.sentRun1||i.sentRun2||i.itemStatus==='DELIVERED'||i.warehouseStatus==='DELIVERED')))fail(409,'پس از ارسال یا تحویل، اصلاح سفارش از این مسیر مجاز نیست.');
 require('../store-order-additions').assertNoPending(order);
}
route('POST','/api/store/orders/:id/return-to-store',{roles:['sales']},ctx=>require('../transport-transaction')(()=>{
 const order=findOrder(ctx.params.id);if(order.status!=='RETURNED_TO_SALES')fail(409,'ابتدا انبار باید سفارش را به فروش ارجاع دهد.');assertPartialReturnEditable(order);
 const reason=validate.text(ctx.body.reason,{field:'علت ارجاع',max:300,required:true});const now=store.nowIso();Object.assign(order,{status:'RETURNED_TO_STORE',storeReturn:{reason,at:now,by:ctx.user.id},updatedAt:now});
 store.audit(ctx.user,'STORE_ORDER_RETURNED_TO_STORE','order',order.id,{reason},ctx);notifyStore(order,'STORE_ORDER_RETURNED',`سفارش جزئی ${order.orderNo||'—'} برای اصلاح به فروشگاه ارجاع شد: ${reason}`);store.save();return {body:{order:enrichOrder(order)}};
}));
route('POST','/api/store/orders/:id/return-to-sales',{roles:['store']},ctx=>require('../transport-transaction')(()=>{
 const order=findOrder(ctx.params.id);if(!require('../store-access').owns(ctx.user,order))fail(404,'سفارش فروشگاه یافت نشد.');if(order.status!=='RETURNED_TO_STORE')fail(409,'سفارش در انتظار اصلاح فروشگاه نیست.');assertPartialReturnEditable(order);
 Object.assign(order,{status:'RETURNED_TO_SALES',updatedAt:store.nowIso()});store.audit(ctx.user,'STORE_ORDER_RETURNED_TO_SALES','order',order.id,{},ctx);createNotification('sales','STORE_ORDER_RETURNED_TO_SALES','order',order.id,`اصلاح سفارش جزئی ${order.orderNo||'—'} توسط فروشگاه به فروش برگشت.`);store.save();return {body:{order:enrichOrder(order)}};
}));

// ---------- اصلاح سفارش برگشتی (فروش) ----------
route('PUT', '/api/orders/:id/returned-edit', { roles: ['sales'] }, (ctx) => withWarehouseWrite(ctx, () => {
  const db = store.get();
  const order = findOrder(ctx.params.id);
  if (order.status !== 'RETURNED_TO_SALES') fail(409, 'اصلاح یکجای سفارش فقط برای سفارش برگشتی به فروش مجاز است.');
  if(order.orderType==='STORE'&&storeOrderKind.isPartial(order)&&ctx.body.expectedUpdatedAt!==undefined&&ctx.body.expectedUpdatedAt!==order.updatedAt)fail(409,'سفارش تغییر کرده است؛ دوباره آن را باز کنید.');
  const hasMode=Object.hasOwn(ctx.body,'deliveryMode');
  let deliveryChange=null;
  if(hasMode){
    if(!['REMOTE','ONSITE'].includes(order.orderType))fail(409,'تغییر روش تحویل برای این سفارش مجاز نیست.');
    if(!['PICKUP','DELIVERY'].includes(ctx.body.deliveryMode))fail(400,'روش تحویل معتبر را انتخاب کنید.');
    if(ctx.body.expectedDeliveryMode !== order.deliveryMode)fail(409,'روش تحویل سفارش تغییر کرده است؛ سفارش را دوباره باز کنید.');
    if(ctx.body.deliveryMode!==order.deliveryMode){
      if(order.transportWorkflow!==1||!require('../transport-planning').enabled()||!['PICKUP','DELIVERY'].includes(order.deliveryMode)||(order.orderType==='REMOTE'&&(order.deliveryMode!=='PICKUP'||ctx.body.deliveryMode!=='DELIVERY')))fail(409,'تغییر روش تحویل در این گردش مجاز نیست.');
      if(order.deposit&&ctx.body.deliveryMode==='DELIVERY')fail(409,'سفارش دارای بیعانه قابل ارسال توسط پخش نیست.');
      const onsiteVisit=order.orderType==='ONSITE'&&db.visits.find(v=>v.id===order.visitId);
      if(order.orderType==='ONSITE'&&(!onsiteVisit||onsiteVisit.status!=='ORDERED'||db.orders.filter(o=>o.visitId===onsiteVisit.id).length!==1||(onsiteVisit.orderId&&onsiteVisit.orderId!==order.id)))fail(409,'مراجعه حضوری باز و مرتبط با سفارش یافت نشد؛ وضعیت مراجعه بررسی شود.');
      if(order.dispatch||(order.orderType==='REMOTE'&&order.visitId)||order.pickupRecipient||order.pickupCancellation||order.pickupHandover||order.warehouseCompletedAt||order.warehouseDocumentNo||order.warehouseHandover||order.transportInvoice||order.transportDeparture||order.payment||Object.keys(order.transportAssignments||{}).length||Object.keys(order.transportHandovers||{}).length||(order.orderType==='REMOTE'&&db.visits.some(v=>v.orderId===order.id))||db.payments.some(p=>p.orderId===order.id)||db.orderItems.some(i=>i.orderId===order.id&&(i.itemStatus==='DELIVERED'||i.warehouseStatus==='DELIVERED'||(i.deliveredKg!=null&&(!Number.isFinite(Number(i.deliveredKg))||Number(i.deliveredKg)!==0))))||db.audit.some(a=>a.entityType==='order'&&a.entityId===order.id&&(['WAREHOUSE_PHYSICAL_HANDOVER','PICKUP_PHYSICAL_HANDOVER','TRANSPORT_WAREHOUSE_HANDOVER'].includes(a.action)||(a.action==='WAREHOUSE_FINALIZE'&&!require('../no-goods-audit')(order,a)))))
        fail(409,'پس از ثبت مراجعه، تخصیص یا تحویل و تسویه، تغییر روش تحویل مجاز نیست؛ ابتدا وضعیت سفارش بررسی شود.');
      require('../customer-order-additions').assertNoPending(order);
      deliveryChange={before:{deliveryMode:order.deliveryMode,dispatchPlace:order.dispatchPlace||''},mode:ctx.body.deliveryMode,dispatchPlace:ctx.body.deliveryMode==='DELIVERY'?validate.text(ctx.body.dispatchPlace,{field:'محل ارسال',max:200,required:true}):''};
    }
  }
  const incoming = Array.isArray(ctx.body.items) ? ctx.body.items : [];
  if (!incoming.length) fail(400, 'حداقل یک قلم فعال باید در سفارش باقی بماند.');
  if (incoming.length > 100) fail(400, 'تعداد اقلام بیش از حد مجاز است.');
  const activeExisting = db.orderItems.filter((i) => i.orderId === order.id && ACTIVE(i));
  const existingById = new Map(activeExisting.map((i) => [i.id, i]));
  const isStoreRun = order.orderType === 'STORE'; // v37.4.0 — قانون ۱۱ سند فروشگاه
  const seen = new Set();
  const normalized = incoming.map((x) => {
    if (x?.id && (!existingById.has(String(x.id)) || seen.has(String(x.id)))) fail(400, 'یکی از اقلام سفارش معتبر نیست.');
    if (isStoreRun && !storeOrderKind.isPartial(order) && !x?.id) fail(409, 'افزودن محصول جدید پس از ارسال سفارش فروشگاه به انبار مجاز نیست؛ برای محصول جدید سفارش جداگانه ثبت کنید.');
    if(isStoreRun&&storeOrderKind.isPartial(order))assertPartialReturnEditable(order);
    if (x?.id) seen.add(String(x.id));
    const l = normalizeLine(x);
    return { id: x?.id ? String(x.id) : null, ...l };
  });
  const deleted = activeExisting.filter((i) => !seen.has(i.id));
  if (isStoreRun) for (const item of deleted) {
    if(storeOrderKind.isPartial(order))voidPartialChangedWeight(order,item,ctx);
    else if (require('../store-runs').hasRunActivity(item)) fail(409, 'این قلم دارای سوابق ارسال در سرویس‌هاست و قابل حذف نیست.');
  }
  for (const item of deleted) {
    const before = { productId: item.productId, requestedQty: item.requestedQty, requestedUnit: item.requestedUnit, description: item.description || '', itemStatus: item.itemStatus };
    Object.assign(item, { itemStatus: 'CANCELLED', deletedAt: store.nowIso(), deletedBy: ctx.user.id, returnReason: 'حذف توسط فروش هنگام اصلاح سفارش', deliveredKg: null, unitPrice: null, finalAmount: 0 });
    store.audit(ctx.user, 'DELETE_ORDER_ITEM', 'order_item', item.id, { orderId: order.id, before }, ctx);
  }
  for (const x of normalized) {
    if (x.id) {
      const item = existingById.get(x.id);
      const before = { productId: item.productId, requestedQty: item.requestedQty, requestedUnit: item.requestedUnit, description: item.description || '' };
      const changed = before.productId !== x.productId || Number(before.requestedQty) !== x.requestedQty || before.requestedUnit !== x.requestedUnit || before.description !== x.description;
      if(isStoreRun&&storeOrderKind.isPartial(order)&&changed)voidPartialChangedWeight(order,item,ctx);
      if (isStoreRun) Object.assign(item, { productId: x.productId, requestedQty: x.requestedQty, requestedUnit: x.requestedUnit, description: x.description, itemStatus: 'PENDING', returnReason: changed ? 'ویرایش شد' : item.returnReason }); // سوابق سرویس‌ها حفظ می‌شود
      else Object.assign(item, { productId: x.productId, requestedQty: x.requestedQty, requestedUnit: x.requestedUnit, description: x.description, deliveredKg: null, unitPrice: null, finalAmount: null, itemStatus: 'PENDING', returnReason: changed ? 'ویرایش شد' : item.returnReason });
      if (changed) store.audit(ctx.user, 'UPDATE_ORDER_ITEM', 'order_item', item.id, { orderId: order.id, before, after: { productId: x.productId, requestedQty: x.requestedQty, requestedUnit: x.requestedUnit, description: x.description } }, ctx);
    } else {
      const item = newItem(order.id, x);
      db.orderItems.push(item);
      store.audit(ctx.user, 'ADD_ORDER_ITEM', 'order_item', item.id, { orderId: order.id, productId: x.productId, requestedQty: x.requestedQty, requestedUnit: x.requestedUnit }, ctx);
    }
  }
  if(deliveryChange){
    Object.assign(order,{deliveryMode:deliveryChange.mode,pickupWorkflow:null,dispatchPlace:deliveryChange.dispatchPlace});
    store.audit(ctx.user,order.orderType==='ONSITE'?'UPDATE_ONSITE_DELIVERY_MODE':'UPDATE_REMOTE_ORDER','order',order.id,{before:deliveryChange.before,after:{deliveryMode:order.deliveryMode,dispatchPlace:order.dispatchPlace},reason:'تغییر روش تحویل پس از ارجاع انبار به فروش'},ctx);
  }
  order.updatedAt = store.nowIso();
  store.audit(ctx.user, 'SAVE_RETURNED_ORDER_EDIT', 'order', order.id, { activeItems: normalized.length, deletedItems: deleted.length }, ctx);
  store.save();
  return { status: 200, body: { order: enrichOrder(order) } };
}));

route('POST', '/api/orders/:id/items', { roles: ['sales'] }, (ctx) => withPickupOrderLock(ctx, () => {
  const order = findOrder(ctx.params.id);
  if (order.status !== 'RETURNED_TO_SALES') fail(409, 'افزودن قلم فقط برای سفارش برگشتی به فروش مجاز است.');
  if (order.orderType === 'STORE') fail(409, 'افزودن محصول جدید پس از ارسال سفارش فروشگاه به انبار مجاز نیست؛ برای محصول جدید سفارش جداگانه ثبت کنید.'); // v37.4.0 — قانون ۱۱
  const l = normalizeLine(ctx.body);
  const item = newItem(order.id, l);
  store.get().orderItems.push(item);
  order.updatedAt = store.nowIso();
  store.audit(ctx.user, 'ADD_ORDER_ITEM', 'order_item', item.id, { orderId: order.id, productId: l.productId, requestedQty: l.requestedQty, requestedUnit: l.requestedUnit }, ctx);
  store.save();
  return { status: 201, body: { item: { ...item, product: l.product }, order: enrichOrder(order) } };
}));

route('PUT', '/api/orders/:id/items/:itemId', { roles: ['sales'] }, (ctx) => withPickupOrderLock(ctx, () => {
  const order = findOrder(ctx.params.id);
  if (order.status !== 'RETURNED_TO_SALES') fail(409, 'ویرایش قلم فقط برای سفارش برگشتی به فروش مجاز است.');
  const item = store.get().orderItems.find((i) => i.id === ctx.params.itemId && i.orderId === order.id);
  if (!item || !ACTIVE(item)) fail(404, 'قلم سفارش یافت نشد.');
  const b = ctx.body;
  const l = normalizeLine({ productId: b.productId ?? item.productId, requestedQty: b.requestedQty ?? item.requestedQty, requestedUnit: b.requestedUnit ?? item.requestedUnit, description: b.description ?? item.description });
  const before = { productId: item.productId, requestedQty: item.requestedQty, requestedUnit: item.requestedUnit, description: item.description || '' };
  if(order.orderType==='STORE'&&storeOrderKind.isPartial(order)){assertPartialReturnEditable(order);if(before.productId!==l.productId||Number(before.requestedQty)!==l.requestedQty||before.requestedUnit!==l.requestedUnit||before.description!==l.description)voidPartialChangedWeight(order,item,ctx);}
  if (order.orderType === 'STORE') Object.assign(item, { productId: l.productId, requestedQty: l.requestedQty, requestedUnit: l.requestedUnit, description: l.description, itemStatus: 'PENDING', returnReason: 'ویرایش شد' }); // v37.4.0 — سوابق سرویس‌ها حفظ می‌شود
  else Object.assign(item, { productId: l.productId, requestedQty: l.requestedQty, requestedUnit: l.requestedUnit, description: l.description, deliveredKg: null, unitPrice: null, finalAmount: null, itemStatus: 'PENDING', returnReason: 'ویرایش شد' });
  order.updatedAt = store.nowIso();
  store.audit(ctx.user, 'UPDATE_ORDER_ITEM', 'order_item', item.id, { orderId: order.id, before, after: { productId: l.productId, quickCode: l.product.quickCode, requestedQty: l.requestedQty, requestedUnit: l.requestedUnit, description: l.description } }, ctx);
  store.save();
  return { status: 200, body: { item: { ...item, product: l.product }, order: enrichOrder(order) } };
}));

route('DELETE', '/api/orders/:id/items/:itemId', { roles: ['sales'] }, (ctx) => withPickupOrderLock(ctx, () => {
  const db = store.get();
  const order = findOrder(ctx.params.id);
  if (order.status !== 'RETURNED_TO_SALES') fail(409, 'حذف قلم فقط برای سفارش برگشتی به فروش مجاز است.');
  const item = db.orderItems.find((i) => i.id === ctx.params.itemId && i.orderId === order.id && ACTIVE(i));
  if (!item) fail(404, 'قلم سفارش یافت نشد.');
  if (db.orderItems.filter((i) => i.orderId === order.id && ACTIVE(i)).length <= 1) fail(400, 'حداقل یک قلم فعال باید در سفارش باقی بماند.');
  if(order.orderType==='STORE'&&storeOrderKind.isPartial(order)){assertPartialReturnEditable(order);voidPartialChangedWeight(order,item,ctx);}
  else if (order.orderType === 'STORE' && require('../store-runs').hasRunActivity(item)) fail(409, 'این قلم دارای سوابق ارسال در سرویس‌هاست و قابل حذف نیست.'); // v37.4.0 — قانون ۹
  const before = { productId: item.productId, requestedQty: item.requestedQty, requestedUnit: item.requestedUnit, itemStatus: item.itemStatus };
  Object.assign(item, { itemStatus: 'CANCELLED', deletedAt: store.nowIso(), deletedBy: ctx.user.id, returnReason: 'حذف توسط فروش هنگام اصلاح سفارش', deliveredKg: null, unitPrice: null, finalAmount: 0 });
  order.updatedAt = store.nowIso();
  store.audit(ctx.user, 'DELETE_ORDER_ITEM', 'order_item', item.id, { orderId: order.id, before }, ctx);
  store.save();
  return { status: 200, body: { ok: true, order: enrichOrder(order) } };
}));

route('POST', '/api/orders/:id/resubmit-sales', { roles: ['sales'], idempotent: true }, (ctx) => withWarehouseWrite(ctx, () => {
  const db = store.get();
  const order = findOrder(ctx.params.id);
  if (order.status !== 'RETURNED_TO_SALES') fail(409, 'این سفارش در وضعیت ارسال مجدد به انبار نیست.');
  const active = db.orderItems.filter((i) => i.orderId === order.id && ACTIVE(i));
  if (!active.length) fail(400, 'حداقل یک قلم فعال برای ارسال به انبار لازم است.');
  active.forEach((i) => Object.assign(i, order.orderType === 'STORE'
    ? { itemStatus: 'PENDING', returnReason: '' } // v37.4.0 — سناریوی ششم سند: وزن‌های سرویس اول بعد از ارجاع حفظ می‌شوند
    : { itemStatus: 'PENDING', returnReason: '', deliveredKg: null }));
  Object.assign(order, { status: 'WAREHOUSE_PENDING', updatedAt: store.nowIso(), warehouseReturn: null });
  createNotification('warehouse', 'NEW_ORDER', 'order', order.id, `سفارش برگشتی ${order.orderNo || '—'} پس از بررسی فروش دوباره به انبار ارسال شد.`);
  if(['REMOTE','ONSITE'].includes(order.orderType))notifyTransportReady(order);
  store.audit(ctx.user, 'RESUBMIT_TO_WAREHOUSE', 'order', order.id, {}, ctx);
  store.save();
  return { status: 200, body: { order: enrichOrder(order) } };
}));

// A no-goods return is not a physical cancellation or delivery. Sales may
// explicitly make a new future appointment while retaining the same order and
// its audit history. An open gate visit must be resolved separately first.
route('POST', '/api/orders/:id/reschedule-unavailable', { roles: ['sales'], idempotent: true }, (ctx) => withWarehouseWrite(ctx, () => {
  const db=store.get(),order=findOrder(ctx.params.id);
  if(order.orderType!=='REMOTE'||order.status!=='RETURNED_TO_SALES'||order.warehouseReturn?.kind!=='ALL_UNAVAILABLE')fail(409,'تنظیم مجدد فقط برای سفارش غیرحضوری برگشتی به علت عدم موجودی کامل مجاز است.');
  if(order.pickupCancellation||order.pickupHandover||order.warehouseCompletedAt||order.warehouseDocumentNo||order.warehouseHandover||order.transportInvoice||order.transportDeparture||order.dispatch||Object.keys(order.transportHandovers||{}).length||db.payments.some(p=>p.orderId===order.id)||db.visits.some(v=>v.orderId===order.id&&v.status==='PICKUP_PRESENT'))fail(409,'ابتدا مراجعهٔ باز یا سابقهٔ تحویل و تسویه تعیین تکلیف شود.');
  const day=validate.digitsToAscii(String(ctx.body?.deliveryDate||'')).trim(),now=store.nowIso();
  if(!validate.localDateTime(day+'T08:00'))fail(400,'تاریخ تحویل معتبر نیست.');
  const currentDay=require('../business-day').businessDay(now),priorDue=require('../shipping-deadline').dueDay(order,db.meta?.businessDayActivatedAt);
  if(day<=currentDay||(priorDue&&day<priorDue))fail(400,'تاریخ جدید باید پس از روز کاری جاری و کمتر از موعد قبلی نباشد.');
  const active=db.orderItems.filter(i=>i.orderId===order.id&&ACTIVE(i));
  if(!active.length||active.some(i=>i.itemStatus!=='RETURNED_TO_SALES'||i.warehouseStatus==='DELIVERED'||Number(i.deliveredKg||0)>0))fail(409,'وضعیت اقلام تغییر کرده است؛ سفارش را دوباره بررسی کنید.');
  const previous={scheduledAt:order.scheduledAt||null,deliveryDate:order.deliveryDate||null,due:priorDue,warehouseReturn:order.warehouseReturn,warehouseAcceptedAt:order.warehouseAcceptedAt||null,warehousePreparationStartedAt:order.warehousePreparationStartedAt||null};
  active.forEach(i=>Object.assign(i,{itemStatus:'PENDING',returnReason:'',deliveredKg:null,warehouseStatus:null,warehouseWeighings:null}));
  Object.assign(order,{status:'SCHEDULED_REMOTE',remoteEntryMode:'FUTURE',deliveryDatePolicy:2,scheduledDate:day,scheduledAt:day+'T08:00',scheduleSetAt:now,businessDueDay:day,deliveryDate:day,shippingDueBusinessDay:day,deliveryDateControlsDue:true,deliveryDatePreviousShippingDueDay:null,warehouseReturn:null,warehouseWeightDraft:null,warehouseAcceptedAt:null,warehouseAcceptedBy:null,warehousePreparationStartedAt:null,warehousePreparationStartedBy:null,updatedAt:now});
  store.audit(ctx.user,'UNAVAILABLE_ORDER_RESCHEDULED','order',order.id,{before:previous,deliveryDate:day,scheduledAt:order.scheduledAt,itemCount:active.length},ctx);
  store.save();return {body:{order:enrichOrder(order)}};
}));

// ---------- تسویه ----------
route('POST', '/api/orders/:id/settle', { roles: ['sales'], idempotent: true }, (ctx) => withPickupOrderLock(ctx, () => {
  const db = store.get();
  const order = findOrder(ctx.params.id);
  if(order.transportWorkflow===1&&order.deliveryMode==='DELIVERY')fail(409,'تسویه سفارش پخش باید پس از بازگشت مدارک در گردش جدید انجام شود.');
  // v37.17.0 — سفارش فروشگاهی که وارد چرخهٔ سرویس‌ها شده، تسویهٔ یکجای کل سفارش ندارد؛
  // سند هر سرویس فقط از نهایی‌کردن تحویل همان سرویس صادر می‌شود تا اقلام دو سرویس هرگز در یک فاکتور جمع نشوند.
  if (order.orderType === 'STORE') {
    const SR = require('../store-runs');
    const hasRunFlow = !!(SR.runShipmentOf(order, 1) || SR.runShipmentOf(order, 2))
      || db.payments.some((pay) => pay.orderId === order.id && (pay.deliveryRun || null) !== null);
    if (hasRunFlow) fail(409, 'فاکتور سفارش فروشگاه برای هر سرویس جداگانه صادر می‌شود؛ تسویهٔ یکجای همهٔ اقلام ممکن نیست. تحویل هر سرویس را جداگانه نهایی کنید.');
  }
  if (order.status !== 'SETTLEMENT_PENDING') fail(409, 'این سفارش هنوز آماده تسویه نیست.');
  if (order.dispatch) fail(409, 'این سفارش به پخش واگذار شده است؛ تسویهٔ آن در فرم تحویل راننده ثبت می‌شود.');
  const b = ctx.body;
  const printSettings=require('../sales-print-notes').clean(b.printNotes);
  const signatureData = CUSTOMER_CONTACT_ONLY ? '' : validate.signature(b.signatureData);
  const fingerprintRef = CUSTOMER_CONTACT_ONLY ? '' : validate.text(b.fingerprintRef, { field: 'شناسه اثرانگشت', max: 250 });
  const noFingerprintAllowed = CUSTOMER_CONTACT_ONLY ? false : !!b.noFingerprintAllowed;
  if (!CUSTOMER_CONTACT_ONLY && !fingerprintRef && !noFingerprintAllowed) fail(400, 'احراز اثرانگشت الزامی است مگر اینکه گزینه «بدون اثر انگشت مجاز است» فعال باشد.');
  const identity = customerIdentity(db, order);

  // اعتبارسنجی کامل قبل از هر تغییر (اتمیک)
  const active = db.orderItems.filter((i) => i.orderId === order.id && ACTIVE(i));
  const incoming = new Map((Array.isArray(b.items) ? b.items : []).map((x) => [String(x?.itemId), x]));
  const plan = [];
  // قلم «ناموجود» انبار در فاکتور نمی‌آید، پس قیمت هم از فروش خواسته نمی‌شود و
  // وضعیت انبار آن (OUT_OF_STOCK) دست‌نخورده می‌ماند.
  const OOS = (i) => i.warehouseStatus === 'OUT_OF_STOCK' || i.itemStatus === 'OUT_OF_STOCK' || Number(i.deliveredKg || 0) <= 0;
  for (const item of db.orderItems.filter((i) => i.orderId === order.id)) {
    const x = incoming.get(item.id);
    if (!ACTIVE(item)) { plan.push({ item, cancelled: true }); continue; }
    if (OOS(item)) { plan.push({ item, outOfStock: true }); continue; }
    if (!x) fail(400, 'قیمت همه اقلام سفارش باید ثبت شود.');
    if (x.cancelled) {
      if(['ONSITE','REMOTE'].includes(order.orderType)&&order.deliveryMode!=='DELIVERY'&&Number(item.deliveredKg)>0)fail(409,'برای لغو قلم سندشده ابتدا درخواست را به انبار ارجاع و تأیید نهایی فروش را ثبت کنید.');
      plan.push({ item, cancelled: true }); continue;
    }
    const unitPrice = validate.number(x.unitPrice, { field: 'قیمت واحد', min: 0, max: validate.MAX_MONEY });
    const delivered = Number(item.deliveredKg || 0);
    if (delivered > 0 && unitPrice <= 0) fail(400, `قیمت واحد قلم «${getProduct(item.productId)?.name || ''}» باید بیشتر از صفر باشد.`);
    plan.push({ item, unitPrice, amount: Math.round(delivered * unitPrice) });
  }
  if (!plan.some(p => !p.cancelled && !p.outOfStock && Number(p.item.deliveredKg) > 0))
    fail(409, 'هیچ کالای تحویلی برای تسویه وجود ندارد؛ سفارش باید تعیین تکلیف شود.');
  const subtotal = plan.reduce((s, p) => s + (p.amount || 0), 0);
  const amounts = validate.settlementAmounts(subtotal,b);
  const gross = amounts.totalAmount;
  const supplied = Array.isArray(b.settlementMethods) ? b.settlementMethods : null;
  const special = supplied?.filter(r => ['GIFT','CONSUMPTION'].includes(String(r?.type || '').toUpperCase())) || [];
  if (special.length && (special.length !== 1 || supplied.length !== 1 || !Object.hasOwn(special[0],'amount') || special[0].amount === null || Number(special[0].amount) !== 0)) fail(400,'اهدائی یا مصرفی باید تنها روش تسویه و مبلغ آن صفر باشد.');
  const writeOffType = special.length ? String(special[0].type).toUpperCase() : null;
  const total = writeOffType ? 0 : gross;
  // A deposit is real money: it cannot disappear when the invoice is free.
  const deposit = order.deposit?.status === 'RECEIVED' ? order.deposit : null;
  const depositAmount = deposit ? Number(deposit.amount) - Number(deposit.refundedAmount || 0) : 0;
  if (depositAmount > total) fail(400, 'بیعانه از مبلغ نهایی بیشتر است؛ ابتدا اضافه‌پرداخت را به‌صورت دستی تعیین تکلیف کنید.');
  const amountDue = total - depositAmount;
  if (deposit && !supplied) fail(400, 'روش‌های دریافت مانده با در نظر گرفتن بیعانه باید مشخص شود.');
  const settlementMethods = writeOffType ? [{type:writeOffType,amount:0,note:''}] : supplied ? require('../settlement-methods').cleanRows(supplied, amountDue, db, {allowVoucher:true,expectedVoucherAmount:b.expectedVoucherAmount}) : [{ type: 'CASH', amount: total, note: 'ثبت از کلاینت قدیمی' }];
  if (total > validate.MAX_MONEY) fail(400, 'مبلغ فاکتور بیش از حد مجاز است.');
  const debtAccount = require('../customer-debts').newAccount(db, order, settlementMethods);

  for (const p of plan) {
    if (p.cancelled) Object.assign(p.item, { itemStatus: 'CANCELLED', finalAmount: 0, unitPrice: 0 });
    else if (p.outOfStock) Object.assign(p.item, { unitPrice: 0, finalAmount: 0, deliveredKg: 0 });
    else Object.assign(p.item, { unitPrice: p.unitPrice, finalAmount: p.amount });
  }
  const verificationMode = CUSTOMER_CONTACT_ONLY ? 'CUSTOMER_CONTACT' : (fingerprintRef ? 'FINGERPRINT' : 'MANUAL_NO_FINGERPRINT');
  const invoiceNumber = store.nextInvoiceNumber();
  const payment = {
    id: store.uid(), orderId: order.id, customerId: order.customerId || null, invoiceNumber, ...amounts, grossAmount: gross, totalAmount: total,
    ...(writeOffType ? {writeOffType, writeOffAmount:gross} : {}),
    ...(settlementMethods.some(m=>m.type==='EMPLOYEE_VOUCHER') ? {employeeVoucherConfiguredAmount:db.employeeVoucherAmount} : {}),
    deposit: deposit ? { ...deposit } : null, depositAmount, amountDue,
    ...(debtAccount ? {debtAccount} : {}),
    ...identity, signatureData, fingerprintRef, noFingerprintAllowed, verificationMode, settlementMethods, verifiedAt: store.nowIso(), settledBy: ctx.user.id,
  };
  db.payments.push(payment);
  require('../sales-print-notes').create(order,db,'invoice',printSettings);
  if (order.dispatch) require('../dispatch').applyReturnToInvoice(order);
  Object.assign(order, { status: 'SETTLED', updatedAt: store.nowIso() });
  if (['ONSITE','REMOTE'].includes(order.orderType) && order.deliveryMode!=='DELIVERY' && !order.dispatch && !order.transportInvoice) order.gateRelease={required:true};
  else if (['ONSITE','REMOTE'].includes(order.orderType)) order.customerExit ||= {status:'NOT_SENT'};
  else createNotification('gate', 'SETTLEMENT_DONE', 'order', order.id, `فاکتور ${invoiceNumber} تسویه شد؛ کنترل خروج انجام شود.`);
  store.audit(ctx.user, 'FINAL_SETTLEMENT', 'order', order.id, { ...amounts, total, writeOffType, writeOffAmount:writeOffType ? gross : 0, depositAmount, amountDue, invoiceNumber, verificationMode, noFingerprintAllowed, fingerprint: !!fingerprintRef, settlementMethods }, ctx);
  store.save();
  return { status: 200, body: { order: enrichOrder(order) } };
}));

module.exports = { warehouseDeliveredDocuments };

// Sales releases a settled customer pickup for gate inspection; this is not
// physical departure. The atomic route serializes release with settlement/exit.
route('POST', '/api/orders/:id/gate-release', { roles: ['sales'], idempotent: true }, ctx => {
  const db=store.get(),order=findOrder(ctx.params.id),release=require('../gate-release');
  const salesExit=require('../sales-exit'), state=salesExit.state(order,db);
  if(state.sent){if(salesExit.pendingCorrection(order))fail(409,'ابتدا درخواست اصلاح یا لغو باز تعیین تکلیف شود.');return {body:{order:enrichOrder(order),alreadyReleased:true}};}
  if(!state.available)fail(409,state.reason);
  if(ctx.body?.expectedUpdatedAt!==order.updatedAt||(state.visitIsUnlinked?ctx.body?.expectedVisitId!==state.visitId:(ctx.body?.expectedVisitId!=null&&ctx.body.expectedVisitId!==state.visitId)))fail(409,'سفارش یا مراجعه تغییر کرده است؛ اطلاعات را دوباره بررسی کنید.');
  const visit=db.visits.find(v=>v.id===state.visitId),now=store.nowIso();
  // Bind only one unassigned, matching visit, inside the same atomic write.
  if(state.visitIsUnlinked){visit.status='ORDERED';order.visitId=visit.id;}
  if(!visit.orderId)visit.orderId=order.id;
  if(salesExit.delivery(order)){
    order.customerExit={status:'PENDING',visitId:visit.id,version:2,digest:release.fingerprint(order,db),releasedAt:now,releasedBy:ctx.user.id};
    createNotification('gate','CUSTOMER_EXIT_READY','order',order.id,`مراجعه‌کننده سفارش ${order.orderNo||'—'} برای کنترل خروج به نگهبانی ارجاع شد.`);
  }else{
    order.gateRelease={required:true,version:2,digest:release.fingerprint(order,db),releasedAt:now,releasedBy:ctx.user.id};
    createNotification('gate','SETTLEMENT_DONE','order',order.id,`سفارش ${order.orderNo||'—'} توسط فروش برای کنترل خروج ارسال شد.`);
  }
  order.updatedAt=now;
  store.audit(ctx.user,'GATE_RELEASED','order',order.id,{visitId:visit.id,customerOnly:salesExit.delivery(order),invoiceNumber:order.transportInvoice?.invoiceNumber||(db.payments.find(p=>p.orderId===order.id&&!p.archived)||{}).invoiceNumber},ctx);store.save();
  return {body:{order:enrichOrder(order)}};
});

// Gate confirms the customer's departure separately from any delivery vehicle.
route('POST','/api/orders/:id/customer-exit',{roles:['gate'],idempotent:true},ctx=>{
 const db=store.get(),order=findOrder(ctx.params.id),exit=order.customerExit;
 if(!require('../sales-exit').customerPending(order,db))fail(409,'این مراجعه در انتظار کنترل خروج نیست یا اصلاح سفارش هنوز تکمیل نشده است.');
 if(ctx.body?.confirmedVisitor!==true)fail(400,'کنترل مراجعه‌کننده باید تأیید شود.');
 const visit=db.visits.find(v=>v.id===exit.visitId),now=store.nowIso();
 visit.status='EXITED';visit.exitedAt=now;visit.exitedBy=ctx.user.id;visit.exitReason='CUSTOMER_EXIT';
 order.customerExit={...exit,status:'EXITED',exitedAt:now,exitedBy:ctx.user.id};order.updatedAt=now;
 store.audit(ctx.user,'CUSTOMER_PHYSICAL_EXIT','order',order.id,{visitId:visit.id,confirmedVisitor:true},ctx);store.save();
 return {body:{orderId:order.id,visitId:visit.id,status:'EXITED'}};
});

// ---------- خروج نگهبان ----------
route('POST', '/api/orders/:id/exit', { roles: ['gate'], idempotent: true }, (ctx) => withPickupOrderLock(ctx, () => {
  const db = store.get();
  const order = findOrder(ctx.params.id);
  if (order.dispatch||order.customerExit) fail(409, 'این سفارش از مسیر جداگانه کنترل خروج مراجعه‌کننده یا پخش استفاده می‌کند.');
  if (order.status !== 'SETTLED') fail(409, 'این سفارش هنوز تایید تسویه نشده است.');
  if(!require('../gate-release').ready(order,db))fail(409,'سفارش هنوز برای کنترل خروج توسط فروش ارسال نشده یا تغییر کرده است.');
  if(!order.warehouseHandover&&!order.pickupHandover&&!order.transportHandovers?.['0'])require('../shipping-deadline').assertHandoverDay(order,db.meta?.businessDayActivatedAt);
  const checked = Array.isArray(ctx.body.checkedItems) ? ctx.body.checkedItems.map((x) => String(x).slice(0, 80)).slice(0, 200) : [];
  if((order.settledLineCancellations||[]).length){
    const exitLines=require('../pickup-exit-lines');exitLines.assertExitEvidence(db,order);
    if((order.settledLineCancellations||[]).some(r=>['PENDING_FINANCIAL_REVIEW','COMPLETED'].includes(r.status))){
      const lines=exitLines.pickupExitLines(db,order);
      if(!lines.length||checked.length!==lines.length||new Set(checked).size!==checked.length||lines.some(i=>!checked.includes(i.itemId)))fail(400,'همه اقلام باقی‌مانده باید با بار خروجی تطبیق داده شوند.');
    }
  }
  order.status = 'EXITED'; order.exitedAt = store.nowIso(); order.updatedAt = store.nowIso();
  const visit = db.visits.find((v) => v.id === order.visitId);
  if (visit) visit.status = 'EXITED';
  store.audit(ctx.user, 'FINAL_EXIT', 'order', order.id, { checkedItems: checked }, ctx);
  store.save();
  return { status: 200, body: { order: require('../gate-order-view')(enrichOrder(order)) } };
}));
