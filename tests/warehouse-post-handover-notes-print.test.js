'use strict';
// v37.51.0 — سه اصلاح کارتابل انبار:
// ۱) اصلاح وزن پس از تحویل به راننده/مشتری (نسخهٔ سند + سابقه)
// ۲) توضیحات سفارش در همهٔ اسناد نمایشی و چاپی مراحل انبار
// ۳) چاپ فاکتور سفارش‌های ارسال‌شده توسط پخش
const { test } = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const root = path.join(__dirname, '..');
const ui2 = fs.readFileSync(path.join(root, 'public/ui2.js'), 'utf8');
const app = fs.readFileSync(path.join(root, 'public/app.js'), 'utf8');
const routes = fs.readFileSync(path.join(root, 'lib/routes/document-edits.js'), 'utf8');

test('فرم آماده‌سازی و سربرگ سفارش انبار توضیحات سفارش را نمایش می‌دهند', () => {
  assert.match(ui2, /wh38-incoming-order-note/);
  // فرم آماده‌سازی هم بلوک توضیحات سفارش را نشان می‌دهد.
  assert.match(ui2, /۳ ارسال به تسویه فروش<\/span><\/div>\s*\$\{whOrderNotes\(o\.notes\)\}/);
  // فهرست ورودی همان ۵ ستون قبلی را نگه می‌دارد و توضیحات در جزئیات/فرم دیده می‌شود.
  const table = ui2.slice(ui2.indexOf('function wh38OrdersTable('), ui2.indexOf('function wh38Tabs('));
  assert.equal((table.match(/scope="col"/g) || []).length, 5);
});

test('سند تحویل‌شده، سند فروشگاه و گزارش‌ها توضیحات سفارش و ردیف را چاپ می‌کنند', () => {
  assert.match(ui2, /whDocumentProducts[\s\S]{0,900}whd-line-description[\s\S]{0,200}توضیح ردیف سفارش/);
  assert.match(ui2, /\$\{whDocumentProducts\([\s\S]{0,200}?\$\{whOrderNotes\(o\.notes\)\}/);
  assert.match(ui2, /whd-store-doc[\s\S]{0,4000}whOrderNotes\(o\.notes\)/);
});

test('برگهٔ ارسال پخش توضیحات سفارش را در نسخهٔ چاپی دارد', () => {
  // فاکتورها از سامانهٔ یادداشت چاپی فروش پیروی می‌کنند (انتخابی)؛ برگهٔ ارسال
  // پخش توضیحات سفارش و توضیحات انبار را چاپ می‌کند.
  assert.match(ui2, /const orderNotes=!printNotes&&String\(order\.notes\|\|''\)\.trim\(\)\?`<section class="whd-document-note whd-order-notes">/);
  assert.match(ui2, /\$\{printNotes\?salesPrintNotesHtml\(printNotes\):orderNotes\+documentNote\}/);
});

test('ردیف فاکتور صادرشدهٔ پخش دکمهٔ چاپ فاکتور دارد و به چاپ واقعی وصل است', () => {
  const start = ui2.indexOf('function transportIssuedInvoiceRow('), end = ui2.indexOf('function salesIssuedSearchText(', start);
  const row = ui2.slice(start, end);
  assert.match(row, /data-action="transport-invoice-print" data-id="\$\{esc\(o\.id\)\}"/);
  assert.match(row, /چاپ فاکتور/);
  assert.match(app, /if\(a==='transport-invoice-print'\)return transportDraftPrint\(el\.dataset\.id\)/);
});

test('اصلاح وزن پس از تحویل در بک‌اند و رابط انبار وجود دارد', () => {
  assert.match(routes, /route\('GET', '\/api\/warehouse\/post-handover-weights\/:id', \{ roles: \['warehouse', 'admin'\] \}/);
  assert.match(routes, /route\('POST', '\/api\/warehouse\/post-handover-weights\/:id'/);
  assert.match(routes, /POST_HANDOVER_WEIGHT_CORRECTED/);
  assert.match(routes, /postHandoverWeightCorrections/);
  assert.match(ui2, /data-action="wh-post-handover-weights"/);
  assert.match(ui2, /async function whPostHandoverWeightsOpen\(id\)/);
  assert.match(ui2, /'\/api\/warehouse\/post-handover-weights\/'\+encodeURIComponent\(id\)/);
  // فهرست تحویل‌شده توضیحات سفارش را بدون افزودن ستون جدید (۶ ستون ثابت) نشان می‌دهد.
  assert.match(ui2, /wh-delivered-row[\s\S]{0,1600}wh-delivered-note/);
  const deliveredTable = ui2.slice(ui2.indexOf('function whDeliveredTable('), ui2.indexOf('function whDocumentEditExpired('));
  const headings = [...deliveredTable.matchAll(/<th scope="col">([^<]+)<\/th>/g)].map(match => match[1]);
  assert.deepEqual(headings, ['شماره سفارش', 'شماره سند', 'نام مشتری', 'تاریخ', 'وضعیت', 'عملیات']);
});

test('سند تحویل به راننده وزن اصلاح‌شده و توضیحات سفارش/ردیف را نشان می‌دهد', () => {
  const orders = fs.readFileSync(path.join(root, 'lib/routes/orders.js'), 'utf8');
  const context = { require: name => name === '../business-day' ? require('../lib/business-day') : require(name), getProduct: () => ({ name: 'محصول' }) };
  vm.createContext(context);
  vm.runInContext(orders.slice(orders.indexOf('function warehouseDeliveredDocuments('), orders.indexOf("route('GET','/api/warehouse/delivered'")), context);
  const db = {
    customers: [{ id: 'c', name: 'مشتری', phone: '09120000000' }], users: [], audit: [],
    orderItems: [{ id: 'h1', orderId: 't', productId: 'p', warehouseStatus: 'DELIVERED', deliveredKg: 7.35 }],
    orders: [{
      id: 't', orderType: 'REMOTE', deliveryMode: 'DELIVERY', transportWorkflow: 1, customerId: 'c',
      status: 'SETTLEMENT_PENDING', warehouseCompletedAt: '2026-01-02T09:00:00Z', notes: 'بار اول دیر رسید',
      transportHandovers: {
        '0': {
          physicalHandoverConfirmed: true, handedOverAt: '2026-01-02T09:30:00Z',
          document: {
            id: 't', orderNo: 'R2', warehouseDocumentNo: 'W2', orderType: 'REMOTE', createdAt: '2026-01-02T08:00:00Z',
            completedAt: '2026-01-02T09:00:00Z', customerName: 'مشتری', notes: 'بار اول دیر رسید',
            items: [{ itemId: 'h1', productName: 'محصول', deliveredKg: 7.35, description: 'بار اول' }],
          },
        },
      },
    }],
  };
  const doc = context.warehouseDeliveredDocuments(db).find(row => row.id === 't');
  assert.equal(doc.items[0].deliveredKg, 7.35, 'وزن اصلاح‌شدهٔ سند تحویل باید مبنا باشد');
  assert.equal(doc.items[0].description, 'بار اول');
  assert.equal(doc.notes, 'بار اول دیر رسید');
});
