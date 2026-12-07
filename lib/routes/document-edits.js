'use strict';
// Controlled edits for finalized warehouse documents and sales invoices.
// The original seven-day clock is never reset by a correction; each version is
// retained in the append-only audit trail and the linked document history.
const { atomicRoute: route, fail, normalizeRole } = require('../http');
const store = require('../store');
const validate = require('../validate');
const transaction = require('../transport-transaction');
const { getProduct, enrichOrder, createNotification, notifyStore } = require('../domain');
const { EDIT_WINDOW_MS, documentEditExpiry, withinDocumentEditWindow } = require('../document-edit-window');
const ADMIN = 'admin';
const clone = value => JSON.parse(JSON.stringify(value));
const active = item => item && item.itemStatus !== 'CANCELLED';
const moneyRound = value => Math.round(Number(value || 0));

function getOrder(db, id) {
  const order = db.orders.find(row => row.id === id);
  if (!order) fail(404, 'سفارش یافت نشد.');
  return order;
}
function paymentFor(db, orderId, paymentId) {
  const payment = db.payments.find(row => row.id === paymentId && row.orderId === orderId);
  if (!payment) fail(404, 'فاکتور یا سند فروش پیدا نشد.');
  return payment;
}
function isAdmin(user) { return normalizeRole(user?.roleCode) === ADMIN; }
function assertWithinWindow(baseAt, user, field = 'سند') {
  const stamp = Date.parse(baseAt || '');
  if (!Number.isFinite(stamp)) {
    if (isAdmin(user)) return null; // Missing legacy timestamps require an explicit manager override.
    fail(409, `زمان صدور ${field} برای تعیین مهلت ویرایش ثبت نشده است؛ بررسی مدیر لازم است.`);
  }
  const expiresAt = stamp + EDIT_WINDOW_MS;
  if (!withinDocumentEditWindow(baseAt) && !isAdmin(user)) fail(403, `مهلت ۷ روزهٔ ویرایش ${field} تمام شده است؛ فقط مدیر سیستم می‌تواند آن را اصلاح کند.`);
  return new Date(expiresAt).toISOString();
}
function documentEdit(order, paymentId) {
  const rows = Array.isArray(order.documentEdits) ? order.documentEdits : [];
  return rows.slice().reverse().find(row => row.paymentId === paymentId) || null;
}
function pendingWarehouseEdit(order, paymentId) {
  const edit = documentEdit(order, paymentId);
  return edit?.status === 'PENDING_WAREHOUSE' ? edit : null;
}
function activeEdit(order, paymentId) {
  const edit = documentEdit(order, paymentId);
  return edit && ['PENDING_WAREHOUSE', 'PENDING_SALES_REVIEW'].includes(edit.status) ? edit : null;
}
function findDispatch(order, payment) {
  const run = Number(payment.deliveryRun) || 0;
  return [...(Array.isArray(order.dispatches) ? order.dispatches : []), order.dispatch]
    .find(row => row && (Number(row.run) || 0) === run) || null;
}
// A store delivery, including legacy deliveries, is a physical historical
// event. Once delivered only its document weight may be corrected.
function deliveredStoreDocument(order, payment) {
  if (order.orderType !== 'STORE') return false;
  const run = String(Number(payment.deliveryRun) || 0), trip = order.transportStoreTrips?.[run];
  if (trip?.storeReceiptConfirmedAt) return true;
  const dispatch = findDispatch(order, payment);
  return !!dispatch && ['DELIVERED', 'SALES_FINALIZED', 'CLOSED'].includes(dispatch.status);
}
function storeDocument(db, order, payment) {
  const run = Number(payment.deliveryRun);
  if (order.orderType !== 'STORE' || ![1, 2].includes(run)) return null;
  return require('../store-run-print').warehouseServiceDocument(db, order, run, getProduct);
}
function warehouseDocument(db, order, payment, { includePending = false } = {}) {
  if (order.orderType === 'STORE') return storeDocument(db, order, payment);
  const docs = require('./orders').warehouseDeliveredDocuments(db, { includePendingEdits: includePending });
  return docs.find(doc => doc.id === order.id) || null;
}
function warehouseDocumentTimestamp(order, payment, doc) {
  if (order.orderType === 'STORE') {
    const run = String(Number(payment.deliveryRun) || 0);
    const shipment = order.storeRunOps?.[`r${run}Shipment`];
    const dispatch = findDispatch(order, payment);
    return shipment?.sentAt || dispatch?.sentAt || payment.verifiedAt || order.warehouseCompletedAt || doc?.sentAt || '';
  }
  return order.warehouseCompletedAt || doc?.completedAt || '';
}
function paymentTimestamp(order, payment) {
  return payment.verifiedAt || payment.createdAt || order.transportInvoice?.closedAt || order.warehouseCompletedAt || '';
}
function productLine(line, item) {
  return {
    itemId: String(line.itemId || item?.id || ''),
    productId: String(line.productId || item?.productId || ''),
    productName: String(line.productName || getProduct(item?.productId)?.name || '—'),
    deliveredKg: line.outOfStock ? 0 : Number(line.deliveredKg || 0),
    outOfStock: !!line.outOfStock,
    requestedQty: line.requestedQty ?? item?.requestedQty ?? null,
    requestedUnit: line.requestedUnit ?? item?.requestedUnit ?? '',
    description: line.description ?? item?.description ?? '',
    weighings: Array.isArray(line.weighings) ? clone(line.weighings) : null,
    missingWeighings: !!line.missingWeighings,
  };
}
function documentLines(doc, order, db) {
  const items = db.orderItems.filter(row => row.orderId === order.id);
  const byId = new Map(items.map(row => [row.id, row]));
  const lines = Array.isArray(doc?.lines) ? doc.lines : (Array.isArray(doc?.items) ? doc.items : []);
  return lines.map(line => productLine(line, byId.get(String(line.itemId || ''))));
}
function assertSpecialPaymentUnchanged(payment) {
  if (payment.writeOffType || (payment.settlementMethods || []).some(m=>m.type === 'EMPLOYEE_VOUCHER')) fail(409,'اصلاح فاکتور بن پرسنل، اهدائی یا مصرفی در این مسیر پشتیبانی نمی‌شود؛ مدیر باید بررسی کند.');
}
function assertEditableInvoice(order, payment, user) {
  assertSpecialPaymentUnchanged(payment);
  if (order.orderType === 'STORE') fail(409, 'سند فروشگاه مبلغ و تسویه ندارد؛ اصلاح آن از مسیر انبار انجام می‌شود.');
  if (activeEdit(order, payment.id)?.status === 'PENDING_WAREHOUSE') fail(409, 'این فاکتور برای اصلاح وزن/محصول به انبار ارسال شده است و تا بازگشت سند قابل ویرایش فروش نیست.');
  return assertWithinWindow(paymentTimestamp(order, payment), user, 'فاکتور فروش');
}
// قلم «عدم موجودی» انبار در فاکتور تسویه ردیف ندارد؛ نه قیمت می‌گیرد و نه در
// اصلاح سند فاکتور دیده می‌شود. اصلاح سند انبار همچنان وضعیت موجودی را حفظ می‌کند.
const unavailable = item => item && (item.itemStatus === 'OUT_OF_STOCK' || (item.warehouseStatus === 'OUT_OF_STOCK' && Number(item.deliveredKg || 0) <= 0));
function activePaymentLines(db, order, payment) {
  const items = db.orderItems.filter(row => row.orderId === order.id && active(row));
  const byId = new Map(items.map(row => [row.id, row]));
  const dispatch = findDispatch(order, payment);
  const dispatchLines = new Map((dispatch?.lines || []).map(row => [row.itemId, row]));
  const transportLines = new Map((order.transportInvoice?.priceLines || []).map(row => [row.itemId, row]));
  if (Array.isArray(payment.priceLines) && payment.priceLines.length) {
    return payment.priceLines.map(line => {
      const item = byId.get(String(line.itemId));
      if (!item || !line.itemId) fail(409, 'شناسهٔ قلم در فاکتور موجود نیست؛ ویرایش قیمت نیازمند بررسی مدیر است.');
      const dispatchLine = dispatchLines.get(item.id);
      const transportLine = transportLines.get(item.id);
      const rawKg = dispatch?.shipmentWeights?.[item.id] ?? dispatchLine?.deliveredKg ?? transportLine?.deliveredKg ?? line.deliveredKg ?? item.deliveredKg;
      const grossKg = Number(rawKg || 0);
      const returnKg = Number(dispatchLine?.returnKg ?? line.returnKg ?? 0);
      const shortageKg = Number(dispatchLine?.shortageKg ?? line.shortageKg ?? 0);
      return { line, item, dispatchLine, grossKg, returnKg, shortageKg, unitPrice: Number(line.unitPrice ?? item.unitPrice ?? 0) };
    });
  }
  let scoped = items.filter(item => !unavailable(item));
  if (dispatch?.shipmentItemIds?.length) {
    const ids = new Set(dispatch.shipmentItemIds);
    scoped = items.filter(item => ids.has(item.id));
  }
  if (!scoped.length) fail(409, 'قلم قابل ویرایشی در فاکتور پیدا نشد.');
  return scoped.map(item => {
    const dispatchLine = dispatchLines.get(item.id);
    const rawKg = dispatch?.shipmentWeights?.[item.id] ?? dispatchLine?.deliveredKg ?? item.deliveredKg;
    return { line: null, item, dispatchLine, grossKg: Number(rawKg || 0), returnKg: Number(dispatchLine?.returnKg || 0), shortageKg: Number(dispatchLine?.shortageKg || 0), unitPrice: Number(item.unitPrice || 0) };
  });
}
function preserveCheckStates(methods, oldMethods) {
  const prior = Array.isArray(oldMethods) ? oldMethods : [];
  return methods.map(row => {
    if (row.type !== 'CHECK') return row;
    const match = prior.find(old => old.type === 'CHECK' && old.bank === row.bank && old.checkNumber === row.checkNumber && Number(old.amount) === Number(row.amount));
    return match?.checkStatus ? { ...row, checkStatus: match.checkStatus } : row;
  });
}
function cleanInvoiceSettlementMethods(db, payment, input, total) {
  const devices = [...(db.paymentDevices || [])], oldMethods = Array.isArray(payment.settlementMethods) ? payment.settlementMethods : [];
  for (const old of oldMethods.filter(row => row.type === 'POS' && row.deviceId && row.deviceSnapshot)) {
    const unchanged = input.some(row => row?.type === 'POS' && row.deviceId === old.deviceId && Number(row.amount) === Number(old.amount) && String(row.reference || '') === String(old.reference || ''));
    if (!unchanged) continue;
    const index = devices.findIndex(row => row.id === old.deviceId);
    const archived = { ...old.deviceSnapshot, id: old.deviceId, isActive: true };
    if (index >= 0 && !devices[index].isActive) devices[index] = archived;
    else if (index < 0) devices.push(archived);
  }
  const clean = require('../settlement-methods').cleanRows(input || [], total, { ...db, paymentDevices: devices });
  return preserveCheckStates(clean, oldMethods);
}
function reconcileDebtAccount(db, order, payment, methods, adjustment, user) {
  let account = payment.debtAccount ? clone(payment.debtAccount) : null;
  if(account)require('../customer-debts').amounts(account);
  const receipts = Array.isArray(account?.receipts) ? account.receipts : [];
  const initial = methods.reduce((sum, row) => sum + (row.type === 'CREDIT' || row.type === 'CHECK' ? Number(row.amount) : 0), 0);
  if (!account) {
    if (!initial && !adjustment) return undefined;
    const customerId=require('../customer-debts').customerId(db,order);
    if(!customerId||!db.customers.some(c=>c.id===customerId))fail(409,'برای ثبت مانده، سفارش باید به پروندهٔ معتبر مشتری متصل باشد.');
    account={customerId,initial,receipts:[]};
  }
  const currentCustomer=require('../customer-debts').customerId(db,order);
  if(!currentCustomer||account.customerId!==currentCustomer||!db.customers.some(c=>c.id===currentCustomer))fail(409,'پروندهٔ مشتری سفارش یا حساب مالی معتبر نیست؛ بررسی مدیر لازم است.');
  const linked = receipts.filter(row => Number.isInteger(row.settlementMethodIndex));
  for (const receipt of linked) {
    const index = methods.findIndex(row => row.type === 'CHECK' && row.bank === receipt.bank && row.checkNumber === receipt.checkNumber && row.dueDate === receipt.dueDate && Number(row.amount) === Number(receipt.amount));
    if (index < 0) fail(409, 'چک ثبت‌شده یا وضعیت وصول آن قابل حذف/تغییر نیست؛ برای اصلاح سوابق مالی با مدیر هماهنگ کنید.');
    receipt.settlementMethodIndex = index;
    if (methods[index].checkStatus && methods[index].checkStatus !== receipt.status) methods[index] = { ...methods[index], checkStatus: receipt.status };
  }
  methods.forEach((method,index)=>{
    if(method.type!=='CHECK'||linked.some(row=>row.settlementMethodIndex===index))return;
    const status=method.checkStatus||'PENDING';
    receipts.push({...method,id:store.uid(),status,settlementMethodIndex:index,createdAt:store.nowIso(),createdBy:user.id,createdByName:user.fullName||user.username||''});
  });
  account.receipts=receipts;
  account.initial = initial;
  account.adjustment = adjustment;
  require('../customer-debts').amounts(account); // validates pending cheques and preserves recorded receipts
  return account;
}
function uniqueChecks(methods) {
  const seen = new Set();
  for (const row of methods.filter(method => method.type === 'CHECK')) {
    const key = `${row.bank}\0${row.checkNumber}`;
    if (seen.has(key)) fail(400, 'چک تکراری در روش‌های تسویه مجاز نیست.');
    seen.add(key);
  }
}
function updateDispatchInvoice(order, payment, lines, totals, methods) {
  const dispatch = findDispatch(order, payment);
  if (!dispatch) return;
  const byId = new Map(lines.map(row => [row.item.id, row]));
  dispatch.lines = (dispatch.lines || []).map(row => {
    const edit = byId.get(row.itemId);
    if (!edit) return row;
    const grossAmount = moneyRound(edit.grossKg * edit.unitPrice);
    const returnAmount = moneyRound(edit.returnKg * edit.unitPrice);
    const netKg = Math.max(0, +(edit.grossKg - edit.returnKg - edit.shortageKg).toFixed(3));
    return { ...row, productName: getProduct(edit.item.productId)?.name || row.productName, deliveredKg: edit.grossKg, unitPrice: edit.unitPrice, grossAmount, returnAmount, amountDue: Math.max(0, grossAmount - returnAmount), netKg };
  });
  dispatch.priceLines = lines.map(row => ({ itemId: row.item.id, productName: getProduct(row.item.productId)?.name || '—', deliveredKg: row.grossKg, unitPrice: row.unitPrice, amount: moneyRound(row.grossKg * row.unitPrice) }));
  Object.assign(dispatch, { subtotalAmount: totals.subtotalAmount, discountAmount: totals.discountAmount, additionsAmount: totals.additionsAmount, approvedTotalAmount: totals.grossAmount, grossAmount: totals.grossAmount, returnDeduction: totals.returnDeduction, amountDue: totals.totalAmount, settlementMethods: methods });
}
function totalsForInvoice(lines, payment, body, { allowDepositOverpayment = false } = {}) {
  const subtotal = lines.reduce((sum, row) => sum + moneyRound(row.grossKg * row.unitPrice), 0);
  if (!Number.isSafeInteger(subtotal) || subtotal > validate.MAX_MONEY) fail(400, 'جمع اقلام فاکتور از حد مجاز بیشتر است.');
  const discountAmount = body.discountAmount === undefined ? Number(payment.discountAmount || 0) : validate.number(body.discountAmount, { field: 'تخفیف', min: 0, max: validate.MAX_MONEY });
  const additionsAmount = body.additionsAmount === undefined ? Number(payment.additionsAmount || 0) : validate.number(body.additionsAmount, { field: 'اضافات', min: 0, max: validate.MAX_MONEY });
  const gross = validate.settlementAmounts(subtotal, { discountAmount, additionsAmount }).totalAmount;
  const returnDeduction = lines.reduce((sum, row) => sum + moneyRound(row.returnKg * row.unitPrice), 0);
  const totalAmount = Math.max(0, gross - returnDeduction);
  if (!Number.isSafeInteger(totalAmount) || totalAmount > validate.MAX_MONEY) fail(400, 'مبلغ نهایی فاکتور از حد مجاز بیشتر است.');
  const depositAmount = Number(payment.depositAmount || 0);
  const depositExcessAmount = Math.max(0, depositAmount - totalAmount);
  if (depositExcessAmount > 0 && !allowDepositOverpayment) fail(409, 'مبلغ فاکتور از بیعانه لحاظ‌شده کمتر شده است؛ بازپرداخت اضافه‌بیعانه را جداگانه ثبت کنید.');
  return { subtotalAmount: subtotal, discountAmount, additionsAmount, grossAmount: gross, returnDeduction, totalAmount, amountDue: Math.max(0, totalAmount - depositAmount), depositExcessAmount };
}
function updateInvoicePriceLines(payment, lines) {
  if (!Array.isArray(payment.priceLines) || !payment.priceLines.length) return;
  const byId = new Map(lines.map(row => [row.item.id, row]));
  payment.priceLines = payment.priceLines.map(line => {
    const row = byId.get(String(line.itemId));
    if (!row) return line;
    const netKg = Math.max(0, +(row.grossKg - row.returnKg - row.shortageKg).toFixed(3));
    const amount = moneyRound(Math.max(0, row.grossKg - row.returnKg) * row.unitPrice);
    return { ...line, productName: getProduct(row.item.productId)?.name || line.productName, deliveredKg: netKg, unitPrice: row.unitPrice, amount, returnKg: row.returnKg };
  });
}
function paymentEditSnapshot(payment) {
  const keys = ['priceLines', 'subtotalAmount', 'discountAmount', 'additionsAmount', 'grossAmount', 'returnDeduction', 'totalAmount', 'amountDue', 'depositAmount', 'depositExcessAmount', 'settlementMethods', 'debtAccount', 'settlementReviewRequired', 'settlementReviewRequiredAt', 'settlementReviewReason'];
  return clone(Object.fromEntries(keys.filter(key => payment[key] !== undefined).map(key => [key, payment[key]])));
}
function recordEditSnapshot(payment, kind, user, before, now) {
  const history = Array.isArray(payment.documentEditHistory) ? payment.documentEditHistory : [];
  history.push({ kind, at: now, by: user.id, byName: user.fullName || user.username || '', before: clone(before), after: paymentEditSnapshot(payment) });
  payment.documentEditHistory = history;
}
function updateWarehousePayment(db, order, payment, oldLines, newLines, edit, user, ctx) {
  if (order.orderType === 'STORE') {
    if (Array.isArray(payment.priceLines)) {
      const byId = new Map(newLines.map(row => [row.itemId, row]));
      payment.priceLines = payment.priceLines.map(line => {
        const row = byId.get(String(line.itemId));
        return row ? { ...line, productName: row.productName, deliveredKg: row.outOfStock ? 0 : row.deliveredKg } : line;
      });
    }
    return;
  }
  const before = paymentEditSnapshot(payment);
  const oldById = new Map(oldLines.map(row => [row.itemId, row]));
  const newById = new Map(newLines.map(row => [row.itemId, row]));
  const rows = activePaymentLines(db, order, payment);
  const recalculated = rows.map(row => {
    const nextDoc = newById.get(row.item.id);
    const previousDoc = oldById.get(row.item.id);
    if (!nextDoc || !previousDoc) return row;
    const grossKg = nextDoc.outOfStock ? 0 : Number(nextDoc.deliveredKg);
    return { ...row, grossKg, unitPrice: Number(row.unitPrice || 0), returnKg: Math.min(Number(row.returnKg || 0), grossKg), shortageKg: Math.min(Number(row.shortageKg || 0), Math.max(0, grossKg - Number(row.returnKg || 0))) };
  });
  for (const row of recalculated) {
    const item = row.item;
    if (Number.isFinite(Number(item.unitPrice))) item.finalAmount = moneyRound(row.grossKg * Number(item.unitPrice || 0));
  }
  const totals = totalsForInvoice(recalculated, payment, {}, { allowDepositOverpayment: true });
  Object.assign(payment, totals, { settlementReviewRequired: true, settlementReviewRequiredAt: store.nowIso() });
  updateInvoicePriceLines(payment, recalculated);
  updateDispatchInvoice(order, payment, recalculated, totals, payment.settlementMethods || []);
  if (order.transportInvoice?.priceLines && !payment.deliveryRun) {
    const byId = new Map(recalculated.map(row => [row.item.id, row]));
    order.transportInvoice.priceLines = order.transportInvoice.priceLines.map(line => {
      const row = byId.get(String(line.itemId));
      return row ? { ...line, productName: getProduct(row.item.productId)?.name || line.productName, deliveredKg: row.grossKg, unitPrice: row.unitPrice, amount: moneyRound(row.grossKg * row.unitPrice) } : line;
    });
    order.transportInvoice.subtotalAmount = totals.subtotalAmount;
    order.transportInvoice.totalAmount = totals.grossAmount;
  }
  payment.settlementReviewReason = 'وزن یا محصول سند انبار اصلاح شده است؛ روش تسویه و ماندهٔ فاکتور را بازبینی کنید.';
  recordEditSnapshot(payment, 'WAREHOUSE', user, before, store.nowIso());
  edit.status = 'PENDING_SALES_REVIEW';
  edit.warehouseCompletedAt = store.nowIso();
  edit.warehouseCompletedBy = user.id;
  edit.correctedItems = clone(newLines);
  createNotification('sales', 'WAREHOUSE_DOCUMENT_EDITED', 'order', order.id, `اصلاح سند انبار سفارش ${order.orderNo || '—'} انجام شد؛ فاکتور برای بازبینی روش تسویه و مانده برگشت.`);
  store.audit(user, 'WAREHOUSE_DOCUMENT_EDITED', 'order', order.id, {
    paymentId: payment.id, invoiceNumber: payment.invoiceNumber, warehouseDocumentNo: edit.warehouseDocumentNo,
    items: newLines.map(row => ({ itemId: row.itemId, productId: row.productId, productName: row.productName, status: row.outOfStock ? 'OUT_OF_STOCK' : 'DELIVERED', deliveredKg: row.deliveredKg, weighings: row.weighings, requestedQty: row.requestedQty, requestedUnit: row.requestedUnit, description: row.description })),
    totalAmount: payment.totalAmount, amountDue: payment.amountDue,
  }, ctx);
}
function applyWarehouseCorrection(db, order, payment, edit, newLines, user, ctx) {
  const doc = warehouseDocument(db, order, payment, { includePending: true });
  if (!doc) fail(409, 'سند انبار اصلی پیدا نشد؛ این درخواست باید توسط مدیر بررسی شود.');
  const oldLines = documentLines(doc, order, db);
  const oldById = new Map(oldLines.map(row => [row.itemId, row]));
  const newById = new Map(newLines.map(row => [row.itemId, row]));
  if (order.orderType === 'STORE') {
    const run = Number(payment.deliveryRun);
    const SR = require('../store-runs');
    const shipment = order.storeRunOps?.[`r${run}Shipment`];
    const dispatch = findDispatch(order, payment);
    const preservePhysical = deliveredStoreDocument(order, payment);
    order.storeDocumentCorrections ||= {};
    order.storeDocumentCorrections[String(run)] = clone(newLines);
    for (const row of newLines) {
      const item = db.orderItems.find(line => line.id === row.itemId && line.orderId === order.id);
      if (!item) fail(409, 'قلم سفارش فروشگاه دیگر پیدا نمی‌شود.');
      const kg = row.outOfStock ? 0 : Number(row.deliveredKg);
      item[`runR${run}CorrectedKg`] = kg;
      item.deliveredKg = SR.runTotalKg(item);
      if (shipment && !preservePhysical) shipment.weights = { ...(shipment.weights || {}), [item.id]: kg };
      if (dispatch && !preservePhysical) dispatch.shipmentWeights = { ...(dispatch.shipmentWeights || {}), [item.id]: kg };
    }
    const total = db.orderItems.filter(item => item.orderId === order.id && active(item)).reduce((sum, item) => sum + SR.runTotalKg(item), 0);
    order.warehouseDocumentEditHistory ||= [];
    order.warehouseDocumentEditHistory.push({ paymentId: payment.id, at: store.nowIso(), by: user.id, before: oldLines, after: clone(newLines) });
    order.warehouseDocumentEditHistory = order.warehouseDocumentEditHistory.slice(-25);
    edit.status = 'COMPLETED'; edit.warehouseCompletedAt = store.nowIso(); edit.warehouseCompletedBy = user.id; edit.correctedItems = clone(newLines);
    if (preservePhysical) {
      // Previously opened referrals still need an independent store receipt.
      const r = { id: store.uid(), run, status: 'PENDING_RECEIPT', reason: edit.reason, requestedAt: edit.requestedAt, requestedBy: edit.requestedBy, warehouseDocumentNo: edit.warehouseDocumentNo, originalItems: clone(oldLines), proposedItems: clone(oldLines), correctedItems: clone(newLines), warehouseCompletedAt: edit.warehouseCompletedAt, warehouseCompletedBy: user.id, legacyEditId: edit.id };
      order.storeWeightCorrections = [...(order.storeWeightCorrections || []), r];
      notifyStore(order, 'STORE_WEIGHT_CORRECTION_UPDATE', `سند اصلاح‌شده سفارش ${order.orderNo || '—'} برای تأیید دریافت به فروشگاه ارسال شد.`, run);
    }
    store.audit(user, 'WAREHOUSE_DOCUMENT_EDITED', 'order', order.id, { paymentId: payment.id, warehouseDocumentNo: edit.warehouseDocumentNo, run, items: newLines.map(row => ({ itemId: row.itemId, productId: row.productId, productName: row.productName, status: row.outOfStock ? 'OUT_OF_STOCK' : 'DELIVERED', deliveredKg: row.deliveredKg, requestedQty: row.requestedQty, requestedUnit: row.requestedUnit })), totalDeliveredKg: +total.toFixed(3) }, ctx);
    createNotification('sales', 'WAREHOUSE_DOCUMENT_EDITED', 'order', order.id, `اصلاح سند وزنی فروشگاه ${order.orderNo || '—'}، سرویس ${run === 2 ? 'دوم' : 'اول'} انجام شد.`);
  } else {
    for (const row of newLines) {
      const item = db.orderItems.find(line => line.id === row.itemId && line.orderId === order.id);
      if (!item) fail(409, 'قلم سفارش دیگر پیدا نمی‌شود.');
      item.productId = row.productId;
      item.deliveredKg = row.outOfStock ? 0 : Number(row.deliveredKg);
      item.warehouseStatus = row.outOfStock ? 'OUT_OF_STOCK' : 'DELIVERED';
      if (item.itemStatus !== 'CANCELLED') item.itemStatus = row.outOfStock ? 'OUT_OF_STOCK' : 'DELIVERED';
      item.warehouseWeighings = row.weighings;
      if (row.weighings === null) item.warehouseWeighings = null;
      const matching = order.pickupHandover?.document?.items || order.transportHandovers?.['0']?.document?.items;
      if (Array.isArray(matching)) {
        const saved = matching.find(line => line.itemId === item.id);
        if (saved) Object.assign(saved, { productId: row.productId, productName: row.productName, deliveredKg: item.deliveredKg, outOfStock: row.outOfStock, weighings: row.weighings, missingWeighings: row.missingWeighings });
      }
      if (Number.isFinite(Number(item.unitPrice))) item.finalAmount = moneyRound(Number(item.deliveredKg) * Number(item.unitPrice || 0));
    }
    order.warehouseDocumentEditHistory ||= [];
    order.warehouseDocumentEditHistory.push({ paymentId: payment.id, at: store.nowIso(), by: user.id, before: oldLines, after: clone(newLines) });
    order.warehouseDocumentEditHistory = order.warehouseDocumentEditHistory.slice(-25);
    edit.status = 'PENDING_SALES_REVIEW';
    edit.warehouseCompletedAt = store.nowIso(); edit.warehouseCompletedBy = user.id; edit.correctedItems = clone(newLines);
    updateWarehousePayment(db, order, payment, oldLines, newLines, edit, user, ctx);
  }
  order.updatedAt = store.nowIso();
  return doc;
}
function normalizedCorrection(body, edit, doc, order, db) {
  const incoming = Array.isArray(body.items) ? body.items : null;
  if (!incoming || incoming.length !== edit.items.length) fail(400, 'وزن و محصول همهٔ ردیف‌های سند را ارسال کنید.');
  const original = new Map(edit.items.map(row => [row.itemId, row]));
  const seen = new Set();
  return incoming.map(row => {
    if (deliveredStoreDocument(order, { deliveryRun: edit.run }) && (!row || typeof row !== 'object' || Array.isArray(row) || Object.keys(row).some(key => !['itemId','productId','deliveredKg','outOfStock'].includes(key)))) fail(400, 'پس از تحویل فقط وزن سند قابل اصلاح است.');
    const id = String(row?.itemId || '');
    if (!id || seen.has(id) || !original.has(id)) fail(400, 'ردیف محصول تکراری یا خارج از سند است.');
    seen.add(id);
    const old = original.get(id);
    const item = db.orderItems.find(line => line.id === id && line.orderId === order.id);
    if (!item) fail(409, 'قلم سند حذف یا جابه‌جا شده است؛ بررسی مدیر لازم است.');
    const productId = String(row.productId || old.productId || item.productId);
    if (deliveredStoreDocument(order, { deliveryRun: edit.run }) && productId !== old.productId) fail(409, 'پس از تحویل سفارش فروشگاه فقط وزن سند قابل اصلاح است؛ محصول قابل تغییر نیست.');
    const product = db.products.find(p => p.id === productId && (p.isActive || productId === old.productId));
    if (!product) fail(400, 'محصول جدید باید معتبر و فعال باشد؛ محصول غیرفعال فقط در صورت حفظ محصول قبلی مجاز است.');
    const outOfStock = row.outOfStock === true;
    if (outOfStock !== !!old.outOfStock) fail(400, 'وضعیت موجودی در اصلاح سند قابل تغییر نیست؛ فقط محصول یا وزن اصلاح می‌شود.');
    const kg = outOfStock ? 0 : validate.number(row.deliveredKg, { field: 'وزن تحویلی اصلاح‌شده', min: 0.001, max: validate.MAX_QTY });
    if (Math.abs(kg * 1000 - Math.round(kg * 1000)) > 1e-7) fail(400, 'وزن تحویلی حداکثر سه رقم اعشار دارد.');
    if (deliveredStoreDocument(order, { deliveryRun: edit.run })) {
      const physical = (findDispatch(order, { deliveryRun: edit.run })?.lines || []).find(line => line.itemId === id);
      if (physical && kg < Number(physical.returnKg || 0) + Number(physical.shortageKg || 0)) fail(409, 'وزن اصلاح‌شده نمی‌تواند از مجموع مرجوعی و کسری ثبت‌شده کمتر باشد.');
    }
    const weightChanged = Math.abs(Number(old.deliveredKg || 0) - kg) > 1e-7 || old.outOfStock !== outOfStock;
    const productChanged = productId !== old.productId;
    return {
      ...old, itemId: id, productId, productName: deliveredStoreDocument(order, { deliveryRun: edit.run }) ? old.productName : product.name, deliveredKg: kg, outOfStock,
      // Old tare batches remain in edit history, but are not falsely presented as a weighing for a changed weight.
      weighings: weightChanged ? null : old.weighings,
      missingWeighings: weightChanged ? true : old.missingWeighings,
      ...(productChanged ? { correctionNote: 'محصول در نسخهٔ اصلاح‌شده تغییر کرده است.' } : {}),
    };
  });
}

route('GET', '/api/sales/orders/:orderId/invoices/:paymentId/edit', { roles: ['sales', 'admin'] }, ctx => {
  const db = store.get(), order = getOrder(db, ctx.params.orderId), payment = paymentFor(db, order.id, ctx.params.paymentId);
  assertSpecialPaymentUnchanged(payment);
  if (order.orderType === 'STORE') fail(409, 'سند فروشگاه فقط اصلاح وزن/محصول دارد و از مسیر صف انبار ویرایش می‌شود.');
  const baseAt = paymentTimestamp(order, payment), stamp = Date.parse(baseAt || '');
  const expiresAt = Number.isFinite(stamp) ? new Date(stamp + EDIT_WINDOW_MS).toISOString() : null;
  const currentEdit = documentEdit(order, payment.id);
  const waitingForWarehouse = currentEdit?.status === 'PENDING_WAREHOUSE';
  const canEdit = !waitingForWarehouse && (isAdmin(ctx.user) || withinDocumentEditWindow(baseAt));
  const lines = activePaymentLines(db, order, payment).map(row => ({
    itemId: row.item.id, productId: row.item.productId, productName: getProduct(row.item.productId)?.name || '—',
    deliveredKg: row.grossKg, unitPrice: row.unitPrice, returnKg: row.returnKg, shortageKg: row.shortageKg,
    amount: moneyRound(Math.max(0, row.grossKg - row.returnKg) * row.unitPrice),
  }));
  const customer = order.orderType === 'STORE' && Object.hasOwn(order,'customerName') ? {name:order.customerName,phone:order.customerPhone} : db.customers.find(row => row.id === order.customerId);
  return { status: 200, body: {
    canEdit, expiresAt, serverNow: store.nowIso(), waitingForWarehouse,
    edit: currentEdit ? { status: currentEdit.status, reason: currentEdit.reason || '', warehouseCompletedAt: currentEdit.warehouseCompletedAt || null } : null,
    order: { id: order.id, orderNo: order.orderNo, status: order.status, customerName: customer?.name || order.storeName || '—', customerPhone: customer?.phone || '' },
    payment: {
      id: payment.id, invoiceNumber: payment.invoiceNumber, deliveryRun: payment.deliveryRun || null,
      verifiedAt: payment.verifiedAt || payment.createdAt || null,
      subtotalAmount: payment.subtotalAmount || 0, discountAmount: payment.discountAmount || 0,
      additionsAmount: payment.additionsAmount || 0, grossAmount: payment.grossAmount || payment.totalAmount || 0,
      returnDeduction: payment.returnDeduction || 0, totalAmount: payment.totalAmount || 0,
      amountDue: payment.amountDue ?? payment.totalAmount ?? 0, depositAmount: payment.depositAmount || 0,
      settlementMethods: clone(payment.settlementMethods || []),
      accountSummary: payment.debtAccount ? require('../customer-debts').amounts(payment.debtAccount) : null,
      settlementReviewRequired: !!payment.settlementReviewRequired,
      settlementReviewReason: payment.settlementReviewReason || '',
    },
    lines,
  } };
});

route('POST', '/api/sales/orders/:orderId/invoices/:paymentId/warehouse-edit', { roles: ['sales', 'admin'] }, ctx => transaction(() => {
  const db = store.get(), order = getOrder(db, ctx.params.orderId), payment = paymentFor(db, order.id, ctx.params.paymentId);
  assertSpecialPaymentUnchanged(payment);
  if (deliveredStoreDocument(order, payment)) fail(409, 'پس از تحویل، درخواست اصلاح وزن باید توسط فروشگاه ثبت و از مسیر بررسی فروش و انبار پیگیری شود.');
  const doc = warehouseDocument(db, order, payment);
  if (!doc) fail(409, 'سند انبار این فاکتور در دسترس نیست.');
  const baseAt = warehouseDocumentTimestamp(order, payment, doc);
  const expiresAt = assertWithinWindow(baseAt, ctx.user, 'سند انبار');
  if (activeEdit(order, payment.id)) fail(409, 'برای این سند یک درخواست ویرایش باز است؛ ابتدا همان درخواست را تکمیل کنید.');
  if (order.orderType === 'STORE' && (order.storeWeightCorrections || []).some(r => r.run === Number(payment.deliveryRun) && ['PENDING_SALES','PENDING_WAREHOUSE','PENDING_RECEIPT'].includes(r.status))) fail(409, 'درخواست اصلاح وزن فروشگاه برای این سرویس باز است.');
  const items = documentLines(doc, order, db);
  if (!items.length || items.some(line => !line.itemId)) fail(409, 'شناسهٔ اقلام سند انبار در سابقه موجود نیست؛ بررسی مدیر لازم است.');
  const reason = validate.text(ctx.body?.reason || '', { field: 'دلیل ارجاع به انبار', max: 300, required: true });
  const now = store.nowIso(), edits = order.documentEdits || [];
  const edit = { id: store.uid(), paymentId: payment.id, run: Number(payment.deliveryRun) || null, invoiceNumber: payment.invoiceNumber || '', status: 'PENDING_WAREHOUSE', requestedAt: now, requestedBy: ctx.user.id, requestedByName: ctx.user.fullName || ctx.user.username, baseAt, expiresAt, reason, warehouseDocumentNo: doc.warehouseDocumentNo || '', items: clone(items), originalItems: clone(items) };
  edits.push(edit); order.documentEdits = edits; order.updatedAt = now;
  store.audit(ctx.user, 'WAREHOUSE_DOCUMENT_EDIT_REQUESTED', 'order', order.id, { paymentId: payment.id, invoiceNumber: payment.invoiceNumber, run: edit.run, warehouseDocumentNo: edit.warehouseDocumentNo, reason, itemCount: items.length, expiresAt }, ctx);
  createNotification('warehouse', 'WAREHOUSE_DOCUMENT_EDIT_REQUESTED', 'order', order.id, `فروش اصلاح وزن/محصول سند ${edit.warehouseDocumentNo || payment.invoiceNumber || order.orderNo} را به انبار ارجاع داد.`, edit.run ? { run: edit.run } : {});
  store.save();
  return { status: 200, body: { edit: clone(edit), orderId: order.id } };
}));

function pendingEditRows(db) {
  const rows = [];
  for (const order of db.orders) for (const edit of order.documentEdits || []) {
    if (edit.status !== 'PENDING_WAREHOUSE') continue;
    const payment = db.payments.find(p => p.id === edit.paymentId && p.orderId === order.id);
    if (!payment) continue;
    const doc = warehouseDocument(db, order, payment, { includePending: true });
    if (!doc) continue;
    // Recalculate the effective deadline for referrals saved under the former
    // policy without changing their original audit/history snapshot.
    const effectiveExpiresAt = documentEditExpiry(edit.baseAt);
    rows.push({ orderId: order.id, orderNo: order.orderNo, orderType: order.orderType, createdAt:order.createdAt, scheduledAt:order.scheduledAt||null, scheduledBusinessDay:require('../business-day').orderScheduledDay(order,db.meta?.businessDayActivatedAt), paymentId: payment.id, invoiceNumber: payment.invoiceNumber, run: edit.run, warehouseDocumentNo: edit.warehouseDocumentNo, requestedAt: edit.requestedAt, requestedBusinessDay:require('../business-day').eventDay(edit.requestedAt,db.meta?.businessDayActivatedAt), expiresBusinessDay:effectiveExpiresAt?require('../business-day').scheduledDay(effectiveExpiresAt,edit.requestedAt,db.meta?.businessDayActivatedAt):null, requestedByName: edit.requestedByName, reason: edit.reason, notes: String(order.notes || ''), documentNote: String(order.warehouseDocumentNote || ''), customerName: order.orderType==='STORE' ? require('../store-name').storeDisplayName(order.storeName,order.branchNo) : doc.customerName || doc.storeName || order.storeName || '—', itemCount: edit.items.length, baseAt: edit.baseAt, expiresAt: effectiveExpiresAt });
  }
  return rows.sort((a, b) => String(b.requestedAt).localeCompare(String(a.requestedAt)));
}
route('GET', '/api/warehouse/document-edits', { roles: ['warehouse', 'admin'] }, () => ({ status: 200, body: { requests: pendingEditRows(store.get()) } }));
route('GET', '/api/warehouse/document-edits/:orderId/:paymentId', { roles: ['warehouse', 'admin'] }, ctx => {
  const db = store.get(), order = getOrder(db, ctx.params.orderId), payment = paymentFor(db, order.id, ctx.params.paymentId), edit = pendingWarehouseEdit(order, payment.id);
  if (!edit) fail(404, 'درخواست اصلاح انبار در صف نیست.');
  assertWithinWindow(edit.baseAt, ctx.user, 'سند انبار');
  const doc = warehouseDocument(db, order, payment, { includePending: true });
  if (!doc) fail(409, 'سند انبار اصلی پیدا نشد.');
  return { status: 200, body: { edit: {...clone(edit),expiresAt:documentEditExpiry(edit.baseAt)}, orderNo: order.orderNo, orderType: order.orderType, weightOnly: deliveredStoreDocument(order, payment), paymentId: payment.id, invoiceNumber: payment.invoiceNumber, warehouseDocument: doc, products: db.products.filter(p => p.isActive).map(({ id, name, quickCode }) => ({ id, name, quickCode })) } };
});
route('PUT', '/api/warehouse/document-edits/:orderId/:paymentId', { roles: ['warehouse', 'admin'] }, ctx => transaction(() => {
  const db = store.get(), order = getOrder(db, ctx.params.orderId), payment = paymentFor(db, order.id, ctx.params.paymentId), edit = pendingWarehouseEdit(order, payment.id);
  assertSpecialPaymentUnchanged(payment);
  if (!edit) fail(409, 'این درخواست دیگر در انتظار اصلاح انبار نیست.');
  assertWithinWindow(edit.baseAt, ctx.user, 'سند انبار');
  const doc = warehouseDocument(db, order, payment, { includePending: true });
  if (!doc) fail(409, 'سند انبار اصلی پیدا نشد.');
  const newLines = normalizedCorrection(ctx.body, edit, doc, order, db);
  const now = store.nowIso();
  applyWarehouseCorrection(db, order, payment, edit, newLines, ctx.user, ctx);
  edit.updatedAt = now;
  store.save();
  return { status: 200, body: { edit: clone(edit), orderId: order.id, warehouseDocument: warehouseDocument(db, order, payment, { includePending: edit.status === 'PENDING_SALES_REVIEW' }) } };
}));

route('PUT', '/api/sales/orders/:orderId/invoices/:paymentId', { roles: ['sales', 'admin'] }, ctx => transaction(() => {
  const db = store.get(), order = getOrder(db, ctx.params.orderId), payment = paymentFor(db, order.id, ctx.params.paymentId), body = ctx.body || {};
  const expiresAt = assertEditableInvoice(order, payment, ctx.user);
  const edit = documentEdit(order, payment.id);
  if (edit?.status === 'PENDING_WAREHOUSE') fail(409, 'فاکتور برای اصلاح وزن/محصول نزد انبار است.');
  const lines = activePaymentLines(db, order, payment);
  const incoming = Array.isArray(body.items) ? body.items : null;
  if (!incoming || incoming.length !== lines.length) fail(400, 'قیمت همهٔ اقلام فعال فاکتور را وارد کنید.');
  const edits = new Map();
  for (const row of incoming) {
    const id = String(row?.itemId || '');
    if (!id || edits.has(id) || !lines.some(line => line.item.id === id)) fail(400, 'فهرست قیمت اقلام نامعتبر یا تکراری است.');
    const unitPrice = validate.number(row.unitPrice, { field: 'قیمت هر کیلو', min: 0, max: validate.MAX_MONEY });
    if (!Number.isSafeInteger(unitPrice)) fail(400, 'قیمت واحد باید مبلغ صحیح ریال باشد.');
    edits.set(id, unitPrice);
  }
  const recalculated = lines.map(row => {
    const unitPrice = edits.get(row.item.id);
    if (row.grossKg > 0 && unitPrice <= 0) fail(400, `قیمت قلم «${getProduct(row.item.productId)?.name || row.item.productId}» باید بیشتر از صفر باشد.`);
    return { ...row, unitPrice };
  });
  const totals = totalsForInvoice(recalculated, payment, body, {allowDepositOverpayment:true});
  const methodsInput = Array.isArray(body.settlementMethods) ? body.settlementMethods : payment.settlementMethods;
  if(!Array.isArray(methodsInput)||methodsInput.length>20)fail(400,'روش‌های تسویه معتبر نیست.');
  const methodTotal=methodsInput.reduce((sum,row)=>sum+validate.number(row?.amount,{field:'مبلغ روش تسویه',min:1,max:validate.MAX_MONEY}),0);
  if(!Number.isSafeInteger(methodTotal)||methodTotal>validate.MAX_MONEY)fail(400,'جمع روش‌های تسویه معتبر نیست.');
  let settlementMethods = cleanInvoiceSettlementMethods(db, payment, methodsInput, methodTotal);
  if (edit?.status === 'PENDING_SALES_REVIEW' || payment.settlementReviewRequired) {
    // A correction is not a new payment/refund. Keep all previously recorded
    // non-credit methods byte-for-byte; only a credit balance can be adjusted.
    const prior=(payment.settlementMethods||[]).filter(row=>row.type!=='CREDIT'),used=new Set();
    const keys=['type','amount','deviceId','reference','bank','checkNumber','dueDate'];
    const match=(a,b)=>keys.every(k=>k==='amount'?Number(a[k])===Number(b[k]):String(a[k]||'')===String(b[k]||''));
    settlementMethods=settlementMethods.map(row=>{if(row.type==='CREDIT')return row;
      const index=prior.findIndex((old,i)=>!used.has(i)&&match(old,row));
      if(index<0)fail(409,'دریافت‌های واقعی هنگام بازبینی سند قابل تغییر نیستند؛ اختلاف را جداگانه تعیین تکلیف کنید.');
      used.add(index);return clone(prior[index]);
    });
    if(used.size!==prior.length)fail(409,'دریافت‌های واقعی هنگام بازبینی سند قابل حذف نیستند.');
  }
  uniqueChecks(settlementMethods);
  const adjustment=totals.totalAmount-Number(payment.depositAmount||0)-methodTotal;
  const account = reconcileDebtAccount(db, order, payment, settlementMethods, adjustment, ctx.user);
  const before = paymentEditSnapshot(payment);
  for (const row of recalculated) {
    row.item.unitPrice = row.unitPrice;
    row.item.finalAmount = moneyRound(row.grossKg * row.unitPrice);
  }
  updateInvoicePriceLines(payment, recalculated);
  Object.assign(payment, totals, { settlementMethods, settlementReviewRequired: false, settlementReviewRequiredAt: null, settlementReviewReason: '' });
  if (account) payment.debtAccount = account; else delete payment.debtAccount;
  updateDispatchInvoice(order, payment, recalculated, totals, settlementMethods);
  if (order.transportInvoice && !payment.deliveryRun) {
    order.transportInvoice.subtotalAmount = totals.subtotalAmount;
    order.transportInvoice.discountAmount = totals.discountAmount;
    order.transportInvoice.additionsAmount = totals.additionsAmount;
    order.transportInvoice.totalAmount = totals.grossAmount;
    order.transportInvoice.priceLines = recalculated.map(row => ({ itemId: row.item.id, productName: getProduct(row.item.productId)?.name || '—', deliveredKg: row.grossKg, unitPrice: row.unitPrice, amount: moneyRound(row.grossKg * row.unitPrice) }));
  }
  const now = store.nowIso();
  recordEditSnapshot(payment, 'SALES', ctx.user, before, now);
  if (edit?.status === 'PENDING_SALES_REVIEW') {
    edit.status = 'COMPLETED'; edit.salesReviewedAt = now; edit.salesReviewedBy = ctx.user.id;
  }
  order.updatedAt = now;
  store.audit(ctx.user, 'SALES_INVOICE_EDITED', 'order', order.id, { paymentId: payment.id, invoiceNumber: payment.invoiceNumber, priceLineCount: recalculated.length, subtotalAmount: totals.subtotalAmount, totalAmount: totals.totalAmount, amountDue: totals.amountDue, settlementMethods, adjustment }, ctx);
  store.save();
  return { status: 200, body: { order: enrichOrder(order), expiresAt } };
}));

// Sales cannot complete a warehouse correction request until it has been returned
// from the warehouse. This GET endpoint is intentionally read-only for history.
route('GET', '/api/warehouse/document-edits/history/:orderId/:paymentId', { roles: ['sales', 'warehouse', 'admin'] }, ctx => {
  const order = getOrder(store.get(), ctx.params.orderId);
  const rows = (order.documentEdits || []).filter(edit => edit.paymentId === ctx.params.paymentId).map(edit => ({ id: edit.id, status: edit.status, requestedAt: edit.requestedAt, requestedByName: edit.requestedByName, warehouseCompletedAt: edit.warehouseCompletedAt || null, warehouseCompletedBy: edit.warehouseCompletedBy || null, salesReviewedAt: edit.salesReviewedAt || null, salesReviewedBy: edit.salesReviewedBy || null, reason: edit.reason, items: edit.correctedItems || edit.items }));
  return { status: 200, body: { edits: rows } };
});

// ---------------------------------------------------------------------------
// v37.51.0 — اصلاح وزن پس از تحویل فیزیکی به راننده/مشتری
// وزن اشتباه ممکن است فقط پس از خروج کالا از انبار کشف شود. اصلاح، یک «نسخهٔ
// جدید سند» است: تحویل فیزیکی، خروج و پرداخت‌ها بازپخش نمی‌شوند؛ فقط وزن سند،
// ریز اقلام و (در صورت وجود فاکتور) مبالغ با همان موتور اصلاح سند به‌روزرسانی
// و برای بازبینی فروش علامت‌گذاری می‌شوند. همهٔ نسخه‌ها در سابقه می‌مانند.
// ---------------------------------------------------------------------------
function postHandoverMeta(order) {
  const runs = Object.keys(order.transportHandovers || {});
  const run = runs.includes('0') ? 0 : (runs.length ? Number(runs[0]) : 0);
  const candidates = [
    { run, handover: order.transportHandovers?.[String(run)] },
    { run, handover: order.pickupHandover },
    { run: 0, handover: order.warehouseHandover },
  ];
  return candidates.find(row => row.handover && row.handover.document) || null;
}
function postHandoverPayment(db, order, run) {
  return db.payments
    .filter(row => row.orderId === order.id && !row.archived && (Number(row.deliveryRun) || 0) === Number(run || 0))
    .slice(-1)[0] || null;
}
function postHandoverLines(order, doc, db, body) {
  const incoming = Array.isArray(body?.items) ? body.items : null;
  const base = documentLines(doc, order, db);
  if (!incoming || incoming.length !== base.length) fail(400, 'وزن همهٔ اقلام سند را وارد کنید.');
  const byId = new Map(base.map(row => [row.itemId, row]));
  const seen = new Set();
  const rows = incoming.map(raw => {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw) || Object.keys(raw).some(key => !['itemId', 'deliveredKg'].includes(key))) fail(400, 'پس از تحویل فقط وزن اقلام سند قابل اصلاح است.');
    const id = String(raw.itemId || '');
    if (!id || seen.has(id) || !byId.has(id)) fail(400, 'ردیف سند تکراری یا خارج از سند است.');
    seen.add(id);
    const old = byId.get(id);
    if (old.outOfStock) fail(409, 'قلم ناموجود وزن تحویلی ندارد و قابل اصلاح نیست.');
    const kg = validate.number(raw.deliveredKg, { field: 'وزن اصلاح‌شده', min: 0.001, max: validate.MAX_QTY });
    if (Math.abs(kg * 1000 - Math.round(kg * 1000)) > 1e-7) fail(400, 'وزن حداکثر سه رقم اعشار دارد.');
    const weightChanged = Math.abs(Number(old.deliveredKg || 0) - kg) > 1e-7;
    return { ...old, deliveredKg: kg, weighings: weightChanged ? null : old.weighings, missingWeighings: weightChanged ? true : old.missingWeighings, weightChanged };
  });
  if (!rows.some(row => row.weightChanged)) fail(400, 'وزن جدیدی نسبت به سند فعلی ثبت نشده است.');
  const dispatch = [...(Array.isArray(order.dispatches) ? order.dispatches : []), order.dispatch].find(row => row);
  for (const row of rows) {
    const line = (dispatch?.lines || []).find(row2 => row2.itemId === row.itemId);
    if (line && row.deliveredKg < Number(line.returnKg || 0) + Number(line.shortageKg || 0)) fail(409, 'وزن اصلاح‌شده نمی‌تواند از مجموع مرجوعی و کسری ثبت‌شده کمتر باشد.');
  }
  return rows;
}
function applyPostHandoverWeights(db, order, payment, meta, oldLines, newLines, reason, user, ctx) {
  const now = store.nowIso(), run = Number(meta.run) || 0;
  const byId = new Map(newLines.map(row => [row.itemId, row]));
  for (const row of newLines) {
    const item = db.orderItems.find(line => line.id === row.itemId && line.orderId === order.id);
    if (!item) fail(409, 'قلم سند در سفارش پیدا نشد؛ بررسی مدیر لازم است.');
    item.deliveredKg = row.deliveredKg;
    if (row.weightChanged) item.warehouseWeighings = null;
    if (Number.isFinite(Number(item.unitPrice))) item.finalAmount = moneyRound(row.deliveredKg * Number(item.unitPrice || 0));
  }
  const saved = meta.handover?.document?.items;
  if (Array.isArray(saved)) {
    for (const line of saved) {
      const row = byId.get(String(line.itemId || ''));
      if (!row) continue;
      line.deliveredKg = row.deliveredKg;
      if (row.weightChanged) { line.weighings = null; line.missingWeighings = true; }
    }
    meta.handover.document.correctedDocument = true;
  }
  const dispatch = [...(Array.isArray(order.dispatches) ? order.dispatches : []), order.dispatch]
    .find(row => row && (Number(row.run) || 0) === run) || null;
  if (dispatch) {
    dispatch.shipmentWeights = { ...(dispatch.shipmentWeights || {}) };
    for (const row of newLines) dispatch.shipmentWeights[row.itemId] = row.deliveredKg;
    dispatch.lines = (dispatch.lines || []).map(line => {
      const row = byId.get(line.itemId);
      if (!row) return line;
      const unitPrice = Number(line.unitPrice || 0);
      const grossAmount = moneyRound(row.deliveredKg * unitPrice);
      const returnAmount = moneyRound(Number(line.returnKg || 0) * unitPrice);
      return {
        ...line, deliveredKg: row.deliveredKg, grossAmount, returnAmount,
        amountDue: Math.max(0, grossAmount - returnAmount),
        netKg: Math.max(0, +(row.deliveredKg - Number(line.returnKg || 0) - Number(line.shortageKg || 0)).toFixed(3)),
      };
    });
  }
  const edit = {
    id: store.uid(), kind: 'POST_HANDOVER', paymentId: payment?.id || null, run, reason,
    status: 'COMPLETED', requestedAt: now, requestedBy: user.id, requestedByName: user.fullName || user.username || '',
    warehouseCompletedAt: now, warehouseCompletedBy: user.id, warehouseDocumentNo: order.warehouseDocumentNo || '',
    originalItems: clone(oldLines), correctedItems: clone(newLines.map(row => { const { weightChanged, ...saved2 } = row; return saved2; })),
  };
  if (payment) {
    // وزن فاکتور پخش هم پیش از محاسبهٔ مبالغ به‌روز می‌شود تا موتور اصلاح،
    // وزن اصلاح‌شده را مبنا بگیرد و مبلغ با وزن قدیمی محاسبه نشود.
    if (order.transportInvoice && Array.isArray(order.transportInvoice.priceLines)) {
      order.transportInvoice.priceLines = order.transportInvoice.priceLines.map(line => {
        const row = byId.get(String(line.itemId));
        return row ? { ...line, deliveredKg: row.deliveredKg } : line;
      });
    }
    // مبالغ، ریز فاکتور و علامت بازبینی فروش با همان موتور اصلاح سند فروش محاسبه می‌شوند.
    updateWarehousePayment(db, order, payment, oldLines, newLines.map(row => ({ ...row, outOfStock: false })), edit, user, ctx);
  } else {
    const transport = order.transportInvoice;
    if (transport && Array.isArray(transport.priceLines) && transport.priceLines.length) {
      const lines = transport.priceLines.map(line => {
        const row = byId.get(String(line.itemId));
        if (!row) return line;
        const unitPrice = Number(line.unitPrice || 0);
        return { ...line, deliveredKg: row.deliveredKg, unitPrice, amount: moneyRound(row.deliveredKg * unitPrice) };
      });
      const subtotal = lines.reduce((sum, line) => sum + Number(line.amount || 0), 0);
      const total = Math.max(0, subtotal - Number(transport.returnDeduction || 0));
      Object.assign(transport, {
        priceLines: lines, subtotalAmount: subtotal, grossAmount: total, totalAmount: total,
        settlementReviewRequired: true, settlementReviewRequiredAt: now,
        settlementReviewReason: 'وزن سند انبار پس از تحویل اصلاح شد؛ مبلغ فاکتور را بازبینی کنید.',
      });
    }
    if (dispatch) Object.assign(dispatch, { salesReviewRequired: true, salesReviewReason: 'وزن سند انبار پس از تحویل اصلاح شد.', salesReviewRequiredAt: now });
  }
  order.documentEdits = [...(Array.isArray(order.documentEdits) ? order.documentEdits : []), edit].slice(-50);
  order.postHandoverWeightCorrections = [...(Array.isArray(order.postHandoverWeightCorrections) ? order.postHandoverWeightCorrections : []), {
    id: edit.id, at: now, by: user.id, byName: edit.requestedByName, run, reason,
    paymentId: payment?.id || null, before: clone(oldLines), after: clone(edit.correctedItems),
  }].slice(-25);
  order.updatedAt = now;
  // سند انبارِ قابل چاپ از آخرین رویداد اصلاح خوانده می‌شود؛ نسخهٔ وزنی جدید
  // باید همان‌جا هم ثبت شود تا نمایش و چاپ با وزن اصلاح‌شده هم‌راستا بمانند.
  const correctedRows = edit.correctedItems;
  store.audit(user, 'WAREHOUSE_DOCUMENT_EDITED', 'order', order.id, {
    paymentId: payment?.id || null, invoiceNumber: payment?.invoiceNumber || null, run,
    warehouseDocumentNo: order.warehouseDocumentNo || '', postHandover: true,
    items: correctedRows.map(row => ({
      itemId: row.itemId, productId: row.productId, productName: row.productName, status: 'DELIVERED',
      deliveredKg: row.deliveredKg, weighings: row.weighings, requestedQty: row.requestedQty,
      requestedUnit: row.requestedUnit, description: row.description || '',
    })),
    totalDeliveredKg: +correctedRows.reduce((sum, row) => sum + Number(row.deliveredKg || 0), 0).toFixed(3),
  }, ctx);
  store.audit(user, 'POST_HANDOVER_WEIGHT_CORRECTED', 'order', order.id, {
    run, reason, paymentId: payment?.id || null, warehouseDocumentNo: order.warehouseDocumentNo || '',
    before: oldLines.map(row => ({ itemId: row.itemId, deliveredKg: row.deliveredKg })),
    after: edit.correctedItems.map(row => ({ itemId: row.itemId, deliveredKg: row.deliveredKg })),
    totalDeliveredKg: +newLines.reduce((sum, row) => sum + Number(row.deliveredKg || 0), 0).toFixed(3),
  }, ctx);
  createNotification('sales', 'POST_HANDOVER_WEIGHT_CORRECTED', 'order', order.id, `وزن سند انبار سفارش ${order.orderNo || '—'} پس از تحویل فیزیکی اصلاح شد؛ فاکتور و تسویه را بازبینی کنید.`);
  if (dispatch) createNotification('dispatch', 'POST_HANDOVER_WEIGHT_CORRECTED', 'order', order.id, `وزن سند سفارش ${order.orderNo || '—'} پس از تحویل به راننده اصلاح شد.`, { run });
  return edit;
}
function postHandoverBaseAt(order, meta) {
  return meta.handover?.handedOverAt || order.warehouseCompletedAt || '';
}
function postHandoverWindow(order, meta, user) {
  return assertWithinWindow(postHandoverBaseAt(order, meta), user, 'سند انبار');
}
route('GET', '/api/warehouse/post-handover-weights/:id', { roles: ['warehouse', 'admin'] }, ctx => {
  const db = store.get(), order = getOrder(db, ctx.params.id);
  if (order.orderType === 'STORE') fail(409, 'اصلاح وزن سند فروشگاه از مسیر پیگیری فروشگاه انجام می‌شود.');
  const meta = postHandoverMeta(order);
  if (!meta) fail(409, 'برای این سفارش تحویل فیزیکی به راننده یا مشتری ثبت نشده است.');
  const doc = warehouseDocument(db, order, null, { includePending: true });
  if (!doc) fail(404, 'سند انبار این سفارش پیدا نشد.');
  const payment = postHandoverPayment(db, order, meta.run);
  const baseAt = postHandoverBaseAt(order, meta);
  const stamp = Date.parse(baseAt || '');
  const expiresAt = Number.isFinite(stamp) ? new Date(stamp + EDIT_WINDOW_MS).toISOString() : null;
  const canCorrect = !expiresAt || withinDocumentEditWindow(baseAt) || isAdmin(ctx.user);
  return {
    status: 200,
    body: {
      order: {
        id: order.id, orderNo: order.orderNo || '', status: order.status, run: Number(meta.run) || 0,
        warehouseDocumentNo: order.warehouseDocumentNo || '', customerName: doc.customerName || '—',
        notes: doc.notes || order.notes || '', documentNote: doc.documentNote || order.warehouseDocumentNote || '',
        handedOverAt: meta.handover?.handedOverAt || order.warehouseCompletedAt || null,
        driverName: meta.handover?.driverName || '', deliveredKg: doc.deliveredKg || 0,
      },
      items: documentLines(doc, order, db),
      paymentId: payment?.id || null,
      invoiceNumber: payment?.invoiceNumber || order.transportInvoice?.invoiceNumber || null,
      expiresAt: expiresAt || null,
      canCorrect: !!canCorrect,
      needsManager: !canCorrect,
      history: (order.postHandoverWeightCorrections || []).slice(-10),
    },
  };
});
route('POST', '/api/warehouse/post-handover-weights/:id', { roles: ['warehouse', 'admin'] }, ctx => transaction(() => {
  const db = store.get(), order = getOrder(db, ctx.params.id);
  if (order.orderType === 'STORE') fail(409, 'اصلاح وزن سند فروشگاه از مسیر پیگیری فروشگاه انجام می‌شود.');
  if (order.status === 'CANCELLED') fail(409, 'سفارش لغوشده قابل اصلاح نیست.');
  const meta = postHandoverMeta(order);
  if (!meta) fail(409, 'برای این سفارش تحویل فیزیکی به راننده یا مشتری ثبت نشده است.');
  const doc = warehouseDocument(db, order, null, { includePending: true });
  if (!doc) fail(404, 'سند انبار این سفارش پیدا نشد.');
  if ((order.documentEdits || []).some(edit => edit.status === 'PENDING_WAREHOUSE')) fail(409, 'درخواست اصلاح فروش در جریان است؛ پس از تعیین تکلیف آن دوباره تلاش کنید.');
  postHandoverWindow(order, meta, ctx.user);
  const oldLines = documentLines(doc, order, db);
  const newLines = postHandoverLines(order, doc, db, ctx.body);
  const reason = String(ctx.body?.reason || '').trim();
  if (!reason) fail(400, 'علت اصلاح وزن را وارد کنید.');
  if (reason.length > 500) fail(400, 'علت اصلاح وزن حداکثر ۵۰۰ نویسه است.');
  const payment = postHandoverPayment(db, order, meta.run);
  applyPostHandoverWeights(db, order, payment, meta, oldLines, newLines, reason, ctx.user, ctx);
  store.save();
  return {
    status: 200,
    body: {
      order: enrichOrder(order),
      document: warehouseDocument(store.get(), order, null, { includePending: true }),
      paymentId: payment?.id || null,
    },
  };
}));
