// Print settings are independent for each issued document. Hiding a category
// never clears either its source snapshot or the sales text.
function salesPrintNotesControls(state,options={}){
 const s=state?.settings||{order:false,warehouse:false,sales:false,salesText:'',rows:true};
 return `<section class="sales-print-settings" data-print-settings><b>توضیحات در چاپ</b><div class="sales-print-toggles">${[['order','توضیحات کلی سفارش'],['warehouse','توضیحات کلی انبار'],['sales','توضیحات کلی فروش'],['rows','چاپ توضیحات ردیف‌ها (سفارش و انبار)']].map(([key,label])=>`<label><input type="checkbox" data-print-toggle="${key}" ${(key==='rows'?s[key]!==false:s[key])?'checked':''}> ${label}</label>`).join('')}</div>${options.noPrice?`<label><input type="checkbox" data-print-no-price ${s.noPrice?'checked':''}> چاپ بدون قیمت</label><small>فقط اقلام، وزن و توضیحات چاپ می‌شود؛ متن توضیحات را از نظر درج مبلغ بررسی کنید.</small>`:''}<label data-print-sales-wrap ${s.sales?'':'hidden'}>متن توضیحات فروش<textarea data-print-sales-text rows="2" maxlength="1000">${esc(s.salesText||'')}</textarea></label><small>با برداشتن تیک ردیف‌ها، توضیحات سفارش و انبار در چاپ پنهان می‌شوند؛ اصل توضیحات محفوظ است.</small></section>`;
}
function salesPrintNotesBind(root){
 const box=root?.querySelector('[data-print-settings]');if(!box)return;
 const toggle=box.querySelector('[data-print-toggle="sales"]'),wrap=box.querySelector('[data-print-sales-wrap]');
 const sync=()=>{wrap.hidden=!toggle.checked;};toggle.addEventListener('change',sync);sync();
}
function salesPrintNotesRead(root){
 const box=root?.querySelector('[data-print-settings]');if(!box)return null;
 return {order:box.querySelector('[data-print-toggle="order"]').checked,warehouse:box.querySelector('[data-print-toggle="warehouse"]').checked,sales:box.querySelector('[data-print-toggle="sales"]').checked,rows:box.querySelector('[data-print-toggle="rows"]').checked,salesText:box.querySelector('[data-print-sales-text]').value,...(box.querySelector('[data-print-no-price]')?{noPrice:box.querySelector('[data-print-no-price]').checked}:{})};
}
function salesPrintNotesHtml(state){
 if(!state?.settings||!state.snapshot)return '';
 const s=state.settings,x=state.snapshot;
 const group=(label,text)=>String(text||'').trim()?`<section class="sales-print-note-group"><b>${label}</b><div>${esc(text)}</div></section>`:'';
 const body=(s.order?group('توضیحات کلی سفارش',x.orderText):'')+(s.warehouse?group('توضیحات کلی انبار',x.warehouseText):'')+(s.sales?group('توضیحات کلی فروش',s.salesText):'');
 return body?`<div class="sales-print-notes">${body}</div>`:'';
}
// Match notes by immutable item id, never by product name or row position.
// A saved print snapshot is authoritative; later order edits must not leak in.
function salesPrintLineCells(line,state,sourceLines=[]){
 const id=line?.itemId??line?.id;
 const row=id!=null?(state?.snapshot?.rows||[]).find(r=>r.itemId===id):null;
 const source=id!=null?(sourceLines||[]).find(r=>(r.itemId??r.id)===id):null;
 const fromSnapshot=Array.isArray(state?.snapshot?.rows);
 const orderText=fromSnapshot?(row?.orderText??''):(source?.description??line?.description??'');
 const warehouseText=fromSnapshot?(row?.warehouseText??''):(source?.warehouseNote??source?.note??line?.warehouseNote??'');
 const cell=value=>`<td class="print-line-note" dir="auto">${esc(String(value||'').trim()?value:'—')}</td>`;
 return state?.settings?.rows===false?cell('')+cell(''):cell(warehouseText)+cell(orderText);
}
// Explicit allowlist: financial values never enter the HTML or print frame.
function salesPrintWeightOnlyHtml({title,orderNo,invoiceNo,customerName,customerPhone,dispatchPlace,driver,date,seals,lines,notes,sourceLines}){
 const rows=Array.isArray(lines)?lines:[];
 const table=rows.map((line,i)=>`<tr><td>${fa(String(i+1))}</td><td><b>${esc(line.productName||line.product?.name||'—')}</b></td>${salesPrintLineCells(line,notes,sourceLines||[])}<td>${qty(line.deliveredKg)} کیلوگرم</td></tr>`).join('');
 const total=rows.reduce((sum,line)=>sum+(Number(line.deliveredKg)||0),0);
 const sealHtml=Array.isArray(seals)&&seals.length?`<p class="inv38-seals">شماره پلمپ: ${seals.filter(x=>typeof x==='string'&&x.trim()).map(x=>esc(fa(x))).join('، ')}</p>`:'';
 return `<div class="inv38-sheet inv38-compact" data-price-free-document><div class="inv38-head"><div class="inv38-meta"><div><span>نوع سند</span><b>${esc(title)} — بدون قیمت</b></div><div><span>مشتری</span><b>${esc(customerName||'—')}</b></div><div><span>شماره سفارش</span><b>${esc(fa(orderNo||'—'))}</b></div><div><span>شماره فاکتور</span><b>${esc(fa(invoiceNo||'—'))}</b></div>${customerPhone?`<div><span>تماس</span><b dir="ltr">${esc(fa(customerPhone))}</b></div>`:''}${dispatchPlace?`<div><span>محل تحویل</span><b>${esc(dispatchPlace)}</b></div>`:''}${driver?`<div><span>راننده</span><b>${esc(driver)}</b></div>`:''}${date?`<div><span>تاریخ</span><b>${esc(date)}</b></div>`:''}</div></div><div class="inv38-rule"></div><div class="inv38-table-scroll"><table class="inv38-table"><thead><tr><th>#</th><th>محصول</th><th>توضیحات انبار</th><th>توضیحات سفارش</th><th>وزن تحویلی</th></tr></thead><tbody>${table||'<tr><td colspan="5">قلمی ثبت نشده است.</td></tr>'}</tbody></table></div>${notes?salesPrintNotesHtml(notes):''}${sealHtml}<p>جمع وزن: <b>${qty(total)} کیلوگرم</b></p><div class="inv38-verify-box"><p>اقلام فوق را صحیح و سالم تحویل گرفتم.</p><p>نام و امضای تحویل‌گیرنده: ....................................</p></div></div>`;
}
async function salesPrintNotesGet(id,key){return (await api('/api/sales/orders/'+encodeURIComponent(id)+'/print-notes/'+encodeURIComponent(key))).printNotes;}
async function salesPrintNotesSave(id,key,state,root){return (await api('/api/sales/orders/'+encodeURIComponent(id)+'/print-notes/'+encodeURIComponent(key),{method:'PUT',body:JSON.stringify({expectedRevision:state.revision,settings:salesPrintNotesRead(root)})})).printNotes;}
function stlReset(){ app.stl = {previousBalance:null,orderId:null, order:null, items:[], prices:[], priceMap:Object.create(null), drivers:[], devices:[], voucherAmount:0, zeroKind:null, discountAmount:0, additionsAmount:0, sig:false, fp:'', manual:false, busy:false, dispatchBusy:false, paymentRows:[{type:'CASH',amount:''}]}; Object.assign(stl, app.stl); app.selectedSettlement=null; }
function stlPrice(v){ return Number(en(String(v ?? '')).replace(/[^0-9]/g,'')) || 0; }
function stlFmtPrice(v){ return v ? new Intl.NumberFormat('fa-IR').format(v) : ''; }
function stlFormatPriceInput(input){
  const raw=input.value, caret=input.selectionStart ?? raw.length;
  const digitsBefore=en(raw.slice(0,caret)).replace(/[^0-9]/g,'').length;
  const digits=en(raw).replace(/[^0-9]/g,'');
  input.value=digits ? stlFmtPrice(stlPrice(digits)) || '۰' : '';
  let position=0,count=0;
  while(position<input.value.length && count<digitsBefore){
    if(/[0-9]/.test(en(input.value[position]))) count++;
    position++;
  }
  input.setSelectionRange(position,position);
}
function stlActive(it){ return !it.voided && !it.skip; }
// اقلام ناموجود انبار در فاکتور و فرم تسویه نمایش داده نمی‌شوند (قیمتی هم ندارند).
function stlBilledItems(){ return stl.items.filter(it=>!it.outOfStock); }
function stlSubtotal(){ return stl.items.filter(stlActive).reduce((s,i)=>s+Math.round(i.delivered*i.price),0); }
function stlOriginalTotal(){ return stlSubtotal()-Number(stl.discountAmount||0)+Number(stl.additionsAmount||0); }
function stlTotal(){ return stl.zeroKind ? 0 : stlOriginalTotal(); }
function stlDeposit(){return stl.order?.deposit?.status==='RECEIVED'?Number(stl.order.deposit.amount||0)-Number(stl.order.deposit.refundedAmount||0):0;}
function stlDue(){return stlTotal()-stlDeposit();}
function stlAdjustmentsHtml(o){
 const locked=o.dispatch?.priceApprovedAt?'disabled':'';
 return `<div class="stl-adjustments stl-money-summary"><div class="stl-summary-line"><span>جمع اقلام</span><b id="stlSubtotalAmount">${money(stlSubtotal())}</b></div><label>تخفیفات (ریال)<input class="stl-input" type="text" inputmode="numeric" data-stl-adjust="discountAmount" value="${esc(stlFmtPrice(stl.discountAmount))}" ${locked} placeholder="۰"></label><label>اضافات (ریال)<input class="stl-input" type="text" inputmode="numeric" data-stl-adjust="additionsAmount" value="${esc(stlFmtPrice(stl.additionsAmount))}" ${locked} placeholder="۰"></label><div class="stl-summary-line" id="stlWriteOffLine" hidden><span>کسر اهدائی یا مصرفی</span><b id="stlWriteOffAmount">۰</b></div><div class="stl-summary-line stl-summary-grand"><span>مبلغ نهایی فاکتور</span><b id="stlTotalAmount">${money(stlTotal())}</b></div>${stlDeposit()?`<div class="stl-summary-line"><span>بیعانه پس از استرداد</span><b id="stlDepositAmount">${money(stlDeposit())}</b></div><div class="stl-summary-line"><span>مانده قابل دریافت</span><b id="stlDueAmount">${money(stlDue())}</b></div><div class="deposit-excess" id="stlDepositExcess" hidden><span>بیعانه بیش از مبلغ فاکتور است؛ ابتدا اضافه‌پرداخت را دستی برگردانید.</span><button type="button" class="btn btn-secondary btn-sm" data-stl="refund-deposit-excess">ثبت استرداد دستی اضافه‌پرداخت</button></div>`:''}</div>`;
}
function stlKg(){ return stl.items.filter(stlActive).reduce((s,i)=>s+i.delivered,0); }
function stlItemsOf(o, prices){
  const map = Object.fromEntries((prices||[]).map(x=>[x.productId, Number(x.price)]));
  return (o.items||[]).map(i=>{
    const status = i.itemStatus || 'PENDING';
    const voided = status === 'CANCELLED';
    const delivered = Number(i.deliveredKg || 0);
    const hasListedPrice=Object.hasOwn(map,i.productId);
    const listedPrice = Number(map[i.productId] ?? 0);
    const savedPrice = Number(i.unitPrice || 0);
    // An explicitly registered zero is not a missing price: do not silently
    // revive a stale item price. Sales must enter a positive settlement price.
    const price = hasListedPrice ? listedPrice : (savedPrice > 0 ? savedPrice : 0);
    return { id:i.id, productId:i.productId, name:i.product?.name || i.productId || 'کالا', status, voided, skip:false, delivered, outOfStock: !voided && (status === 'OUT_OF_STOCK' || delivered <= 0), price, warehouseNote: String(i.warehouseNote||''), warehouseNoteByName: String(i.warehouseNoteByName||'') };
  });
}
// A compact, read-only row of all available customer details (shared by warehouse/sales).
function orderCustomerFields(o){
  const c=o.customer||{},v=o.visit||{};
  const plate=typeof formatDispatchVehiclePlate==='function'?formatDispatchVehiclePlate(c.plate,'بدون پلاک'):(c.plate||'بدون پلاک');
  const fields=[['نام مشتری',c.name||o.storeName||'—'],['کد مشتری',c.code||'—'],['شماره تماس',c.phone||'—'],['پلاک',plate],['نوع وسیله',c.vehicleType||v.vehicleType||'—'],['محل ارسال',o.dispatchPlace||'—'],['شماره سفارش',o.orderNo||'—']];
  for(const [label,value] of [['شماره دوم',c.phone2],['کد ملی',c.nationalId],['شرکت / واحد',c.company],['نشانی مشتری',c.address],['یادداشت مشتری',c.notes]]){
    if(value&&String(value).trim())fields.push([label,value]);
  }
  return fields;
}
function orderCustomerStripHtml(o,settlement=false,labels=null){
  let fields=orderCustomerFields(o).map(([label,value])=>[label,label==='شماره سفارش'?fa(value):value]).filter(([label])=>!settlement||!['نوع وسیله','پلاک','محل ارسال'].includes(label));
  if(labels)fields=labels.flatMap(label=>fields.filter(field=>field[0]===label));
  return `<div class="bt-customer-strip-scroll" role="region" aria-label="مشخصات مشتری" tabindex="0"><div class="bt-customer-strip" style="--customer-fields:${fields.length}">${fields.map(([label,value])=>`<div class="bt-customer-field" tabindex="0" title="${esc(label)}: ${esc(value)}" aria-label="${esc(label)}: ${esc(value)}"><b>${esc(label)}</b><span>${label==='پلاک'?plateViewHtml(o.customer?.plate,'بدون پلاک',true):esc(value)}</span></div>`).join('')}</div></div>`;
}
function stlDispatchControls(o,returnControl=''){
  if(o.transportWorkflow===1&&o.deliveryMode==='PICKUP')return `<div class="stl-dispatch-control">${returnControl}<span>تحویل در انبار؛ ارسال به پخش مجاز نیست.</span></div>`;
  if(o.deposit)return `<div class="stl-dispatch-control deposit-dispatch-block">${returnControl}<span class="deposit-dispatch-message">سفارش بیعانه‌دار به پخش ارسال نمی‌شود.</span></div>`;
  const d=o.dispatch||null;
  if(d && !['PENDING_ASSIGN','ASSIGNED'].includes(d.status)) return `<span class="badge blue">${esc(dispatchStatusLabel(d.status))}</span>`;
  const drivers=Array.isArray(stl.drivers)?stl.drivers:[];
  const options=drivers.map(x=>`<option value="${esc(x.id)}" ${x.id===d?.driverId?'selected':''}>${esc(x.fullName)} — ${esc(formatDispatchVehiclePlate(x.plate,'بدون پلاک'))}</option>`).join('');
  const actionLabel=d?.priceApprovedAt?'تغییر راننده':'تأیید قیمت و ارسال';
  const hint=drivers.length?'':'<small class="stl-dispatch-hint">رانندهٔ فعالی پیدا نشد؛ ابتدا راننده را در مدیریت فعال کنید.</small>';
  return `<div class="stl-dispatch-control"><select class="adm-select" data-stl-driver aria-label="انتخاب راننده برای سفارش"><option value="">انتخاب راننده فعال…</option>${options}</select>${returnControl}<button type="button" class="btn btn-primary btn-sm" data-stl="send-dispatch">${icon('send',14)} ${actionLabel}</button><span data-stl-plate>${plateViewHtml(drivers.find(x=>x.id===d?.driverId)?.plate,'—',true)}</span>${hint}</div>`;
}
// Shared by the live UI layer and the fallback settlement renderer.
function stlFooterHtml(o){
  const dispatched=!!o.dispatch;
  const returnControl=dispatched?'':`<button type="button" class="btn btn-secondary" data-stl="reopen">${icon('scale',15)} برگشت به انبار</button>`;
  const canCancel=!dispatched&&o.deliveryMode!=='DELIVERY'&&!!o.visitId&&(o.orderType==='ONSITE'||(o.orderType==='REMOTE'&&o.deliveryMode==='PICKUP'));
  return `<footer class="stl-actions stl-actions-bottom"><div class="stl-footer-scroll"><div class="stl-primary-actions">
    ${stlDispatchControls(o,returnControl)}
    ${canCancel?'<button type="button" class="btn btn-secondary" data-stl="cancel-purchase">انصراف از خرید و ارجاع به انبار</button>':''}
    ${!dispatched&&o.orderType!=='STORE'&&o.deliveryMode!=='DELIVERY'&&!o.transportInvoice?'<button type="button" class="btn btn-secondary" data-stl="cancel-line-after-document">درخواست لغو ردیف</button>':''}
    ${dispatched?'':`<button type="button" class="stl-submit" id="stlSubmitBtn" data-stl="submit">${icon('receipt',18)} تأیید و صدور فاکتور</button>`}
  </div></div>${dispatched?`<div class="stl-dispatch-lock"><b>مرحلهٔ بعد</b><span>تأیید خروج راننده توسط نگهبان؛ سپس ثبت تحویل و بازبینی نهایی فروش در تب پخش.</span></div>`:''}</footer>`;
}
function stlEmptyHtml(){ return `<div class="stl-empty"><div class="stl-empty-ico">${icon('receipt',24)}</div><b>یک سفارش از فهرست انتخاب کنید</b><span>بعد از انتخاب، اقلام، قیمت‌ها و ثبت تسویه در این بخش انجام می‌شود.</span></div>`; }
// v37.6.1 — همان مرزِ لایهٔ زنده (ui2) در رندر پشتیبان هم رعایت می‌شود: با چاپ برگهٔ ارسال،
// فاکتور صادرشده است و سفارش از صف تسویه به فهرست فاکتورهای صادرشده می‌رود.
function salesTransportInvoiceIssued(o){const inv=o&&o.transportInvoice;return !!inv&&(inv.status==='CLOSED'||!!inv.printedAt);}
function salesNoGoodsLegacy(o){const items=(o?.items||[]).filter(i=>i.itemStatus!=='CANCELLED');return o?.status==='SETTLEMENT_PENDING'&&!o.transportInvoice&&items.length>0&&items.every(i=>i.itemStatus==='OUT_OF_STOCK'&&i.warehouseStatus==='OUT_OF_STOCK'&&i.deliveredKg!=null&&Number(i.deliveredKg)===0);}
function salesSettlementPendingOrders(orders){return (orders||[]).filter(o=>o.status==='SETTLEMENT_PENDING'&&!salesTransportInvoiceIssued(o)&&!salesNoGoodsLegacy(o));}
function salesNoGoodsRows(orders){const rows=(orders||[]).filter(salesNoGoodsLegacy);return rows.length?`<section class="sd-panel"><h3>سفارش‌های قدیمی بدون کالای تحویلی — نیازمند بررسی</h3><p>این سفارش‌ها قابل تسویه نیستند. پس از بررسی کالا و اسناد، آنها را برای تعیین تکلیف به فروش برگردانید.</p><div class="bt-table-wrap"><table class="bt-table"><thead><tr><th>مشتری</th><th>شماره سفارش</th><th>عملیات</th></tr></thead><tbody>${rows.map(o=>`<tr><td>${esc(storeAwareOrderName(o))}</td><td>${esc(fa(o.orderNo||'—'))}</td><td><button type="button" class="btn btn-secondary btn-sm" data-action="recover-no-goods" data-id="${esc(o.id)}">بررسی و بازگشت به فروش</button></td></tr>`).join('')}</tbody></table></div></section>`:'';}
function salesSettlementIssuedOrders(orders){return (orders||[]).filter(o=>['SETTLED','EXITED'].includes(o.status)||((o.payments||[]).length&&!['SETTLEMENT_PENDING','CANCELLED'].includes(o.status)&&!o.payment?.archived)||salesTransportInvoiceIssued(o));}
function renderSalesSettlementV25(orders){
  const pending = salesSettlementPendingOrders(orders);
  const finalized = salesSettlementIssuedOrders(orders); // v37.5.0 — فاکتور هر سرویس هم در فهرست است
  return `<section class="v26-sales-pane stl-pane">
    <div class="stl-layout">
      <aside class="stl-queue"><div class="stl-block-head"><span class="stl-eyebrow">04 / SETTLEMENT</span><h2>سفارش‌های آماده تسویه</h2></div><div class="v26-settlement-list stl-queue-list">${settlementPendingRowsV27(pending)}</div></aside>
      <section class="stl-main" id="stlMain">${stl.orderId ? '' : stlEmptyHtml()}</section>
    </div>
    <div class="sales-no-goods-list">${salesNoGoodsRows(orders)}</div>
    <section class="stl-done"><div class="stl-block-head"><span class="stl-eyebrow">INVOICE & EXIT</span><h2>فاکتورهای صادرشده</h2></div><div class="v26-invoice-list">${invoiceRowsV27(finalized)}</div></section>
  </section>`;
}
function settlementPendingRowsV27(rows){
  const body=rows.map(o=>{
    const name=storeAwareOrderName(o),number=fa(o.orderNo||'—');
    const description=`${name}، شماره سفارش ${number}، تاریخ ${formatDateTime24(o.createdAt)}، ${qty(activeItemsOf(o).length)} قلم، آماده تسویه`;
    return `<tr class="stl-queue-row ${stl.orderId===o.id?'active':''}" data-action="select-settlement" data-id="${esc(o.id)}" title="${esc(description)}" aria-label="${esc(description)}">
      <td data-label="نام مشتری"><span class="bt-cell-main">${esc(name)}</span></td>
      <td data-label="شماره سفارش"><bdi>${esc(number)}</bdi></td>
      <td data-label="تاریخ">${formatDateTime24(o.createdAt)}</td>
      <td data-label="اقلام">${qty(activeItemsOf(o).length)} قلم</td>
      <td data-label="عملیات" class="bt-col-actions"><button type="button" class="btn btn-primary btn-sm" data-stl="select" data-action="select-settlement" data-id="${esc(o.id)}">تسویه</button></td>
    </tr>`;
  }).join('');
  return `<div class="bt-table-wrap"><table class="bt-table stl-queue-table"><thead><tr><th>نام مشتری</th><th>شماره سفارش</th><th>تاریخ</th><th>اقلام</th><th>عملیات</th></tr></thead><tbody>${body||'<tr><td colspan="5"><div class="stl-q-empty">سفارشی در انتظار تسویه نیست.</div></td></tr>'}</tbody></table></div>`;
}
function stlRowHtml(it){
  const priceLocked = !!stl.order?.dispatch?.priceApprovedAt;
  const dis = (it.voided || it.skip || it.outOfStock || priceLocked) ? 'disabled' : '';
  const note = it.voided ? 'لغو شده در انبار' : (it.outOfStock ? 'ناموجود در انبار' : (priceLocked ? 'قیمت توسط فروش تأیید شده' : ''));
  const needs = stlActive(it) && it.delivered > 0 && !(it.price > 0);
  return `<div class="stl-row ${it.voided?'is-void':''} ${it.skip?'is-skip':''} ${needs?'needs-price':''}" data-stl-row="${esc(it.id)}">
    <div class="stl-cell stl-cell-name"><b>${esc(it.name)}</b>${note?`<small>${esc(note)}</small>`:''}${it.warehouseNote?`<small class="stl-warehouse-note" title="توضیح انبار${it.warehouseNoteByName?` — ${esc(it.warehouseNoteByName)}`:''}">${icon('clipboard',12)} <b>توضیح انبار:</b> ${esc(it.warehouseNote)}</small>`:''}</div>
    <div class="stl-cell"><span class="stl-label">تحویلی</span><span class="stl-kg">${qty(it.delivered)} کیلوگرم</span></div>
    <div class="stl-cell"><span class="stl-label">قیمت هر کیلو (ریال)</span><input class="stl-input" type="text" inputmode="numeric" autocomplete="off" data-stl-price="${esc(it.id)}" value="${esc(stlFmtPrice(it.price))}" ${dis} placeholder="${it.outOfStock?'—':'۰'}"></div>
    <div class="stl-cell"><span class="stl-label">مبلغ</span><b class="stl-amount" data-stl-amount="${esc(it.id)}">${money(stlActive(it)?Math.round(it.delivered*it.price):0)}</b></div>
    <div class="stl-cell stl-cell-cancel"><label class="stl-check"><input type="checkbox" data-stl-cancel="${esc(it.id)}" ${it.skip?'checked':''} ${(it.voided||priceLocked||(['ONSITE','REMOTE'].includes(stl.order?.orderType)&&stl.order?.deliveryMode!=='DELIVERY'&&it.delivered>0))?'disabled title="از درخواست لغو ردیف استفاده کنید"':''}> لغو قلم</label></div>
  </div>`;
}
function stlPaymentRowsHtml(){
  const devices=stl.devices||[];
  return `<div class="stl-payments" id="stlPayments"><div class="stl-payment-row" data-payrow><label class="stl-pay-field"><span>روش دریافت</span><select class="adm-select" data-paytype><option value="CASH">نقدی</option><option value="POS">پوز</option><option value="CARD_TRANSFER">کارت‌به‌کارت</option><option value="CHECK">چک</option><option value="CREDIT">معوق</option><option value="EMPLOYEE_VOUCHER">بن پرسنل</option><option value="GIFT">اهدائی</option><option value="CONSUMPTION">مصرفی</option></select></label><label class="stl-pay-field"><span>مبلغ (ریال)</span><input class="adm-input stl-pay-amount" data-payamount inputmode="numeric" placeholder="مثلاً ۲٬۵۰۰٬۰۰۰"></label><div class="stl-pay-detail" data-paydetail></div><button type="button" class="btn btn-secondary btn-sm" data-payremove aria-label="حذف روش پرداخت">حذف</button></div></div><button type="button" class="btn btn-secondary btn-sm" data-payadd>＋ افزودن روش پرداخت</button><div class="stl-pay-totals"><span>قابل تسویه: <b id="stlPayExpected">${money(Math.max(0,stlDue()))}</b></span><span>جمع ثبت‌شده: <b id="stlPaySum">۰</b></span><strong>مانده: <b id="stlPayBalance">${money(Math.max(0,stlDue()))}</b></strong></div>`;
}
/* v37.40.0 — مبلغ پیش‌فرض روش‌های تسویه: ردیف اول کل مبلغ فاکتور را می‌گیرد؛
   با افزودن تراکنش تازه یا ویرایش مبلغ یک ردیف، ماندهٔ فاکتور به‌صورت خودکار
   در ردیف‌های «خودکار» بعدی می‌نشیند تا جمع دقیقاً برابر مبلغ فاکتور شود. */
function stlPayParse(v){return Number(en(String(v ?? '')).replace(/[^0-9]/g,'')) || 0;}
function stlPayFmt(v){return v ? Number(v).toLocaleString('fa-IR') : '';}
function stlPayRows(){return [...document.querySelectorAll('#stlPayments [data-payrow]')];}
function stlPayBalance(exceptRow){const paid=stlPayRows().filter(r=>r!==exceptRow).reduce((s,r)=>s+stlPayParse(r.querySelector('[data-payamount]')?.value),0);return Math.max(0,stlDue()-paid);}
function stlPayAutoFill(row){const input=row?.querySelector('[data-payamount]');if(!input)return;row.dataset.autopay='1';const type=row.querySelector('[data-paytype]')?.value;input.value=stlPayFmt(type==='EMPLOYEE_VOUCHER'?Math.min(Number(stl.voucherAmount||0),Math.max(0,stlDue())):stlPayBalance(row));}
function stlRefreshAutoPayments(){const rows=stlPayRows();rows.filter(r=>r.querySelector('[data-paytype]').value==='EMPLOYEE_VOUCHER').forEach(stlPayAutoFill);rows.filter(r=>r.querySelector('[data-paytype]').value!=='EMPLOYEE_VOUCHER'&&r.dataset.autopay==='1').forEach(stlPayAutoFill);stlPayUpdate();}
function stlPayUpdate(){const rows=stlPayRows(),sum=rows.reduce((n,r)=>n+stlPayParse(r.querySelector('[data-payamount]')?.value),0),expected=Math.max(0,stlDue());const a=document.getElementById('stlPaySum'),b=document.getElementById('stlPayExpected'),c=document.getElementById('stlPayBalance');if(a)a.textContent=money(sum);if(b)b.textContent=money(expected);if(c)c.textContent=money(expected-sum);}
function stlBindPayments(){
 const host=document.getElementById('stlPayments');if(!host)return;
 const devices=stl.devices||[];
 const makeDetail=(row)=>{const type=row.querySelector('[data-paytype]').value,box=row.querySelector('[data-paydetail]');let h='';
  if(type==='POS')h=`<label>دستگاه فعال<select class="adm-select" data-device><option value="">انتخاب دستگاه</option>${devices.map(d=>`<option value="${esc(d.id)}">${esc(d.bank)} ${esc(d.terminalNumber)}</option>`).join('')}</select></label><label>شماره پیگیری<input class="adm-input" data-reference placeholder="اختیاری"></label>`;
  if(type==='CARD_TRANSFER')h='<label>بانک / حساب مقصد<input class="adm-input" data-bank placeholder="بانک یا حساب مقصد"></label><label>شناسه پیگیری<input class="adm-input" data-reference placeholder="شناسه تراکنش"></label>';
  if(type==='EMPLOYEE_VOUCHER')h=`<small>مبلغ تنظیم‌شده توسط مدیر: ${money(stl.voucherAmount||0)}؛ حداکثر تا مانده فاکتور.</small>`;
  if(type==='GIFT'||type==='CONSUMPTION')h='<small>مبلغ نهایی فاکتور صفر می‌شود؛ ارزش اقلام برای سابقه حفظ می‌شود.</small>';
  if(type==='CHECK')h='<label>بانک<input class="adm-input" data-bank placeholder="نام بانک"></label><label>شماره چک<input class="adm-input" data-check placeholder="شماره چک"></label><label>سررسید<input class="adm-input" data-due type="date"></label>';
  box.innerHTML=h;box.hidden=!h;};
 const upd=stlPayUpdate;
 const bindRow=(r)=>{if(r.dataset.bound)return;r.dataset.bound='1';makeDetail(r);const amt=r.querySelector('[data-payamount]'),select=r.querySelector('[data-paytype]');r.dataset.previousType=select.value;
  select.onchange=()=>{
   const type=select.value,zero=['GIFT','CONSUMPTION'].includes(type);
   if((zero&&stlPayRows().length!==1)||(type==='EMPLOYEE_VOUCHER'&&stlPayRows().some(x=>x!==r&&x.querySelector('[data-paytype]').value==='EMPLOYEE_VOUCHER'))){select.value=r.dataset.previousType;return toast(zero?'اهدائی یا مصرفی باید تنها روش تسویه باشد.':'فقط یک بن پرسنل مجاز است.');}
   r.dataset.previousType=type;stl.zeroKind=zero?type:null;amt.readOnly=zero||type==='EMPLOYEE_VOUCHER';makeDetail(r);stlPayAutoFill(r);stlRecalc();
  };
  amt.oninput=e=>{r.dataset.autopay='';const v=stlPayParse(e.target.value);e.target.value=stlPayFmt(v);stlRefreshAutoPayments();upd();};
  r.querySelector('[data-payremove]').onclick=()=>{if(host.querySelectorAll('[data-payrow]').length<=1)return toast('حداقل یک روش تسویه لازم است.');r.remove();stlRefreshAutoPayments();upd();};if(!amt.value.trim())stlPayAutoFill(r);};
 host.querySelectorAll('[data-payrow]').forEach(bindRow);
 const add=document.querySelector('[data-payadd]');if(add)add.onclick=()=>{if(stl.zeroKind)return toast('اهدائی یا مصرفی باید تنها روش تسویه باشد.');const tpl=host.querySelector('[data-payrow]').cloneNode(true);delete tpl.dataset.bound;delete tpl.dataset.autopay;tpl.querySelector('[data-payamount]').value='';tpl.querySelector('[data-payamount]').readOnly=false;tpl.querySelector('[data-paytype]').value='CASH';tpl.querySelector('[data-paydetail]').innerHTML='';tpl.querySelector('[data-paydetail]').hidden=true;host.appendChild(tpl);bindRow(tpl);stlPayAutoFill(tpl);upd();const inp=tpl.querySelector('[data-payamount]');if(inp){inp.focus();inp.select?.();}};upd();
}
function stlCollectPayments(){const rows=[...document.querySelectorAll('#stlPayments [data-payrow]')];if(stl.zeroKind)return [{type:stl.zeroKind,amount:0}];if(stlDue()===0 && rows.every(r=>!stlPayParse(r.querySelector('[data-payamount]')?.value)))return [];return rows.map(r=>{const value=s=>r.querySelector(`[data-${s}]`)?.value||'';const amount=Number(value('payamount').replace(/[۰-۹]/g,d=>'۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/[٬,\s]/g,''))||0;return {type:value('paytype'),amount,deviceId:value('device'),reference:value('reference'),bank:value('bank'),checkNumber:value('check'),dueDate:value('due'),reason:value('reason')};});}
function stlFormHtml(o){
  const dispatchStarted=!!o.dispatch;
  const priceApproved=!!o.dispatch?.priceApprovedAt;
  const approvedBanner=priceApproved
    ? `<div class="stl-approved-banner"><strong>قیمت‌ها توسط فروش تأیید شد</strong><span>تأیید ${esc(formatDateTime24(o.dispatch.priceApprovedAt))} • ${esc(o.dispatch.priceApprovedBy||'فروش')}</span><b>جمع مبلغ برای راننده: ${money(o.dispatch.approvedTotalAmount||stlTotal())}</b></div>`
    : o.deposit?`<div class="stl-approval-prompt">سفارش بیعانه دارد؛ تسویه در فروش انجام می‌شود و ارسال به پخش امکان‌پذیر نیست.</div>${depositSummaryHtml(o.deposit)}`:`<div class="stl-approval-prompt">برای ارسال به پخش، قیمت هر کیلو برای تمام اقلام تحویلی را بررسی کنید؛ سفارش تا زمان تأیید فروش برای راننده قابل مشاهده نیست.</div>`;
  return `<section class="stl-card">
    <header class="stl-form-head stl-form-head-inline">
      <span class="stl-inline-title">${dispatchStarted?'قیمت‌گذاری و پخش':'فرم تسویه'}</span>${orderCustomerStripHtml(o,true)}
      <button type="button" class="btn btn-secondary btn-sm" data-stl="close">${icon('close',14)} بستن</button>
    </header>
    ${salesPrintNotesControls(undefined,{noPrice:true})}
    <div class="stl-section">
      ${approvedBanner}
      ${salesWarehouseDocumentNoteHtml(o)}
      <div class="stl-section-head"><h3>${icon('scale',17)} اقلام و قیمت‌گذاری</h3><span class="stl-hint-inline">${priceApproved?'قیمت تأییدشده برای راننده قفل شده است.':'قیمت واحد را بر اساس هر کیلوگرم وارد و پیش از ارسال بازبینی کنید.'}</span></div>
      <div class="stl-table">${stlBilledItems().length?`<div class="stl-grid-head"><span>قلم</span><span>وزن تحویلی</span><span>قیمت هر کیلو</span><span>مبلغ</span><span>لغو</span></div>`:''}${stlBilledItems().map(stlRowHtml).join('') || '<div class="stl-q-empty">قلم تحویل‌شده‌ای برای این سفارش ثبت نشده است.</div>'}</div>
      <div class="stl-weight-summary">جمع وزن تحویلی: <b id="stlTotalKg">${qty(stlKg())} کیلوگرم</b></div>
    </div>
    <div class="stl-invoice-bottom"><div class="stl-totals stl-financial-column">${stlAdjustmentsHtml(o)}</div><div class="stl-verification-column">
    ${dispatchStarted?`<div class="stl-dispatch-lock"><b>سفارش به پخش واگذار شده است.</b><span>از این فرم برای صدور فاکتور یا برگشت به انبار استفاده نمی‌شود. راننده مبلغ و وزن را می‌بیند؛ پس از تحویل، بازبینی نهایی در تب «پخش» انجام می‌شود.</span></div>`:`<div class="stl-section"><div class="stl-section-head"><h3>اطلاعات مشتری</h3></div><div>${esc(o.customer?.name||'—')} – ${esc(o.customer?.phone||'—')}</div></div>`}
    </div></div>
    ${dispatchStarted?'':`<div class="stl-section stl-payment-section"><div class="stl-section-head"><h3>${icon('receipt',17)} روش‌های تسویه</h3><span class="stl-hint-inline">پرداخت ترکیبی مجاز است؛ جمع مبالغ باید با مانده پس از کسر بیعانه برابر باشد.</span></div>${stlPaymentRowsHtml()}</div>`}
    <div id="stlErrors" class="stl-errors" hidden style="margin-top:8px"></div>
    ${stlFooterHtml(o)}
  </section>`;
}
window.BTSettlementRenderers={row:stlRowHtml,form:stlFormHtml};
async function salesPriorBalance(order){
 const id=order.customerId||order.visit?.customerId;
 if(!id||order.orderType==='STORE')return {unavailable:true};
 try{return await api('/api/customers/'+encodeURIComponent(id)+'/debts');}catch(_){return {error:true};}
}
function salesPriorBalanceHtml(data){
 if(!data||data.error)return '<section class="stl-prior-balance" role="status">ماندهٔ قبلی دریافت نشد؛ برای بررسی دوباره فرم را باز کنید.</section>';
 if(data.unavailable)return '<section class="stl-prior-balance" role="status">پروندهٔ مالی مشتری برای نمایش ماندهٔ قبلی در دسترس نیست.</section>';
 return `<section class="stl-prior-balance" data-prior-balance><b>ماندهٔ قبلی مشتری</b><span>بدهکار از قبل: ${money(data.balance||0)}</span><span>بستانکار از قبل: ${money(data.credit||0)}</span><small>فقط حساب‌های ثبت‌شده در سامانه نمایش داده می‌شوند؛ سوابق قدیمی ممکن است ثبت نشده باشند. این مانده در مبلغ فاکتور اعمال نشده است.</small></section>`;
}
function stlPaintForm(){
  const host = $('#stlMain'); if(!host || !stl.order) return;
  // A refresh of the same open form must not discard unsaved print settings.
  // Never carry them over to a different customer's order.
  const sameOrder=host.dataset.printOrderId===stl.orderId;
  const draft=sameOrder?salesPrintNotesRead(host):null;
  const invoiceDraft=sameOrder?[...host.querySelectorAll('[data-ti-form] [data-ti-price], [data-ti-form] [name=discountAmount], [data-ti-form] [name=additionsAmount]')].map(el=>({item:el.dataset.tiPrice,name:el.name,value:el.value})):[];
  host.dataset.printOrderId=stl.orderId;
  const restore=()=>{
    if(!draft)return;
    for(const key of ['order','warehouse','sales','rows'])host.querySelector(`[data-print-toggle="${key}"]`).checked=draft[key];
    const noPrice=host.querySelector('[data-print-no-price]');if(noPrice)noPrice.checked=!!draft.noPrice;
    host.querySelector('[data-print-sales-text]').value=draft.salesText;
    host.querySelector('[data-print-sales-wrap]').hidden=!draft.sales;
  };
  if(stl.order.transportWorkflow===1&&stl.order.deliveryMode==='DELIVERY'&&typeof transportSalesInvoicePanel==='function'){transportSalesInvoicePanel(stl.order);host.insertAdjacentHTML('beforeend',salesPriorBalanceHtml(stl.previousBalance));if(host.querySelector('[data-print-settings]'))restore();for(const saved of invoiceDraft){const input=saved.item?[...host.querySelectorAll('[data-ti-price]')].find(el=>el.dataset.tiPrice===saved.item):host.querySelector(`[data-ti-form] [name="${saved.name}"]`);if(input){input.value=saved.value;input.dispatchEvent(new Event('input',{bubbles:true}));}}return;}
  host.innerHTML = stlFormHtml(stl.order)+salesPriorBalanceHtml(stl.previousBalance);
  salesPrintNotesBind(host);restore();
  const driverSelect=host.querySelector('[data-stl-driver]');if(driverSelect)driverSelect.addEventListener('change',()=>{host.querySelector('[data-stl-plate]').innerHTML=plateViewHtml(stl.drivers.find(x=>x.id===driverSelect.value)?.plate,'—',true);});
  stlRecalc(); stlBindPayments();
}
function stlRecalc(){
  stlBilledItems().forEach(it=>{
    const amt = document.querySelector(`[data-stl-amount="${CSS.escape(it.id)}"]`);
    if(amt) amt.textContent = money(stlActive(it)?Math.round(it.delivered*it.price):0);
    const row = document.querySelector(`[data-stl-row="${CSS.escape(it.id)}"]`);
    if(row){
      row.classList.toggle('is-skip', !!it.skip);
      row.classList.toggle('needs-price', stlActive(it) && it.delivered>0 && !(it.price>0));
    }
    const cancel=document.querySelector(`[data-stl-cancel="${CSS.escape(it.id)}"]`); if(cancel)cancel.disabled=!!(it.voided||stl.order?.dispatch?.priceApprovedAt||(['ONSITE','REMOTE'].includes(stl.order?.orderType)&&stl.order?.deliveryMode!=='DELIVERY'&&it.delivered>0));
    const inp = document.querySelector(`[data-stl-price="${CSS.escape(it.id)}"]`);
    if(inp) inp.disabled = !!(it.voided || it.skip || it.outOfStock || stl.order?.dispatch?.priceApprovedAt);
  });
  const sub=document.getElementById('stlSubtotalAmount'); if(sub) sub.textContent=money(stlSubtotal());
  const kg=document.getElementById('stlTotalKg'); if(kg) kg.textContent = qty(stlKg())+' کیلوگرم';
  const writeOff=document.getElementById('stlWriteOffLine'),writeOffValue=document.getElementById('stlWriteOffAmount');if(writeOff)writeOff.hidden=!stl.zeroKind;if(writeOffValue)writeOffValue.textContent=money(stl.zeroKind?Math.max(0,stlOriginalTotal()):0);
  const tot=document.getElementById('stlTotalAmount'); if(tot) tot.textContent = money(stlTotal());
  const due=document.getElementById('stlDueAmount');if(due)due.textContent=money(stlDue());
  const dep=document.getElementById('stlDepositAmount');if(dep)dep.textContent=money(stlDeposit());
  const excess=document.getElementById('stlDepositExcess');if(excess)excess.hidden=!(stlDue()<0&&stlOriginalTotal()>0);
  stlRefreshAutoPayments();
}
function stlUpdateSigState(){
  const el=document.getElementById('stlSigState'); if(!el) return;
  el.textContent = stl.sig ? 'امضا ثبت شد' : 'امضای مشتری را روی کادر بکشید';
  el.classList.toggle('ok', !!stl.sig);
}
function stlUpdateFpState(){
  const el=document.getElementById('stlFpState'); if(!el) return;
  if(stl.fp){ el.textContent='اثر انگشت احراز شد.'; el.className='stl-state ok'; }
  else if(stl.manual){ el.textContent='تسویه بدون اثر انگشت (با مجوز دستی).'; el.className='stl-state warn'; }
  else { el.textContent='احراز اثر انگشت یا فعال‌کردن تسویه دستی الزامی است.'; el.className='stl-state'; }
}
function stlBindSig(){
  stl.signaturePad?.dispose();
  const c=document.getElementById('stlSig'); if(!c)return;
  stl.signaturePad=btSignaturePad(c,ink=>{stl.sig=ink;stlUpdateSigState();});
}
function stlClearSig(){ stl.signaturePad?.clear(); stl.sig=false; stlUpdateSigState();
}
let stlOpenSequence=0;
async function stlOpen(id){
  const notices=captureEntityNotices('order',id);
  const host=$('#stlMain'); if(!host || !id)return;
  const seq=++stlOpenSequence;
  const current=()=>seq===stlOpenSequence && host.isConnected && $('#stlMain')===host;
  host.innerHTML='<div class="stl-empty" role="status">در حال دریافت اطلاعات سفارش…</div>';
  try{
    const d=await api('/api/orders/'+encodeURIComponent(id));
    if(!current())return;
    const o=d.order;
    // A different workstation may already have issued this invoice, even if
    // this browser still shows a stale settlement row or selected order.
    if(o&&salesTransportInvoiceIssued(o)&&o.transportInvoice?.status==='PREPARED'){
      stlClose();toast('فاکتور ثبت شده است؛ برای بررسی و چاپ به کارتابل پخش مراجعه کنید.');
      if(app.page==='sales'&&app.sub.sales==='settlement')void salesSettlementRefresh();
      return false;
    }
    if(!o || o.status!=='SETTLEMENT_PENDING'){
      stlReset();host.innerHTML=stlEmptyHtml();toast('این سفارش دیگر در مرحله تسویه نیست.');
      if(app.page==='sales'&&app.sub.sales==='settlement')await renderSales('settlement');
      return;
    }
    const transport=o.transportWorkflow===1&&o.deliveryMode==='DELIVERY'&&o.orderType!=='STORE';
    let prices=[],drivers=[],devices=[],devicesError=false,voucherAmount=0;
    if(transport){
      // The dispatch invoice is priced from today's product list. Keep that
      // lookup best-effort so a temporary price-list outage does not hide the
      // handover or prevent staff from entering a price manually.
      try{prices=(await api('/api/prices')).prices||[];}catch(_){}
      // POS devices are only needed when the documents have returned.
      if(o.transportReturn){
        try{devices=(await api('/api/payment-devices')).devices||[];}catch(_){devicesError=true;}
      }
    }else{
      const [p,driverData,deviceData]=await Promise.all([api('/api/prices'),api('/api/dispatch/drivers'),api('/api/payment-devices')]);
      prices=p.prices||[];drivers=driverData.drivers||[];devices=deviceData.devices||[];
      try{voucherAmount=(await api('/api/settlement/voucher-settings')).amount||0;}catch(_){}
    }
    const previousBalance=await salesPriorBalance(o);
    if(!current())return;
    Object.assign(stl, {previousBalance,orderId:id, order:o, items:stlItemsOf(o,prices), prices, priceMap:Object.fromEntries(prices.map(x=>[x.productId,Number(x.price)])), drivers, devices, devicesError, voucherAmount, zeroKind:null, paymentRows:[{type:'CASH',amount:''}], discountAmount:0, additionsAmount:0, sig:false, fp:'', manual:false, busy:false});
    stl.discountAmount=Number(o.payment?.discountAmount ?? o.dispatch?.discountAmount ?? 0);
    stl.additionsAmount=Number(o.payment?.additionsAmount ?? o.dispatch?.additionsAmount ?? 0);
    app.selectedSettlement=id;
    document.querySelectorAll('.stl-queue-item').forEach(b=>b.classList.toggle('active', b.dataset.id===id));
    stlPaintForm();
    finishEntityNotices(notices);return true;
  }catch(e){
    if(!current())return;
    host.innerHTML=`<div class="stl-load-error" role="alert"><b>فرم سفارش باز نشد.</b><span>${esc(e.message||'خطا در دریافت اطلاعات سفارش')}</span><button type="button" class="btn btn-secondary btn-sm" data-stl="retry" data-id="${esc(id)}">تلاش دوباره</button></div>`;
    toast(e.message||'خطا در دریافت اطلاعات سفارش');
  }
}

function stlClose(){ stlOpenSequence++; stl.signaturePad?.dispose(); stlReset(); const host=$('#stlMain'); if(host) host.innerHTML=stlEmptyHtml(); document.querySelectorAll('.stl-queue-item.active').forEach(b=>b.classList.remove('active')); }
function stlValidateDispatch(){
  const errs=[];
  const active=stl.items.filter(stlActive);
  if(!active.some(i=>i.delivered>0)) errs.push('حداقل یک قلم تحویلی برای ارسال به پخش لازم است.');
  const noPrice=active.filter(i=>i.delivered>0&&!(i.price>0)).map(i=>i.name);
  if(noPrice.length) errs.push('قیمت هر کیلو را برای همهٔ اقلام تحویلی وارد کنید: '+noPrice.join('، ')+'.');
  if(stl.order?.deposit) errs.push('سفارش دارای بیعانه به پخش ارسال نمی‌شود.');
  if(stlTotal()<=0) errs.push('جمع مبلغ سفارش باید بیشتر از صفر باشد.');
  return errs;
}
function stlValidate(){
  const errs=[];
  const act=stl.items.filter(stlActive);
  if(!act.length) errs.push('هیچ قلم فعالی برای تسویه باقی نمانده است.');
  if(!act.some(i=>i.delivered>0)) errs.push('هیچ قلم تحویلی با وزن معتبر وجود ندارد.');
  const noPrice=act.filter(i=>i.delivered>0 && !(i.price>0)).map(i=>i.name);
  if(noPrice.length) errs.push('قیمت هر کیلو را برای این اقلام وارد کنید: '+noPrice.join('، ')+'.');
  if(!Number.isSafeInteger(stlOriginalTotal())||stlOriginalTotal()<=0||stlOriginalTotal()>1e12) errs.push('مبلغ نهایی پس از تخفیف و اضافات معتبر نیست.');
  const payments=stlCollectPayments();
  if(stlDue()<0) errs.push('بیعانه از مبلغ نهایی بیشتر است؛ ابتدا اضافه‌پرداخت را دستی تعیین تکلیف کنید.');
  if((stlDue()>0&&!payments.length)||payments.some(p=>!p.type||(!['GIFT','CONSUMPTION'].includes(p.type)&&p.amount<=0))) errs.push('برای هر روش تسویه، روش و مبلغ معتبر وارد کنید.');
  const paid=payments.reduce((s,p)=>s+p.amount,0);
  if(paid!==Math.max(0,stlDue())) errs.push('جمع روش‌های تسویه باید دقیقاً برابر مانده پس از کسر بیعانه باشد.');
  if(payments.some(p=>p.type==='EMPLOYEE_VOUCHER')&&!stl.voucherAmount) errs.push('مدیر باید ابتدا مبلغ بن پرسنل را تنظیم کند.');
  if(payments.some(p=>p.type==='POS'&&!p.deviceId)) errs.push('برای هر پرداخت پوز، دستگاه فعال انتخاب کنید.');
  if(payments.some(p=>p.type==='CARD_TRANSFER'&&(!p.bank||!p.reference))) errs.push('برای کارت‌به‌کارت، بانک مقصد و شناسه پیگیری را وارد کنید.');
  if(payments.some(p=>p.type==='CHECK'&&(!p.bank||!p.checkNumber||!p.dueDate))) errs.push('برای چک، بانک، شماره چک و تاریخ سررسید را وارد کنید.');
  return errs;
}
function stlShowErrors(list){
  const box=document.getElementById('stlErrors'); if(!box) return;
  if(!list.length){ box.hidden=true; box.innerHTML=''; return; }
  box.hidden=false; box.innerHTML='<b>برای تسویه:</b><ul>'+list.map(x=>`<li>${esc(x)}</li>`).join('')+'</ul>';
  box.scrollIntoView({block:'nearest'});
}
async function stlRefundExcess(){
 const id=stl.orderId, amount=-stlDue();if(!id||amount<=0||stlOriginalTotal()<=0||stl.refundBusy)return;
 if(!confirm(`آیا ${money(amount)} اضافه‌پرداخت را واقعاً به مشتری بازگردانده‌اید؟ این دکمه انتقال وجه انجام نمی‌دهد.`))return;
 const reference=prompt('شماره پیگیری یا توضیح استرداد دستی را وارد کنید:');if(reference===null)return;if(!reference.trim())return toast('شماره پیگیری یا توضیح استرداد الزامی است.');
 stl.refundBusy=true;try{const result=await api('/api/orders/'+encodeURIComponent(id)+'/deposit-partial-refund',{method:'POST',body:JSON.stringify({amount,reference,expectedRefundedAmount:Number(stl.order.deposit.refundedAmount||0)})});if(stl.orderId!==id)return;stl.order=result.order;const summary=document.querySelector('#stlMain .deposit-summary');if(summary)summary.outerHTML=depositSummaryHtml(stl.order.deposit);stlRecalc();stlShowErrors([]);toast('استرداد دستی ثبت شد.');}catch(e){toast(e.message);}finally{stl.refundBusy=false;}
}
async function stlSubmit(){
  if(!stl.orderId || stl.busy) return;
  const errs=stlValidate(); stlShowErrors(errs); if(errs.length) return;
  const items=stlBilledItems().map(it=>({ itemId:it.id, unitPrice: (it.voided||it.skip)?0:Number(it.price||0), cancelled: !!(it.voided||it.skip) }));
  const btn=document.getElementById('stlSubmitBtn'); stl.busy=true; if(btn){ btn.disabled=true; btn.textContent='در حال صدور فاکتور...'; }
  try{
    const d=await api('/api/orders/'+stl.orderId+'/settle',{method:'POST',body:JSON.stringify({items,discountAmount:stl.discountAmount,additionsAmount:stl.additionsAmount,settlementMethods:stlCollectPayments(),expectedVoucherAmount:stl.voucherAmount,printNotes:salesPrintNotesRead(document.getElementById('stlMain'))})});
    const no=d.order?.payment?.invoiceNumber||'';
    toast(`تسویه نهایی شد؛ فاکتور ${no} صادر شد.`);
    const doneId=d.order?.id;
    stlClose();
    await renderSales('settlement');
    if(doneId) previewInvoice(doneId);
  }catch(e){
    stl.busy=false; if(btn){ btn.disabled=false; btn.textContent='تایید و صدور فاکتور'; }
    stlShowErrors([e.message]);
  }
}
async function stlCapture(){
  const id=stl.orderId;if(!id||stl.captureBusy)return;
  stl.captureBusy=true; const el=document.getElementById('stlFpState');
  const button=document.querySelector('[data-stl="fp"]');if(button)button.disabled=true;
  if(el){el.textContent='در حال دریافت احراز از حسگر مورد اعتماد سمت سرور…';el.className='stl-state';}
  try{
    const d=await api('/api/fingerprint/capture',{method:'POST',body:JSON.stringify({orderId:id})});
    if(stl.orderId!==id)return;
    stl.fp=d.fingerprintRef;stl.manual=false;stlUpdateFpState();
    toast(d.mock?'توجه: احراز آزمایشی ثبت شد؛ برای محیط واقعی معتبر نیست.':'احراز اثر انگشت با موفقیت ثبت شد.');
  }catch(err){
    if(stl.orderId!==id)return;
    stl.fp='';if(el&&el.isConnected){el.textContent=err.message;el.className='stl-state warn';}toast(err.message);
  }finally{
    stl.captureBusy=false;if(button?.isConnected)button.disabled=false;
    if(stl.orderId===id){const m=document.querySelector('[data-stl-manual]');if(m)m.checked=stl.manual;}
  }
}
// Overrides for the older names (last definition wins). None of these recurse.
function renderSettlementForm(o){ if(!o || stl.orderId!==o.id) return; stlPaintForm(); }
async function stlRequestCancellation(button,lastItem=null){
 const id=stl.orderId;if(!id||button.disabled)return;
 const reason=prompt('دلیل انصراف مشتری را وارد کنید:');if(!reason?.trim())return;
 if(!confirm('درخواست به انبار ارجاع شود؟ لغو و خروج بدون کالا فقط پس از بررسی و تأیید انبار انجام می‌شود.'))return;
 button.disabled=true;
 try{await api('/api/orders/'+encodeURIComponent(id)+'/settlement-cancellation',{method:'POST',body:JSON.stringify({reason:reason.trim(),...(lastItem?{lastItemCancellation:true,expectedOrderId:lastItem.orderId,expectedUpdatedAt:lastItem.updatedAt,expectedItemId:lastItem.itemId}:{})})});stlClose();toast('درخواست انصراف به انبار ارجاع شد؛ تأیید بازگشت کالا لازم است.');if(app.salesCache)app.salesCache.fetchedAt=0;await renderSales('settlement');await refreshIndicators();}
 catch(e){button.disabled=false;toast(e.message);}
}
async function stlRequestLineCancellation(button){
 const o=stl.order;if(!o)return;const active=(o.items||[]).filter(i=>i.itemStatus!=='CANCELLED');
 if(active.length<=1){if(!o.visitId)return toast('آخرین قلم باید از مسیر لغو کل سفارش و بررسی مراجعه تعیین تکلیف شود.');if(active.length!==1)return toast('قلم فعالی برای لغو وجود ندارد.');return stlRequestCancellation(button,{orderId:o.id,updatedAt:o.updatedAt,itemId:active[0].id});}
 const rows=active.filter(i=>Number(i.deliveredKg)>0&&i.warehouseStatus!=='OUT_OF_STOCK');
 if(!rows.length)return toast('قلم تحویلی قابل انتخاب وجود ندارد.');
 openModal('درخواست لغو ردیف پس از سند',`<form id="lineCancelRequestForm"><p>سند اصلی و سابقه تحویل حفظ می‌شود. انبار بازگشت کالا یا نبود تحویل را بررسی می‌کند و سپس فروش باید لغو را نهایی کند.</p><label>قلم<select name="itemId" required>${rows.map(i=>`<option value="${esc(i.id)}">${esc(i.product?.name||'محصول')} — ${qty(i.deliveredKg)} کیلوگرم</option>`).join('')}</select></label><label>دلیل<textarea name="reason" maxlength="300" required></textarea></label><div class="modal-actions"><button type="button" class="btn btn-secondary" data-action="close-modal">انصراف</button><button type="submit" class="btn btn-primary">ارجاع به انبار</button></div></form>`);
 const form=$('#lineCancelRequestForm');form.onsubmit=async e=>{e.preventDefault();const submit=form.querySelector('[type=submit]'),item=rows.find(row=>row.id===form.elements.itemId.value);if(!item)return toast('قلم انتخاب‌شده معتبر نیست.');submit.disabled=true;try{await api('/api/orders/'+encodeURIComponent(o.id)+'/line-cancellation-request',{method:'POST',body:JSON.stringify({itemId:item.id,reason:form.elements.reason.value,expectedUpdatedAt:o.updatedAt,expectedDocumentNo:o.warehouseDocumentNo,expectedProductId:item.productId,expectedDeliveredKg:Number(item.deliveredKg)})});closeModal();stlClose();toast('درخواست برای بررسی به انبار ارسال شد؛ تسویه تا تعیین تکلیف متوقف است.');await salesSettlementRefresh();await refreshIndicators();}catch(err){submit.disabled=false;toast(err.message);}};
}
function selectSettlement(id){ return stlOpen(id); }
function finalSettle(id){ if(id && stl.orderId!==id) return stlOpen(id); return stlSubmit(); }
if(!window.__stlBoundV374){
  window.__stlBoundV374=true;
  document.addEventListener('click', e=>{
    const t=e.target.closest && e.target.closest('[data-stl]'); if(!t) return;
    const a=t.dataset.stl;
    if(a==='select'&&t.dataset.action==='select-settlement')return;
    if(a==='select'||a==='retry') return stlOpen(t.dataset.id);
    if(a==='close') return stlClose();
    if(a==='send-dispatch') return sendToDispatch(stl.orderId, ()=>stlOpen(stl.orderId));
    if(a==='sig-clear') return stlClearSig();
    if(a==='fp') return stlCapture();
    if(a==='reopen'){ if(stl.orderId) return reopenSettlementToWarehouse(stl.orderId); return; }
    if(a==='cancel-purchase') return stlRequestCancellation(t);
    if(a==='cancel-line-after-document') return stlRequestLineCancellation(t);
    if(a==='refund-deposit-excess') return stlRefundExcess();
    if(a==='submit') return stlSubmit();
  });
  document.addEventListener('input', e=>{
    const t=e.target;
    if(t.matches?.('[data-stl-adjust]')){stlFormatPriceInput(t);stl[t.dataset.stlAdjust]=stlPrice(t.value);stlRecalc();stlShowErrors([]);return;}
    if(!t.matches || !t.matches('[data-stl-price]')) return;
    const it=stl.items.find(x=>x.id===t.dataset.stlPrice); if(!it) return;
    stlFormatPriceInput(t); it.price=stlPrice(t.value); stlRecalc(); stlShowErrors([]);
  });
  document.addEventListener('focusout', e=>{
    const t=e.target; if(!t.matches || !t.matches('[data-stl-price]')) return;
    const it=stl.items.find(x=>x.id===t.dataset.stlPrice); if(it) t.value=stlFmtPrice(it.price);
  });
  document.addEventListener('change', e=>{
    const t=e.target; if(!t.matches) return;
    if(t.matches('[data-stl-cancel]')){ if(stl.order?.dispatch?.priceApprovedAt){t.checked=false;t.disabled=true;return;} const it=stl.items.find(x=>x.id===t.dataset.stlCancel); if(it){ it.skip=t.checked; stlRecalc(); stlShowErrors([]); } return; }
    if(t.matches('[data-stl-manual]')){ stl.manual=t.checked; if(stl.manual) stl.fp=''; stlUpdateFpState(); stlShowErrors([]); }
  });
}

/* ================================================================
   v37.0.6 — کارتابل باسکول (ورود/خروج وسیله، وزن خالص، کالا)
   - وزن زنده از عامل سریال (PU 850) یا شبیه‌ساز می‌آید؛ بخش زنده فقط اعداد را به‌روز می‌کند و فرم را پاک نمی‌کند
   - تشخیص خودکار: اولین وزن «ورود»، وزن دوم «خروج»؛ سنگین‌تر بار و سبک‌تر خالی است (بدون آستانه)
   ================================================================ */
app.sc = app.sc || { state:null, sig:'', busy:false };
const SC_UNITS = ['کیلوگرم','بسته','عدد','کارتن'];
