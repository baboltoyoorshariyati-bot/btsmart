'use strict';
// v37.51.0 — اصلاح وزن پس از تحویل فیزیکی: وزن اشتباهِ ثبت‌شده در سند انبار
// باید بعد از تحویل به راننده/مشتری هم توسط انبار قابل اصلاح باشد؛ اصلاح یک
// نسخهٔ سند با سابقه است و تحویل/خروج/پرداخت را بازپخش نمی‌کند.
const { test } = require('node:test'), assert = require('node:assert/strict');
const { spawn, spawnSync } = require('node:child_process'), fs = require('node:fs'), os = require('node:os'), path = require('node:path'), net = require('node:net');

test('warehouse can correct a wrong weight after physical handover and the version is audited', { timeout: 90000 }, async () => {
  const port = await new Promise(resolve => {
    const srv = net.createServer().listen(0, '127.0.0.1', () => { const p = srv.address().port; srv.close(() => resolve(p)); });
  });
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bt-post-handover-'));
  const base = `http://127.0.0.1:${port}`;
  const proc = spawn(process.execPath, ['server.js'], {
    cwd: path.join(__dirname, '..'),
    env: { ...process.env, PORT: String(port), HOST: '127.0.0.1', DATA_DIR: dir, ADMIN_INITIAL_PASSWORD: 'Initial!2345', BT_EXPERIMENTAL_TRANSPORT_WORKFLOW: '0' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  try {
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(Error('startup timeout')), 20000);
      proc.stdout.on('data', chunk => { if (String(chunk).includes('"listening"')) { clearTimeout(timer); resolve(); } });
      proc.once('exit', code => reject(Error('exit ' + code)));
    });
    const call = async (method, url, body, cookie = '') => {
      const response = await fetch(base + url, { method, headers: { ...(cookie ? { cookie } : {}), ...(body ? { 'content-type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
      return { status: response.status, data: await response.json(), cookie: (response.headers.get('set-cookie') || '').split(';')[0] };
    };
    const ok = async (method, url, body, cookie) => {
      const result = await call(method, url, body, cookie);
      assert(result.status >= 200 && result.status < 300, `${method} ${url}: ${result.status} ${JSON.stringify(result.data)}`);
      return result.data;
    };
    const admin = (await call('POST', '/api/login', { username: 'admin', password: 'Initial!2345' })).cookie;
    await ok('POST', '/api/account/password', { currentPassword: 'Initial!2345', newPassword: 'Changed!2345' }, admin);
    for (const role of ['gate', 'warehouse', 'sales']) await ok('POST', '/api/admin/users', { username: 'ph-' + role, roleCode: role, fullName: role, position: 'تست', password: 'Changed!2345', mustChangePassword: false }, admin);
    const cookie = {};
    for (const role of ['gate', 'warehouse', 'sales']) cookie[role] = (await call('POST', '/api/login', { username: 'ph-' + role, password: 'Changed!2345' })).cookie;

    const visit = (await ok('POST', '/api/visits', { name: 'مشتری وزن', phone: '09121110001', noVehicle: true }, cookie.gate)).visit;
    const order = (await ok('POST', '/api/orders', { visitId: visit.id, items: [{ productId: 'p01', requestedQty: 8, requestedUnit: 'کیلوگرم', description: 'بار اول' }] }, cookie.sales)).order;
    await ok('POST', `/api/orders/${order.id}/warehouse/accept`, {}, cookie.warehouse);
    await ok('POST', `/api/orders/${order.id}/warehouse/start-preparing`, {}, cookie.warehouse);
    const finalized = await ok('POST', `/api/orders/${order.id}/warehouse`, { physicalHandoverConfirmed: true, items: [{ itemId: order.items[0].id, deliveredKg: 8 }] }, cookie.warehouse);
    assert.equal(finalized.order.status, 'SETTLEMENT_PENDING');
    const itemId = order.items[0].id;

    const before = await ok('GET', `/api/warehouse/post-handover-weights/${order.id}`, null, cookie.warehouse);
    assert.equal(before.items.length, 1);
    assert.equal(before.items[0].deliveredKg, 8);
    assert.equal(before.canCorrect, true);
    assert.equal(before.paymentId, null, 'قبل از تسویه هنوز فاکتوری صادر نشده است');

    assert.equal((await call('POST', `/api/warehouse/post-handover-weights/${order.id}`, { reason: 'تست', items: [{ itemId, deliveredKg: 7.5 }] }, cookie.sales)).status, 403, 'فروش نمی‌تواند وزن پس از تحویل را مستقیم تغییر دهد');
    assert.equal((await call('POST', `/api/warehouse/post-handover-weights/${order.id}`, { items: [{ itemId, deliveredKg: 7.5 }] }, cookie.warehouse)).status, 400, 'علت اصلاح الزامی است');
    assert.equal((await call('POST', `/api/warehouse/post-handover-weights/${order.id}`, { reason: 'وزن اشتباه', items: [{ itemId, deliveredKg: 7.5225 }] }, cookie.warehouse)).status, 400, 'وزن حداکثر سه رقم اعشار دارد');
    assert.equal((await call('POST', `/api/warehouse/post-handover-weights/${order.id}`, { reason: 'بدون تغییر', items: [{ itemId, deliveredKg: 8 }] }, cookie.warehouse)).status, 400, 'وزن بدون تغییر ثبت نمی‌شود');

    const corrected = await ok('POST', `/api/warehouse/post-handover-weights/${order.id}`, { reason: 'وزن ترازو اشتباه خوانده شده بود', items: [{ itemId, deliveredKg: 7.35 }] }, cookie.warehouse);
    const fixed = corrected.order.items.find(row => row.id === itemId);
    assert.equal(fixed.deliveredKg, 7.35);
    const docLine = corrected.document.items.find(row => row.itemId === itemId);
    assert.equal(docLine.deliveredKg, 7.35);
    assert.equal(docLine.description, 'بار اول', 'توضیحات ردیف در سند اصلاح‌شده حفظ می‌شود');

    const detail = await ok('GET', `/api/orders/${order.id}`, null, cookie.sales);
    assert.equal(detail.order.postHandoverWeightCorrections.length, 1);
    assert.equal(detail.order.postHandoverWeightCorrections[0].before[0].deliveredKg, 8);
    assert.equal(detail.order.postHandoverWeightCorrections[0].after[0].deliveredKg, 7.35);
    assert.match(detail.order.postHandoverWeightCorrections[0].reason, /ترازو/);
    assert.equal(detail.order.status, 'SETTLEMENT_PENDING', 'اصلاح وزن وضعیت سفارش را تغییر نمی‌دهد');

    const history = await ok('GET', `/api/warehouse/post-handover-weights/${order.id}`, null, cookie.warehouse);
    assert.equal(history.history.length, 1);
    assert.equal(history.items[0].deliveredKg, 7.35);

    // سفارش بدون تحویل فیزیکی نباید مسیر اصلاح پس از تحویل داشته باشد.
    const visit2 = (await ok('POST', '/api/visits', { name: 'مشتری بدون تحویل', phone: '09121110002', noVehicle: true }, cookie.gate)).visit;
    const order2 = (await ok('POST', '/api/orders', { visitId: visit2.id, items: [{ productId: 'p01', requestedQty: 4, requestedUnit: 'کیلوگرم' }] }, cookie.sales)).order;
    await ok('POST', `/api/orders/${order2.id}/warehouse/accept`, {}, cookie.warehouse);
    await ok('POST', `/api/orders/${order2.id}/warehouse/start-preparing`, {}, cookie.warehouse);
    await ok('POST', `/api/orders/${order2.id}/warehouse`, { physicalHandoverConfirmed: false, items: [{ itemId: order2.items[0].id, deliveredKg: 4 }] }, cookie.warehouse);
    assert.equal((await call('GET', `/api/warehouse/post-handover-weights/${order2.id}`, null, cookie.warehouse)).status, 409, 'بدون تحویل فیزیکی اصلاح پس از تحویل مجاز نیست');

    const probe = spawnSync(process.execPath, ['-e', "const s=require('./lib/store');const db=s.init();const row=db.audit.filter(e=>e.entityId===process.env.OID&&e.action==='POST_HANDOVER_WEIGHT_CORRECTED');process.stdout.write(JSON.stringify(row));"], {
      cwd: path.join(__dirname, '..'), env: { ...process.env, DATA_DIR: dir, OID: order.id, ADMIN_INITIAL_PASSWORD: 'Initial!2345' }, encoding: 'utf8',
    });
    assert.equal(probe.status, 0, probe.stderr);
    const auditRows = JSON.parse(probe.stdout);
    assert.equal(auditRows.length, 1, 'اصلاح وزن باید در سابقهٔ حسابرسی ثبت شود');
    assert.equal(auditRows[0].details.before[0].deliveredKg, 8);
    assert.equal(auditRows[0].details.after[0].deliveredKg, 7.35);
  } finally {
    proc.kill('SIGTERM');
    await new Promise(resolve => { const timer = setTimeout(resolve, 4000); proc.once('exit', () => { clearTimeout(timer); resolve(); }); });
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('transport handover document weights are corrected for the driver flow', { timeout: 90000 }, async () => {
  // حتی وقتی سند از تحویل به راننده (transportHandovers) خوانده می‌شود، اصلاح وزن
  // باید همان نسخهٔ سند را به‌روز کند و سابقه بسازد.
  const port = await new Promise(resolve => {
    const srv = net.createServer().listen(0, '127.0.0.1', () => { const p = srv.address().port; srv.close(() => resolve(p)); });
  });
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bt-post-handover-driver-'));
  const base = `http://127.0.0.1:${port}`;
  const proc = spawn(process.execPath, ['server.js'], {
    cwd: path.join(__dirname, '..'),
    env: { ...process.env, PORT: String(port), HOST: '127.0.0.1', DATA_DIR: dir, ADMIN_INITIAL_PASSWORD: 'Initial!2345', BT_EXPERIMENTAL_TRANSPORT_WORKFLOW: '1' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  try {
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(Error('startup timeout')), 20000);
      proc.stdout.on('data', chunk => { if (String(chunk).includes('"listening"')) { clearTimeout(timer); resolve(); } });
      proc.once('exit', code => reject(Error('exit ' + code)));
    });
    const call = async (method, url, body, cookie = '') => {
      const response = await fetch(base + url, { method, headers: { ...(cookie ? { cookie } : {}), ...(body ? { 'content-type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
      return { status: response.status, data: await response.json(), cookie: (response.headers.get('set-cookie') || '').split(';')[0] };
    };
    const ok = async (method, url, body, cookie) => {
      const result = await call(method, url, body, cookie);
      assert(result.status >= 200 && result.status < 300, `${method} ${url}: ${result.status} ${JSON.stringify(result.data)}`);
      return result.data;
    };
    const admin = (await call('POST', '/api/login', { username: 'admin', password: 'Initial!2345' })).cookie;
    await ok('POST', '/api/account/password', { currentPassword: 'Initial!2345', newPassword: 'Changed!2345' }, admin);
    for (const role of ['gate', 'warehouse', 'sales']) await ok('POST', '/api/admin/users', { username: 'drv-' + role, roleCode: role, fullName: role, position: 'تست', password: 'Changed!2345', mustChangePassword: false }, admin);
    const cookie = {};
    for (const role of ['gate', 'warehouse', 'sales']) cookie[role] = (await call('POST', '/api/login', { username: 'drv-' + role, password: 'Changed!2345' })).cookie;

    const visit = (await ok('POST', '/api/visits', { name: 'مشتری راننده', phone: '09121110003', noVehicle: true }, cookie.gate)).visit;
    const order = (await ok('POST', '/api/orders', { visitId: visit.id, deliveryMode: 'PICKUP', items: [{ productId: 'p01', requestedQty: 6, requestedUnit: 'کیلوگرم', description: 'بار راننده' }] }, cookie.sales)).order;
    await ok('POST', `/api/orders/${order.id}/warehouse/accept`, {}, cookie.warehouse);
    await ok('POST', `/api/orders/${order.id}/warehouse/start-preparing`, {}, cookie.warehouse);
    await ok('POST', `/api/orders/${order.id}/warehouse`, { physicalHandoverConfirmed: true, items: [{ itemId: order.items[0].id, deliveredKg: 6 }] }, cookie.warehouse);
    // ساخت وضعیت واقعی «تحویل به راننده» (سند تحویل ترابری) روی همان سفارش.
    const itemId = order.items[0].id;
    const script = `const s=require('./lib/store');const db=s.init();const o=db.orders.find(x=>x.id===process.env.OID);const item=db.orderItems.find(x=>x.id===process.env.IID);const doc=JSON.parse(JSON.stringify(o.warehouseHandover.document));doc.deliveryMode='DELIVERY';doc.driverName='راننده تست';doc.driverPhone='09120000000';doc.items=doc.items.map(l=>({...l,itemId:item.id,deliveredKg:6}));o.transportWorkflow=1;o.deliveryMode='DELIVERY';o.transportHandovers={'0':{physicalHandoverConfirmed:true,handedOverAt:s.nowIso(),run:0,driverName:'راننده تست',driverPhone:'09120000000',document:doc}};delete o.warehouseHandover;s.save();`;
    const injected = spawnSync(process.execPath, ['-e', script], { cwd: path.join(__dirname, '..'), env: { ...process.env, DATA_DIR: dir, OID: order.id, IID: itemId, ADMIN_INITIAL_PASSWORD: 'Initial!2345' }, encoding: 'utf8' });
    assert.equal(injected.status, 0, injected.stderr);

    const before = await ok('GET', `/api/warehouse/post-handover-weights/${order.id}`, null, cookie.warehouse);
    assert.equal(before.items[0].deliveredKg, 6);
    assert.equal(before.order.driverName, 'راننده تست');

    const corrected = await ok('POST', `/api/warehouse/post-handover-weights/${order.id}`, { reason: 'وزن اشتباه پس از تحویل به راننده', items: [{ itemId, deliveredKg: 5.8 }] }, cookie.warehouse);
    assert.equal(corrected.document.items[0].deliveredKg, 5.8);
    const probe = spawnSync(process.execPath, ['-e', "const s=require('./lib/store');const db=s.init();const o=db.orders.find(x=>x.id===process.env.OID);process.stdout.write(JSON.stringify({doc:o.transportHandovers['0'].document.items[0].deliveredKg,item:db.orderItems.find(i=>i.id===process.env.IID).deliveredKg,corrected:o.transportHandovers['0'].document.correctedDocument===true,history:(o.postHandoverWeightCorrections||[]).length,handedOverAt:o.transportHandovers['0'].handedOverAt}));"], {
      cwd: path.join(__dirname, '..'), env: { ...process.env, DATA_DIR: dir, OID: order.id, IID: itemId, ADMIN_INITIAL_PASSWORD: 'Initial!2345' }, encoding: 'utf8',
    });
    assert.equal(probe.status, 0, probe.stderr);
    const saved = JSON.parse(probe.stdout);
    assert.equal(saved.doc, 5.8, 'سند تحویل به راننده باید وزن اصلاح‌شده را نشان دهد');
    assert.equal(saved.item, 5.8);
    assert.ok(saved.handedOverAt, 'زمان تحویل فیزیکی دست‌نخورده می‌ماند');
    assert.equal(saved.corrected, true);
    assert.equal(saved.history, 1);
  } finally {
    proc.kill('SIGTERM');
    await new Promise(resolve => { const timer = setTimeout(resolve, 4000); proc.once('exit', () => { clearTimeout(timer); resolve(); }); });
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
