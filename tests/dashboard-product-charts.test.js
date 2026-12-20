'use strict';
// This suite exercises records and accounts from the retired delivery workflow.
process.env.BT_EXPERIMENTAL_TRANSPORT_WORKFLOW='0';
// v37.3.5 — داشبورد مدیریت: حذف «جریان عملیات» و نمودارهای فروش / سفارشات / تحویل انبار به تفکیک محصول
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const read = (p) => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');
const ADMIN_PASS = 'Ta1!' + require('crypto').randomBytes(8).toString('hex');
const PASS = 'Tw4!' + require('crypto').randomBytes(8).toString('hex');
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bt-dbc-'));
const port = 7081;
const BASE = `http://127.0.0.1:${port}`;
let proc, adminCookie;

before(async () => {
  proc = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], {
    env: { ...process.env, PORT: String(port), HOST: '127.0.0.1', DATA_DIR: dataDir, ADMIN_INITIAL_PASSWORD: ADMIN_PASS, LOGIN_MAX_ATTEMPTS: '50' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  await new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('server did not start')), 15000);
    proc.stdout.on('data', (d) => { if (String(d).includes('"listening"')) { clearTimeout(t); resolve(); } });
    proc.stderr.on('data', (d) => process.stderr.write(d));
    proc.on('exit', (c) => { clearTimeout(t); reject(new Error(`server exited ${c}`)); });
  });
});
after(() => { if (proc) proc.kill('SIGTERM'); fs.rmSync(dataDir, { recursive: true, force: true }); });

async function call(method, p, { cookie, body } = {}) {
  const h = {};
  if (cookie) h.Cookie = cookie;
  if (method !== 'GET') h['Idempotency-Key'] = 'k' + require('crypto').randomBytes(8).toString('hex');
  if (body !== undefined) h['Content-Type'] = 'application/json';
  const res = await fetch(BASE + p, { method, headers: h, body: body !== undefined ? JSON.stringify(body) : undefined });
  let json = null; try { json = JSON.parse(await res.text()); } catch { /* not json */ }
  return { status: res.status, json };
}
const login = (u, p, ip) => fetch(BASE + '/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': ip }, body: JSON.stringify({ username: u, password: p }) })
  .then((r) => ((r.headers.get('set-cookie') || '').match(/sid=([^;]+)/) || [])[0] || null);
const localDay = () => { const d = new Date(); const p = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; };


test('UI: پنل «جریان عملیات» از داشبورد مدیریت حذف و سه نمودار به تفکیک محصول جایگزین شده است', () => {
  const ui = read('public/ui2.js');
  const start = ui.indexOf('async function renderDashboard');
  assert.ok(start > 0);
  const end = ui.indexOf('\nasync function ', start + 10);
  const dash = ui.slice(start, end > 0 ? end : undefined);
  assert.doesNotMatch(dash, /<h3>جریان عملیات<\/h3>/);
  assert.doesNotMatch(dash, /db38-flow/);
  assert.match(dash, /id="dbCharts"[^>]*>\$\{dbcShell\(\)\}<\/section>/);
  assert.match(dash, /dbcLoad\(\);/);
  for (const t of ['آمار فروش به تفکیک محصول', 'آمار سفارشات به تفکیک محصول', 'تحویل انبار به تفکیک محصول']) assert.ok(ui.includes(t), t);
  assert.match(ui, /api\('\/api\/dashboard\/products\?days='\+app\.dbc\.days\)/);
  assert.match(ui, /data-dbc-days="\$\{d\}"/);
  assert.match(ui, /if\(seq!==app\.dbc\.seq\|\|!\$\('#dbcGrid'\)\) return;/, 'پاسخ قدیمی بازهٔ قبلی نمودار را بازنویسی نکند');
  const css = read('public/theme.css');
  assert.match(css, /\.dbc-grid\{[^}]*grid-template-columns:repeat\(3/);
});

test('API: آمار محصولات داشبورد — فروش خالص، سفارشات و تحویل انبار با ناموجودی؛ فقط مدیر', async () => {
  let admin = await login('admin', ADMIN_PASS, '10.8.0.1');adminCookie=admin;
  assert.equal((await call('POST', '/api/account/password', { cookie: admin, body: { currentPassword: ADMIN_PASS, newPassword: PASS } })).status, 200);
  const mk = (username, roleCode) => call('POST', '/api/admin/users', { cookie: admin, body: { username, fullName: username, position: 'تست', roleCode, password: PASS, mustChangePassword: false } });
  assert.equal((await mk('wh1', 'warehouse')).status, 201);
  assert.equal((await mk('sales1', 'sales')).status, 201);
  const wh = await login('wh1', PASS, '10.8.0.3');
  const sales = await login('sales1', PASS, '10.8.0.4');

  // خالی
  const empty = await call('GET', '/api/dashboard/products?days=7', { cookie: admin });
  assert.equal(empty.status, 200);
  assert.equal(empty.json.days, 7);
  assert.deepEqual([empty.json.sales.rows.length, empty.json.orders.rows.length, empty.json.warehouse.rows.length], [0, 0, 0]);

  const products = (await call('GET', '/api/products', { cookie: sales })).json.products.filter((p) => p.isActive);
  const [p1, p2] = products;
  const mkOrder = async (name, phone, items) => (await call('POST', '/api/orders/remote', { cookie: sales, body: {
    name, phone, scheduledDate: localDay(), scheduledTime: '00:00', dispatchPlace: 'بابل',
    items: items.map(([productId, requestedQty]) => ({ productId, requestedQty, requestedUnit: 'کیلوگرم' })) } })).json.order;
  const o1 = await mkOrder('مشتری یک', '09110000011', [[p1.id, 100], [p2.id, 20]]);
  const o2 = await mkOrder('مشتری دو', '09110000012', [[p1.id, 50]]);
  assert.ok(o1 && o2);

  // انبار: o1 کامل (p2 ناموجود)، o2 هنوز در صف
  assert.equal((await call('POST', `/api/orders/${o1.id}/warehouse/accept`, { cookie: wh, body: {} })).status, 200);
  const full = (await call('GET', `/api/orders/${o1.id}`, { cookie: wh })).json.order;
  const items = full.items.map((i) => (i.productId === p2.id ? { itemId: i.id, outOfStock: true, deliveredKg: 0 } : { itemId: i.id, deliveredKg: 98.5 }));
  assert.equal((await call('POST', `/api/orders/${o1.id}/warehouse`, { cookie: wh, body: { items } })).status, 200);

  // تسویه فروش o1
  const fo = (await call('GET', `/api/orders/${o1.id}`, { cookie: sales })).json.order;
  assert.equal(fo.status, 'SETTLEMENT_PENDING');
  const st = await call('POST', `/api/orders/${o1.id}/settle`, { cookie: sales, body: {
    items: fo.items.map((i) => ({ itemId: i.id, unitPrice: i.productId === p2.id ? 0 : 1000000, cancelled: false })),
    settlementMethods:[{type:'CASH',amount:50000000},{type:'CREDIT',amount:48500000,reason:'معوق تست'}],
    signatureData: 'data:image/png;base64,' + 'A'.repeat(300), noFingerprintAllowed: true } });
  assert.equal(st.status, 200, JSON.stringify(st.json));

  const r = await call('GET', '/api/dashboard/products?days=30', { cookie: admin });
  assert.equal(r.status, 200);
  const { sales: S, orders: O, warehouse: W } = r.json;
  // سفارشات: p1 در دو سفارش، p2 در یک سفارش
  assert.equal(O.totalOrders, 2);
  assert.equal(O.rows[0].productId, p1.id);
  assert.equal(O.rows[0].orders, 2);
  assert.equal(O.rows.find((x) => x.productId === p2.id).orders, 1);
  // انبار: فقط o1، وزن نهایی 98.5 و یک قلم ناموجود
  assert.equal(W.orders, 1);
  assert.equal(W.totalKg, 98.5);
  assert.equal(W.outOfStock, 1);
  assert.equal(W.rows.find((x) => x.productId === p2.id).outOfStock, 1);
  // فروش: یک فاکتور، مبلغ 98.5 × 1,000,000
  assert.equal(r.json.settlements.totals.CASH,50000000);assert.equal(r.json.settlements.totals.CREDIT,48500000);assert.equal(r.json.settlements.totals.POS,0);assert.equal(r.json.settlements.invoices,1);
  assert.equal(S.invoices, 1);
  assert.equal(S.totalAmount, 98500000);
  assert.equal(S.rows[0].productId, p1.id);
  assert.equal(S.rows[0].kg, 98.5);
  const trend=(await call('GET','/api/dashboard/trends?days=7',{cookie:admin}));assert.equal(trend.status,200);assert.equal(trend.json.period.totalSales,98500000);assert.equal(trend.json.period.totalOrders,2);assert.equal(trend.json.period.points.length,7);assert.equal((await call('GET','/api/dashboard/trends?days=2',{cookie:admin})).status,400);assert.equal((await call('GET','/api/dashboard/trends?days=7&from=2024-02-30&compareFrom=2024-02-01',{cookie:admin})).status,400);assert.equal((await call('GET','/api/dashboard/trends',{cookie:sales})).status,403);assert.equal((await call('GET','/api/dashboard/trends')).status,401);
  // دسترسی و بازهٔ نامعتبر
  assert.equal((await call('GET', '/api/dashboard/products?days=999', { cookie: admin })).json.days, 30);
  assert.equal((await call('GET', '/api/dashboard/products', { cookie: sales })).status, 403);
  assert.equal((await call('GET', '/api/dashboard/products', { cookie: wh })).status, 403);
  assert.equal((await call('GET', '/api/dashboard/products')).status, 401);
});
test('مرورگر مدیریت: جدول تسویه واقعی از فاکتور نقدی و معوق',{skip:!process.env.BT_CHROMIUM_PATH,timeout:45000},async()=>{
 const {chromium}=require('playwright-core');const browser=await chromium.launch({executablePath:process.env.BT_CHROMIUM_PATH,args:['--no-sandbox','--disable-dev-shm-usage']});
 try{const ctx=await browser.newContext({viewport:{width:1440,height:900}});await ctx.addCookies([{name:'sid',value:adminCookie.split('=')[1],url:BASE}]);const page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto(BASE+'/',{waitUntil:'networkidle'});const card=page.locator('.t-settlements:not(.is-loading)');await card.waitFor();const cash=card.locator('tbody tr').filter({hasText:'نقدی'}),credit=card.locator('tbody tr').filter({hasText:'معوق'});assert.match(await cash.innerText(),/۵۰٬۰۰۰٬۰۰۰/);assert.match(await credit.innerText(),/۴۸٬۵۰۰٬۰۰۰/);assert.match(await card.innerText(),/وجه وصول‌شده نیستند/);const trend=page.locator('#dashboardTrends');try{await trend.locator('.trend-chart').first().waitFor({timeout:4000});}catch(e){throw Error('trend status='+await trend.innerText()+' controls='+JSON.stringify(await trend.locator('form').evaluate(f=>Array.from(f.elements).map(e=>[e.tagName,e.name,e.outerHTML])))+' errors='+JSON.stringify(errors)+' original='+e.message);}assert.equal(await trend.locator('.trend-chart').count(),2);assert.equal(await trend.locator('.trend-line').count(),4);assert.match(await trend.innerText(),/۹۸٬۵۰۰٬۰۰۰/);await trend.locator('select[name=days]').selectOption('7');await trend.locator('[data-trend-default]').click();await page.waitForFunction(()=>document.querySelector('#dashboardTrends .trend-details tbody')?.children.length===7);await trend.locator('summary').click();assert.equal(await trend.locator('tbody tr').count(),7);assert.match(await trend.locator('tbody').innerText(),/۹۸٬۵۰۰٬۰۰۰/);const from=trend.locator('[data-target=from]'),compare=trend.locator('[data-target=compareFrom]');await from.fill('1402/01/01');await compare.fill('1401/01/01');const response=page.waitForResponse(r=>r.url().includes('/api/dashboard/trends?')&&r.request().method()==='GET');await trend.locator('button[type=submit]').click();const custom=await response;assert.equal(custom.status(),200);const customData=await custom.json();assert.equal(customData.period.from,'2023-03-21');assert.equal(customData.comparison.from,'2022-03-21');await page.waitForFunction(()=>document.querySelector('#dashboardTrends [data-trend-status]')?.textContent==='');assert.equal(await trend.locator('tbody tr').count(),7);assert.match(await trend.locator('.trend-legend').innerText(),/۱۴۰۲/);await from.fill('1500/01/01');const badResponse=page.waitForResponse(r=>r.url().includes('/api/dashboard/trends?')&&r.request().method()==='GET');await trend.locator('button[type=submit]').click();assert.equal((await badResponse).status(),400);await trend.locator('[data-trend-status]').getByText(/نمودار قبلی حفظ شده است/).waitFor();assert.match(await trend.locator('.trend-legend').innerText(),/۱۴۰۲/);await page.route('**/api/dashboard/trends?*',async route=>{if(new URL(route.request().url()).searchParams.get('days')==='30')await new Promise(r=>setTimeout(r,700));await route.continue();});await trend.locator('select[name=days]').selectOption('30');await trend.locator('[data-trend-default]').click();await trend.locator('select[name=days]').selectOption('7');await trend.locator('[data-trend-default]').click();await page.waitForFunction(()=>document.querySelector('#dashboardTrends .trend-details tbody')?.children.length===7&&document.querySelector('#dashboardTrends [data-trend-status]')?.textContent==='');await page.waitForTimeout(850);assert.equal(await trend.locator('tbody tr').count(),7,'پاسخ دیرتر نباید بازه تازه‌تر را جایگزین کند');await page.unroute('**/api/dashboard/trends?*');await page.setViewportSize({width:320,height:800});const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1);assert.equal(overflow,false,'مقایسه در موبایل نباید صفحه را افقی کند');assert.deepEqual(errors,[]);}finally{await browser.close();}
});
