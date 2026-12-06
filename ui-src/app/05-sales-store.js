function operationProductSearch(i,q,prefix,draftKey){
  searchProductOptions($(`[data-op-product-search="${prefix}-${i}"]`),$(`[data-op-suggest="${prefix}-${i}"]`),q,p=>`<button type="button" class="op-product-option" data-action="op-pick-product" data-prefix="${esc(prefix)}" data-draft-key="${esc(draftKey)}" data-index="${i}" data-product-id="${esc(p.id)}" data-label="${esc(p.name)}" data-quick="${esc(p.quickCode)}"><span><b>${esc(p.name)}</b><small>کد سریع ${esc(p.quickCode)} • ${esc(p.defaultUnit)}</small></span>${icon('check',16)}</button>`);
}
function pickOperationProduct(i,id,label,quick,prefix,draftKey){
  const row=app[draftKey]?.[i]; if(!row)return;
  row.productId=id; row.productLabel=label; row.quickCode=quick;
  const inp=$(`[data-op-product-search="${prefix}-${i}"]`); if(inp)inp.value=label;
  const box=$(`[data-op-suggest="${prefix}-${i}"]`); if(box)box.innerHTML='';
  renderOrderLineArea(prefix,draftKey);
  const qtyInput=$(`[data-op-qty="${prefix}-${i}"]`);if(qtyInput){qtyInput.focus();qtyInput.select?.();}
  toast('محصول انتخاب شد.');
}
function renderOrderLineArea(prefix,draftKey){
  const box=prefix==='storeedit'?$('#store-edit-lines'):prefix==='storeaddition'?$('#store-addition-lines'):$(`#${prefix}-lines`); if(!box)return;
  box.innerHTML=renderDraftLinesTable(app[draftKey].map((x,i)=>renderProductPickerLine(x,i,prefix)));
  bindOperationLines(prefix,draftKey); updateOpSummary(draftKey,`${prefix}-summary`);
}
function updateOpSummary(draftKey,elementId){
  const box=$(`#${elementId}`); if(!box)return;
  const rows=(app[draftKey]||[]).filter(x=>x.productId&&n(x.requestedQty)>0);
  const totalQty=rows.reduce((s,x)=>s+n(x.requestedQty),0);
  box.innerHTML=`<div class="mini-stat"><span>اقلام معتبر</span><strong>${qty(rows.length)}</strong></div><div class="mini-stat"><span>مجموع مقدار درخواستی</span><strong>${qty(totalQty)}</strong></div><div class="summary-lines">${rows.map(x=>`<div><span class="summary-product"><span class="code-pill">${esc(x.quickCode||'')}</span>${esc(x.productLabel)}</span><b>${qty(x.requestedQty)} ${esc(x.requestedUnit)}</b></div>`).join('')||'<div class="empty compact-empty">هنوز قلمی برای سفارش ثبت نشده است.</div>'}</div>`;
}

/* unified navigation */

/* dashboard */
function metricCard(label,value,hint,ico){return `<article class="metric-card"><div class="metric-icon">${icon(ico,22)}</div><div><span>${esc(label)}</span><strong>${qty(value)}</strong><small>${esc(hint)}</small></div></article>`}

/* sales tabs and operational intake */
function renderSalesTabs(tab){
  const map={intake:'onsite',orders:'flow',stores:'stores',remote:'remote',settlement:'settlement',invoices:'settlement'};
  tab=map[tab]||tab;
  const counts={onsite:badgeCount('salesIntake'),remote:badgeCount('salesRemote'),stores:badgeCount('store')+badgeCount('storeScheduled'),flow:badgeCount('salesFlow'),settlement:badgeCount('salesSettlement'),future:badgeCount('salesFuture')};
  const items=[['onsite','حضوری','مشتریان نگهبانی','gate'],['remote','غیرحضوری','سفارش‌های تلفنی','phone'],['stores','فروشگاه‌ها','تأیید و زمان‌بندی','sales'],['flow','در جریان','ارسال‌شده به انبار','truck'],['settlement','تسویه','فاکتور و خروج','receipt'],['future','سفارش‌های روزهای آتی','برنامه‌ریزی ارسال','calendar']];
  return `<nav class="v30-legacy-sales-tabs" aria-label="شش بخش کارتابل فروش">${items.map(([id,label,sub,ico],i)=>`<button type="button" class="v26-sales-tab v30-sales-tab ${tab===id?'active':''}" data-sales-tab="${id}"><span class="v26-tab-index">${fa(String(i+1).padStart(2,'0'))}</span><span class="v26-tab-icon">${icon(ico,20)}</span><span class="v26-tab-copy"><strong>${esc(label)}</strong><small>${esc(sub)}</small></span><b class="v26-tab-count ${counts[id]>0?'show':''}">${counts[id]>0?qty(counts[id]):''}</b></button>`).join('')}</nav>`;
}

function activateSalesView(){setHeader('فروش','کارتابل فروش','ثبت سفارش، سفارش‌های در جریان، سفارش غیرحضوری، تسویه و فاکتور');}
function renderSalesIntakeV21(visits){
  return `<div class="sales-workspace v21-workspace"><section class="op-panel intake-panel"><div class="op-panel-head"><div><span class="eyebrow">COUNTER QUEUE</span><h2>مراجعه‌کنندگان آماده ثبت سفارش</h2><p>مشتری را انتخاب کنید تا فرم سفارش مستقل باز شود.</p></div><div class="queue-total"><strong>${qty(visits.length)}</strong><span>منتظر اقدام</span></div></div><div class="search-bar-v21"><span>${icon('search',18)}</span><input id="salesSearchV21" placeholder="جستجوی نام، شماره تماس یا پلاک"></div><div id="salesVisitListV21" class="customer-queue-v21">${visits.map(v=>`<button class="customer-row-v21" data-action="open-order" data-id="${v.id}"><span class="customer-avatar-v21">${esc(initials(v.customer?.name||''))}</span><span class="customer-row-main"><b>${esc(v.customer?.name||'—')}</b><small>${esc(v.customer?.phone||'—')} • ${plateViewHtml(v.customer?.plate, 'بدون پلاک', true)}</small></span><span class="customer-row-time">${dt(v.createdAt)}</span><span class="row-arrow">${icon('arrow',18)}</span></button>`).join('')||'<div class="empty">مراجع‌کننده‌ای در صف نیست.</div>'}</div></section><aside class="op-sidecard"><div class="sidecard-top"><span class="eyebrow">QUICK VIEW</span><span class="live-pulse"><i></i> زنده</span></div><h3>فرآیند فروش</h3><div class="quick-flow-v21">${[['۱','ورود مشتری','تکمیل شده'],['۲','ثبت سفارش','این مرحله'],['۳','ارسال به انبار','بعد از تایید']].map((x,i)=>`<div class="quick-flow-item ${i===1?'active':''}"><span>${x[0]}</span><div><b>${x[1]}</b><small>${x[2]}</small></div></div>`).join('')}</div></aside></div>`;
}
function renderSalesOrdersV21(orders){
  return `<section class="op-panel v21-orders-panel"><div class="op-panel-head"><div><span class="eyebrow">ORDER PIPELINE</span><h2>سفارش‌های در جریان</h2><p>نمای کامل سفارش تا قبل از تسویه، همراه با نوع سفارش و آخرین وضعیت.</p></div><div class="panel-head-actions"><span class="live-pulse"><i></i> زنده</span></div></div><div class="order-board-v21">${orders.map(o=>`<article class="order-card-v21"><div class="order-card-top"><div><span class="order-code">${esc(fa(o.orderNo||'—'))}</span>${orderKindBadge(o)}${o.scheduledDate?`<span class="date-chip">${dateLabel(o.scheduledDate)} • ${esc((o.scheduledAt||'').slice(11,16)||'—')}</span>`:''}</div>${badge(o.status)}</div><div class="order-customer-v21"><div class="customer-avatar-v21">${esc(initials(storeAwareOrderName(o)))}</div><div><b>${esc(storeAwareOrderName(o))}</b><small>${esc(storeAwareOrderPhone(o))}</small></div></div><div class="order-card-meta"><span><b>${qty((o.items||[]).filter(i=>i.itemStatus!=='CANCELLED').length)}</b> قلم</span><span>ثبت: ${dt(o.createdAt)}</span><span>آخرین اقدام: ${dt(o.updatedAt||o.createdAt)}</div><div class="order-preview-lines">${(o.items||[]).filter(i=>i.itemStatus!=='CANCELLED').slice(0,3).map(i=>`<div><span>${esc(i.product?.name||'')}</span><b>${qty(i.requestedQty)} ${esc(i.requestedUnit)}</b></div>`).join('')}${(o.items||[]).filter(i=>i.itemStatus!=='CANCELLED').length>3?`<small>+ ${qty((o.items||[]).filter(i=>i.itemStatus!=='CANCELLED').length-3)} قلم دیگر</small>`:''}</div><div class="order-card-actions"><button class="btn btn-secondary" data-action="order-details" data-id="${o.id}">${icon('eye',15)} جزئیات کامل</button>${o.status==='RETURNED_TO_SALES'?`<button class="btn btn-secondary" data-action="edit-returned-order" data-id="${o.id}">${icon('edit',15)} اصلاح سفارش</button><button class="btn btn-primary" data-action="resubmit-order" data-id="${o.id}">${icon('send',15)} ارسال مجدد به انبار</button>`:''}</div></article>`).join('')||'<div class="empty">سفارش در جریان برای نمایش وجود ندارد.</div>'}</div></section>`;
}

function renderStoreApprovalV22(orders){return `<section class="store-approval-v22 op-panel"><div class="op-panel-head"><div><span class="eyebrow">STORE APPROVAL DESK</span><h2>سفارش‌های فروشگاه</h2><p>سفارش را بررسی کنید؛ <strong>تاریخ و ساعت ارسال فقط توسط واحد فروش</strong> تعیین می‌شود.</p></div><span class="queue-total"><strong>${qty(orders.length)}</strong><span>در انتظار بررسی</span></span></div><div class="store-approval-list-v22">${orders.map(o=>`<article class="store-approval-card-v22"><div class="store-approval-top"><div><span class="order-code">${esc(fa(o.orderNo||'—'))}</span><span class="type-chip remote">فروشگاه</span></div><span class="date-chip muted">${o.scheduledDate?`${dateLabel(o.scheduledDate)} • ${esc((o.scheduledAt||'').slice(11,16)||'—')}`:'زمان ارسال تعیین نشده'}</div><div class="store-approval-customer"><div class="customer-avatar-v21">${esc(initials(o.storeName||''))}</div><div><b>${esc(o.storeName||'فروشگاه')}</b></div></div><div class="store-approval-items">${(o.items||[]).filter(i=>i.itemStatus!=='CANCELLED').map(i=>`<div><span>${esc(i.product?.name||'')}</span><b>${qty(i.requestedQty)} ${esc(i.requestedUnit)}</b></div>`).join('')}</div><div class="store-approval-foot"><span>یادداشت: ${esc(o.notes||'بدون یادداشت')}</span><div class="toolbar"><button class="btn btn-secondary" data-action="store-order-details" data-id="${o.id}">${icon('eye',15)} جزئیات</button><button class="btn btn-primary" data-action="approve-store-order" data-id="${o.id}">${icon('calendar',15)} بررسی و تعیین زمان</button></div></div></article>`).join('')||'<div class="empty">سفارش فروشگاهی در انتظار بررسی وجود ندارد.</div>'}</div></section>`}


function bindSalesV21(tab){
  $('#content').onclick=async e=>{
    const sub=e.target.closest('[data-sub]'); if(sub){const [k,v]=sub.dataset.sub.split(':');app.sub[k]=v;await renderSales(v);return;}
    const el=e.target.closest('[data-action]'); if(!el)return; const a=el.dataset.action;
    if(a==='open-order')return openOrder(el.dataset.id);
    if(a==='back-order-intake'){app.orderDraft=[];return renderSales('onsite');}
    if(a==='order-details')return openOrderDetails(el.dataset.id);
    if(a==='pickup-date')return pickupChangeDate(el.dataset.id);
    if(a==='pickup-approve')return pickupApprove(el.dataset.id,el);
    if(a==='edit-returned-order')return openReturnedOrderEditor(el.dataset.id);
    if(a==='resubmit-order')return resubmitOrder(el.dataset.id);
    if(a==='op-pick-product')return pickOperationProduct(Number(el.dataset.index),el.dataset.productId,el.dataset.label,el.dataset.quick,el.dataset.prefix,el.dataset.draftKey);
    if(a==='op-remove-line'){const key=el.dataset.draftKey||'orderDraft'; const i=Number(el.dataset.index); if(app[key]?.length>1){app[key].splice(i,1);renderOrderLineArea(el.dataset.prefix,key)} return;}
    if(a==='submit-order')return submitOrder(el.dataset.id);
    if(a==='remote-add-line'){app.remoteDraft.push(defaultOrderLine());renderOrderLineArea('remote','remoteDraft');return;}
    if(a==='select-settlement')return selectSettlement(el.dataset.id);
    if(a==='back-settlement')return renderSales('settlement');
    if(a==='final-settle')return finalSettle(el.dataset.id);
    if(a==='fingerprint-capture')return fingerprintCapture();
    if(a==='clear-signature'){clearSignature();return}
    if(a==='invoice'||a==='print-invoice')return a==='invoice'?previewInvoice(el.dataset.id,Number(el.dataset.run)||null):printInvoice(el.dataset.id,Number(el.dataset.run)||null);
    if(a==='cancel-remote')return cancelRemoteOrder(el.dataset.id);
    if(a==='edit-remote')return editRemoteOrder(el.dataset.id);
  };
  const search=$('#salesSearchV21'); if(search) search.addEventListener('input',async()=>{const q=search.value.trim().toLowerCase();const visits=(await api('/api/visits')).visits||[];const filtered=visits.filter(v=>v.status==='WAITING_SALES' && [v.customer?.name,v.customer?.phone,v.customer?.plate].some(x=>String(x||'').toLowerCase().includes(q)));$('#salesVisitListV21').innerHTML=filtered.map(v=>`<button class="customer-row-v21" data-action="open-order" data-id="${v.id}"><span class="customer-avatar-v21">${esc(initials(v.customer?.name||''))}</span><span class="customer-row-main"><b>${esc(v.customer?.name||'—')}</b><small>${esc(v.customer?.phone||'—')} • ${plateViewHtml(v.customer?.plate, 'بدون پلاک', true)}</small></span><span class="customer-row-time">${dt(v.createdAt)}</span><span class="row-arrow">${icon('arrow',18)}</span></button>`).join('')||'<div class="empty">موردی پیدا نشد.</div>';});
}
async function refreshSalesV21(tab){
  try{
    if(app.page!=='sales' || app.sub.sales!==tab)return;
    if(tab==='intake'){const visits=(await api('/api/visits')).visits||[];const l=$('#salesVisitListV21');if(l)l.innerHTML=visits.filter(v=>v.status==='WAITING_SALES').map(v=>`<button class="customer-row-v21" data-action="open-order" data-id="${v.id}"><span class="customer-avatar-v21">${esc(initials(v.customer?.name||''))}</span><span class="customer-row-main"><b>${esc(v.customer?.name||'—')}</b><small>${esc(v.customer?.phone||'—')} • ${plateViewHtml(v.customer?.plate, 'بدون پلاک', true)}</small></span><span class="customer-row-time">${dt(v.createdAt)}</span><span class="row-arrow">${icon('arrow',18)}</span></button>`).join('')||'<div class="empty">مراجع‌کننده‌ای در صف نیست.</div>';}
    else if(tab==='orders'){const orders=(await api('/api/orders')).orders||[];const panel=$('.v21-orders-panel');if(panel){const replacement=htmlToElement(renderSalesOrdersV21(orders.filter(o=>['WAREHOUSE_PENDING','RETURNED_TO_SALES'].includes(o.status))));panel.replaceWith(replacement);}}
    else if(tab==='stores'){const orders=(await api('/api/orders')).orders||[];const panel=$('.store-approval-v22');if(panel){const replacement=htmlToElement(renderStoreApprovalV22(orders.filter(o=>o.orderType==='STORE'&&o.status==='STORE_PENDING_SALES')));panel.replaceWith(replacement);}}
    else if(tab==='remote'){const orders=(await api('/api/orders')).orders||[];const l=$('#remoteOrderList');if(l)l.innerHTML=remoteOrderRows(orders.filter(o=>o.orderType==='REMOTE'&&['SCHEDULED_REMOTE','WAREHOUSE_PENDING','RETURNED_TO_SALES'].includes(o.status)));}
    await refreshIndicators();
  }catch{}
}

/* independent order entry */

/* remote order handlers */
async function editRemoteOrder(id){return editFutureV25(id);}
async function cancelRemoteOrder(id){if(!confirm('این سفارش غیرحضوری لغو شود؟'))return;try{await api('/api/orders/'+id+'/cancel-remote',{method:'POST',body:JSON.stringify({reason:'لغو توسط فروش'})});toast('سفارش غیرحضوری لغو شد.');await renderSales('remote')}catch(e){toast(e.message)}}


// چاپ فقط وزن همان محمولهٔ ارسال‌شده؛ سند تسویه یا تأیید دریافت نیست.
function storeServicePrintButtons(id,runs,kind){
  const available=new Set(runs||[]);
  return `<div class="store-service-print">${(kind==='PARTIAL'?[1]:[1,2]).map(run=>`<button type="button" class="btn btn-secondary btn-sm" data-action="print-store-service" data-id="${esc(id)}" data-run="${run}" ${available.has(run)?'':'disabled title="سرویس هنوز ارسال نشده است"'}>${icon('receipt',14)} ${kind==='PARTIAL'?'چاپ محموله سفارش جزئی':'چاپ سرویس '+(run===1?'اول':'دوم')}</button>`).join('')}</div>`;
}
// Separate sales copy of the warehouse handover document; it does not record handover.
function storeSalesDocumentButtons(o,compact=false,includePrint=true,includeEdit=true){
 const sent=new Set(storeAvailableRuns(o)),payments=Array.isArray(o.payments)?o.payments:[],role=normalizeRole(app.user?.roleCode),runs=o.storeOrderKind==='PARTIAL'?[1]:[1,2];
 const editState=run=>{const payment=payments.find(row=>Number(row.deliveryRun)===run);return payment?{payment,edit:(o.documentEdits||[]).slice().reverse().find(row=>row.paymentId===payment.id)}:null;};
 const editActions=includeEdit?runs.map(run=>{
  const state=editState(run);if(!state||!sent.has(run))return '';
  if(state.edit?.status==='PENDING_WAREHOUSE')return `<span class="badge orange">اصلاح سرویس ${run===2?'دوم':'اول'} در صف انبار</span>`;
  const {payment}=state,shipment=run===1?o.storeRunOps?.r1Shipment:o.storeRunOps?.r2Shipment,base=shipment?.sentAt||payment.verifiedAt||payment.createdAt||'',stamp=Date.parse(base),expires=Number.isFinite(stamp)?stamp+7*24*60*60*1000:NaN,locked=role!=='admin'&&(!Number.isFinite(expires)||serverEpoch()>expires);
  return `<button type="button" class="btn btn-ghost btn-sm" data-action="sales-warehouse-edit-request" data-id="${esc(o.id)}" data-payment-id="${esc(payment.id)}" ${locked?'disabled title="مهلت ۷ روزه گذشته یا زمان سند ثبت نشده است؛ فقط مدیر مجاز است"':''}>${icon('scale',14)} ${locked?'فقط مدیر: اصلاح وزن':'ارجاع اصلاح وزن/محصول'} · سرویس ${run===2?'دوم':'اول'}</button>`;
 }).join(''):'';
 const printActions=includePrint?runs.map(run=>{
  const state=editState(run);if(state?.edit?.status==='PENDING_WAREHOUSE')return '';
  return `<button type="button" class="btn btn-secondary btn-sm" data-action="sales-store-document-print" data-id="${esc(o.id)}" data-run="${run}" ${sent.has(run)?'':'disabled title="این سرویس هنوز ارسال نشده است"'}>${icon('receipt',14)} ${o.storeOrderKind==='PARTIAL'?(compact?'سند جزئی':'چاپ سند محموله سفارش جزئی برای فروش'):`چاپ سرویس ${run===1?'اول':'دوم'}`}</button><button type="button" class="btn btn-secondary btn-sm" data-action="sales-store-print-notes" data-id="${esc(o.id)}" data-run="${run}" ${sent.has(run)?'':'disabled'}>تنظیم توضیحات ${run===1?'اول':'دوم'}</button>`;
 }).join(''):'';
 const actions=printActions+editActions;
 return actions?`<div class="store-service-print">${actions}</div>`:'';
}
function storeSalesReviewButtons(o){
 if(o.transportWorkflow!==1)return '';
 return (o.storeOrderKind==='PARTIAL'?[1]:[1,2]).map(run=>{
  const key=String(run),hand=o.transportHandovers?.[key];
  return hand&&!o.transportStoreReviews?.[key]&&!o.transportStoreTrips?.[key]?`<button type="button" class="btn btn-primary btn-sm" data-action="sales-store-review" data-id="${esc(o.id)}" data-run="${run}">بررسی و تأیید ${o.storeOrderKind==='PARTIAL'?'محموله':`سرویس ${run===1?'اول':'دوم'}`}</button>`:'';
 }).join('');
}
async function salesStoreReview(id,run){
 try{
  const {document:doc}=await api('/api/sales/store-documents/'+encodeURIComponent(id)+'/'+run);
  if(!doc.handedOverToDriver)return toast('ابتدا انبار تحویل فیزیکی به راننده را ثبت کند.');
  const state=await salesPrintNotesGet(id,'store-'+run);
  openModal('بررسی فروش پیش از خروج',salesPrintNotesControls(state)+whStoreDocument(doc)+`<p>پس از بررسی سند و محموله، تأیید فروش را ثبت کنید. تأیید خروج فیزیکی بر عهده نگهبانی است.</p><div class="modal-actions"><button type="button" class="btn btn-secondary" data-action="close-modal">بستن</button><button type="button" class="btn btn-primary" data-confirm-store-review>تأیید بررسی و ارسال به نگهبانی</button></div>`);
  const root=$('#modal');salesPrintNotesBind(root);
  root.querySelector('[data-confirm-store-review]').onclick=async e=>{if(!confirm('سند، وزن و راننده همین سرویس را بررسی و تأیید می‌کنید؟'))return;const b=e.currentTarget;b.disabled=true;try{await api('/api/sales/store-transport/'+encodeURIComponent(id)+'/'+run+'/review',{method:'POST',body:JSON.stringify({reviewConfirmed:true,expectedPrintNotesRevision:state.revision,printNotes:salesPrintNotesRead(root)})});closeModal();toast('بررسی فروش ثبت شد؛ سرویس منتظر تأیید خروج نگهبانی است.');if(app.salesCache)app.salesCache.fetchedAt=0;await renderSales('stores');await refreshIndicators();}catch(err){b.disabled=false;toast(err.message);}};
 }catch(e){toast(e.message);}
}
async function printSalesStoreDocument(id,run){
 try{const {document:doc}=await api('/api/sales/store-documents/'+encodeURIComponent(id)+'/'+run);const state=await salesPrintNotesGet(id,'store-'+run);whPrintDocument({...doc,_salesPrintNotes:state},run);}catch(e){toast(e.message);}
}
async function configureSalesStoreDocument(id,run){
 try{
  const {document:doc}=await api('/api/sales/store-documents/'+encodeURIComponent(id)+'/'+run);let state=await salesPrintNotesGet(id,'store-'+run);
  openModal('تنظیم توضیحات سند سرویس',salesPrintNotesControls(state)+`<div data-store-print-preview></div><div class="modal-actions"><button type="button" class="btn btn-secondary" data-action="close-modal">بستن</button><button type="button" class="btn btn-primary" data-store-settings-print>ذخیره و چاپ سند</button></div>`);
  const root=$('#modal'),paint=()=>{root.querySelector('[data-store-print-preview]').innerHTML=whStoreDocument({...doc,_salesPrintNotes:{...state,settings:salesPrintNotesRead(root)}});};
  salesPrintNotesBind(root);root.querySelector('[data-print-settings]').addEventListener('change',paint);root.querySelector('[data-print-sales-text]').addEventListener('input',paint);paint();
  root.querySelector('[data-store-settings-print]').onclick=async e=>{const b=e.currentTarget;b.disabled=true;try{state=await salesPrintNotesSave(id,'store-'+run,state,root);whPrintDocument({...doc,_salesPrintNotes:state},run);}catch(err){toast(err.message);}finally{b.disabled=false;}};
 }catch(e){toast(e.message);}
}
function storeAvailableRuns(o){return [1,2].filter(run=>{const sh=run===1?o?.storeRunOps?.r1Shipment:o?.storeRunOps?.r2Shipment;return o?.transportHandovers?.[String(run)]?.document?.lines?.length||sh?.itemIds?.length||Object.keys(sh?.weights||{}).length||[...(o?.dispatchRuns||[]),...(o?.dispatches||[]),o?.dispatch].some(d=>Number(d?.run)===run&&(d?.shipmentItemIds?.length||Object.keys(d?.shipmentWeights||{}).length))||(o?.payments||[]).some(p=>Number(p.deliveryRun)===run&&p.priceLines?.length);});}
function printStoreService(id,run,merge){
  const params=new URLSearchParams({id,run});if(merge!==undefined)params.set('merge',merge?'1':'0');
  return BTPrintFrame.url('/store-service-print.html',{query:params.toString()});
}
async function printStoreReturns(id){
  try{
    const {order,returns}=await api('/api/orders/'+encodeURIComponent(id)+'/returns');
    if(!Array.isArray(returns)||!returns.length)throw Error('برای این سفارش کالای مرجوعی ثبت نشده است.');
    const rows=returns.map((item,index)=>`<tr><td>${fa(index+1)}</td><td>${esc(item.productName||'—')}</td><td>${qty(item.kg)}</td><td>${esc(item.reason||'بدون توضیح')}</td><td>${esc(item.driverName||'—')}</td><td dir="ltr">${esc(fa(item.driverPlate||'—'))}</td><td>${esc(formatDateTime24(item.deliveredAt||item.createdAt))}</td></tr>`).join('');
    const total=returns.reduce((sum,item)=>sum+Number(item.kg||0),0);
    const title=`چاپ مرجوعی سفارش ${fa(order.orderNo||'—')}`;
    return BTPrintFrame.html(BTPrintDigits.documentHtml(`<!doctype html><html lang="fa" dir="rtl"><head><meta charset="utf-8"><link rel="stylesheet" href="/fonts.css"><title>${esc(title)}</title><style>
      @page{size:A4 portrait;margin:12mm}*{box-sizing:border-box}body{margin:0;color:#202a33;font:11px/1.8 Vazirmatn,Tahoma,sans-serif}.return-sheet{max-width:186mm;margin:0 auto}.return-head{display:flex;align-items:center;justify-content:space-between;gap:14px;border-bottom:2px solid #9f1c32;padding-bottom:10px}.return-brand{display:flex;align-items:center;gap:9px}.return-brand img{width:42px;height:42px;object-fit:contain}.return-brand b,.return-brand span{display:block}.return-brand b{font-size:17px;color:#8b182b}.return-brand span{font-size:9px;color:#586672}.return-title{text-align:left}.return-title h1{font-size:16px;margin:0}.return-title small{color:#586672}.return-meta{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:7px;margin:12px 0}.return-meta>div{border:1px solid #d7dee4;border-radius:4px;padding:5px 8px;min-width:0}.return-meta span,.return-meta b{display:block;overflow-wrap:anywhere}.return-meta span{font-size:8px;color:#65727d}.return-meta b{font-size:10px}.return-table{width:100%;border-collapse:collapse;table-layout:fixed}.return-table th,.return-table td{border:1px solid #cbd3da;padding:6px 4px;text-align:center;vertical-align:top;overflow-wrap:anywhere}.return-table th{background:#edf1f4;font-size:9px}.return-table td:nth-child(2),.return-table td:nth-child(4){text-align:right}.return-table tfoot td{font-weight:700;background:#f5f7f8}.return-signatures{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:24px;margin-top:28px;break-inside:avoid}.return-signatures div{min-height:48px;border-top:1px solid #7d8992;padding-top:5px;text-align:center;font-size:9px}.return-table tr{break-inside:avoid;page-break-inside:avoid}@media print{.return-sheet{max-width:none}.return-head,.return-meta{break-inside:avoid}}
      </style></head><body><main class="return-sheet"><header class="return-head"><div class="return-brand"><img src="/logo.png" alt=""><div><b>بابل طیور</b><span>واحد فروش و پیگیری مرجوعی کالا</span></div></div><div class="return-title"><h1>برگهٔ مرجوعی کالا</h1><small>چاپ سوابق ثبت‌شدهٔ مرجوعی</small></div></header><section class="return-meta"><div><span>شماره سفارش</span><b>${esc(fa(order.orderNo||'—'))}</b></div><div><span>فروشگاه</span><b>${esc(storeAwareOrderName(order))}</b></div><div><span>مقصد ارسال</span><b>${esc(order.dispatchPlace||'—')}</b></div></section><table class="return-table"><thead><tr><th>ردیف</th><th>کالا</th><th>وزن مرجوعی (کیلوگرم)</th><th>علت مرجوعی</th><th>راننده</th><th>پلاک</th><th>زمان ثبت مرجوعی</th></tr></thead><tbody>${rows}</tbody><tfoot><tr><td colspan="2">جمع وزن مرجوعی</td><td>${qty(total)}</td><td colspan="4">کیلوگرم</td></tr></tfoot></table><footer class="return-signatures"><div>نام و امضای تحویل‌دهنده</div><div>نام و امضای دریافت‌کننده</div></footer></main><script src="/print-ready.js"><\\/script></body></html>`));
  }catch(e){toast(e.message);return false;}
}
function storeOrderDispatches(o){return [...(Array.isArray(o?.dispatches)?o.dispatches:[]),...(o?.dispatch?[o.dispatch]:[])].filter((d,i,a)=>a.findIndex(x=>x.id===d.id&&x.run===d.run)===i)}
function isStoreDeliveryComplete(o){if(o?.storeReceiptConfirmedAt)return true;const ds=storeOrderDispatches(o);return ds.length>0&&ds.every(d=>!!d.storeReceiptConfirmedAt)}
function isStoreDeliveryInProgress(o){if(o?.orderType!=='STORE'||['STORE_PENDING_SALES','CANCELLED'].includes(o.status))return false;const hasDelivery=storeOrderDispatches(o).length>0||!!o?.storeRunOps?.r1Shipment||!!o?.storeRunOps?.r2Shipment;return hasDelivery&&!isStoreDeliveryComplete(o)}

/* v22 — store portal: store -> sales approval -> scheduled warehouse */
async function renderStorePortal(){
  if(app.timer){clearInterval(app.timer);app.timer=null}
  const d=await api('/api/store/orders'); const allStoreOrders=d.orders||[];const storeDeliveryView=app.sub.store==='delivery';app.storeDeliveryTab=app.storeDeliveryTab||'inProgress';let orders=allStoreOrders;if(storeDeliveryView){const delivered=allStoreOrders.filter(isStoreDeliveryComplete);const active=allStoreOrders.filter(isStoreDeliveryInProgress);orders=app.storeDeliveryTab==='delivered'?delivered:active;}
  $('#content').innerHTML=`<div class="store-portal-v22"><section class="store-hero-v22"><div><span class="eyebrow">BABOLTOYOOR STORE PORTAL</span><h2>کارتابل فروشگاه</h2><p>ثبت سفارش توسط فروشگاه، بررسی توسط واحد فروش و ورود به انبار پس از تعیین زمان ارسال.</p></div><div class="store-hero-badge"><span>${esc(app.user.storeName||app.user.fullName||'فروشگاه')}</span><small>دسترسی اختصاصی فروشگاه</small></div></section><div class="store-layout-v22"><section class="store-create-v22 op-panel"><div class="op-panel-head"><div><span class="eyebrow">NEW STORE ORDER</span><h2>ثبت سفارش جدید</h2><p>فروشگاه فقط سفارش و اقلام را ثبت می‌کند؛ تاریخ و ساعت ارسال بعداً توسط واحد فروش تعیین می‌شود.</p></div></div><form id="storeOrderForm"><div class="store-customer-grid"><div class="field"><label>نام مشتری</label><div class="input-shell op-input"><span>${icon('user',17)}</span><input name="name" required placeholder="نام و نام خانوادگی مشتری"></div></div><div class="field"><label>شماره تماس</label><div class="input-shell op-input"><span>${icon('user',17)}</span><input name="phone" required inputmode="tel" placeholder="۰۹۱۲ ..."></div></div><div class="store-schedule-lock"><div class="lock-icon">${icon('lock',17)}</div><div><strong>زمان ارسال</strong><span>توسط واحد فروش تعیین می‌شود</span></div></div></div><div class="store-section-title"><div><h3>اقلام سفارش</h3><span>محصول، مقدار، واحد و توضیح هر ردیف</span></div></div><div id="store-lines" class="op-lines"></div><div class="op-add-row"><button type="button" class="btn btn-secondary btn-lg" data-action="store-add-line">${icon('plus',17)} افزودن ردیف</button><span>واحدهای مجاز: کیلوگرم، بسته، عدد، کارتن</span></div><div class="store-notes"><div class="field"><label>یادداشت سفارش</label><div class="input-shell op-input op-textarea"><textarea name="notes" rows="2" maxlength="1000" placeholder="توضیحات برای فروش یا انبار..."></textarea></div></div></div><div class="store-submit-v22"><div><strong>ارسال برای تایید فروش</strong><small>فروشگاه مستقیماً به انبار دسترسی ندارد.</small></div><button class="btn btn-primary btn-lg" type="submit">${icon('send',18)} ثبت سفارش</button></div></form></section><aside class="store-list-v22 op-panel"><div class="op-panel-head compact"><div><span class="eyebrow">STORE ORDERS</span><h2>سوابق سفارش‌های فروشگاه</h2><p>وضعیت بررسی فروش، زمان تعیین‌شده توسط فروش و ورود به انبار</p></div><span class="queue-total"><strong>${qty(orders.length)}</strong><span>سفارش</span></span></div>${storeDeliveryView?`<nav class="store-delivery-tabs" aria-label="وضعیت تحویل"><button type="button" class="${app.storeDeliveryTab==='inProgress'?'active':''}" data-action="store-delivery-tab" data-tab="inProgress">در حال تحویل <b>${qty(allStoreOrders.filter(isStoreDeliveryInProgress).length)}</b></button><button type="button" class="${app.storeDeliveryTab==='delivered'?'active':''}" data-action="store-delivery-tab" data-tab="delivered">تحویل شده <b>${qty(allStoreOrders.filter(isStoreDeliveryComplete).length)}</b></button></nav>`:''}<div id="storeOrderList" class="store-order-list-v22">${storeOrderRowsV22(orders)}</div></aside></div></div>`;
  if(storeDeliveryView){$('.store-create-v22')?.remove();$('.store-list-v22')?.classList.add('store-delivery-view');const title=$('.store-list-v22 h2');if(title)title.textContent='تحویل و وضعیت سفارش‌ها';}else{app.storeDraft=[defaultOrderLine()]; renderOrderLineArea('store','storeDraft');}
  $('#content').onclick=async e=>{const el=e.target.closest('[data-action]'); if(!el)return; const a=el.dataset.action; if(a==='store-delivery-tab'){app.storeDeliveryTab=el.dataset.tab==='delivered'?'delivered':'inProgress';await renderStorePortal();return;} if(a==='store-add-line'){app.storeDraft.push(defaultOrderLine());renderOrderLineArea('store','storeDraft');} else if(a==='op-remove-line'&&el.dataset.prefix==='store'){const i=Number(el.dataset.index);if(app.storeDraft.length>1){app.storeDraft.splice(i,1);renderOrderLineArea('store','storeDraft')}} else if(a==='op-pick-product'&&el.dataset.prefix==='store'){pickOperationProduct(Number(el.dataset.index),el.dataset.productId,el.dataset.label,el.dataset.quick,'store','storeDraft')} else if(a==='store-order-details'){return openStoreOrderDetails(el.dataset.id)} else if(a==='edit-store-order'){return openStoreOrderEdit(el.dataset.id)} else if(a==='cancel-store-order'){if(confirm('این سفارش لغو شود؟')){try{await api('/api/store/orders/'+el.dataset.id+'/cancel',{method:'POST',body:JSON.stringify({reason:'لغو توسط فروشگاه'})});toast('سفارش لغو شد.');await renderStorePortal()}catch(err){toast(err.message)}}}};
  $('#content').addEventListener('submit',async e=>{if(e.target.id!=='storeOrderEditForm')return;e.preventDefault();const f=Object.fromEntries(new FormData(e.target));if(!validateOrderDraftRows(app.storeEditDraft,'storeedit',e.target))return;const items=app.storeEditDraft.map(x=>({productId:x.productId,requestedQty:orderDraftQuantity(x.requestedQty),requestedUnit:x.requestedUnit,description:String(x.description||'').trim()}));if(!items.length)return toast('حداقل یک محصول معتبر وارد کنید.');try{await api('/api/store/orders/'+e.target.dataset.id,{method:'PUT',body:JSON.stringify({...f,items})});toast('سفارش ویرایش شد.');closeModal();await renderStorePortal()}catch(err){toast(err.message)}});
  $('#storeOrderForm')?.addEventListener('submit',async e=>{e.preventDefault();const f=Object.fromEntries(new FormData(e.target));if(!validateOrderDraftRows(app.storeDraft,'store',e.target))return;const items=app.storeDraft.map(x=>({productId:x.productId,requestedQty:orderDraftQuantity(x.requestedQty),requestedUnit:x.requestedUnit,description:String(x.description||'').trim()}));if(!items.length)return toast('حداقل یک محصول معتبر وارد کنید.');try{await api('/api/store/orders',{method:'POST',body:JSON.stringify({...f,items})});toast('سفارش برای تایید واحد فروش ارسال شد. زمان ارسال بعداً توسط فروش تعیین می‌شود.');await renderStorePortal()}catch(err){toast(err.message)}});
  app.timer=setInterval(async()=>{try{let x=(await api('/api/store/orders')).orders||[];if(app.sub.store==='delivery')x=app.storeDeliveryTab==='delivered'?x.filter(isStoreDeliveryComplete):x.filter(isStoreDeliveryInProgress);const el=$('#storeOrderList');if(el)el.innerHTML=storeOrderRowsV22(x)}catch{}},3500);
}
// Requested rows are shown independently from measured weights. The latter
// belong to the physical order item and cannot be split reliably by request.
function storeRequestRowsHtml(rows){
 if(!Array.isArray(rows)||!rows.length)return '';
 const counts=new Map();for(const r of rows){const name=String(r.productName||'').trim().normalize('NFC');if(name&&name!=='—'&&name!=='کالای حذف‌شده')counts.set(name,(counts.get(name)||0)+1);}
 const body=rows.map((r,i)=>{const name=String(r.productName||'').trim().normalize('NFC'),count=counts.get(name)||1;return `<tr><td data-label="ردیف">${fa(i+1)}</td><td data-label="محصول">${esc(r.productName||'—')}${count>1?` <small>(${qty(count)} ردیف هم‌نام)</small>`:''}</td><td data-label="مقدار درخواستی">${r.requestedQty==null?'نامشخص':qty(r.requestedQty)+' '+esc(r.requestedUnit||'')}</td><td data-label="منبع">${r.source==='ADDITION'?'درخواست افزوده‌شده':'سفارش اولیه'}</td></tr>`;}).join('');
 return `<section class="store-request-detail" data-store-request-rows><h3>ریز ردیف‌های ثبت‌شده</h3><p>ردیف‌های اولیه و افزوده‌شده جدا نمایش داده می‌شوند؛ وزن اندازه‌گیری‌شده به هر ردیف درخواست جداگانه نسبت داده نمی‌شود.</p><div class="bt-table-wrap"><table class="bt-table"><thead><tr><th>ردیف</th><th>محصول</th><th>مقدار درخواستی</th><th>منبع</th></tr></thead><tbody>${body}</tbody></table></div></section>`;
}
async function openStoreOrderDetails(id){
 const notices=captureEntityNotices('order',id);
 try{
  const {order:o}=await api('/api/store/orders/'+encodeURIComponent(id));
  const active=(o.items||[]).filter(i=>i.itemStatus!=='CANCELLED');
  const progress=new Map((o.storeRun?.items||[]).map(v=>[v.itemId,v]));
  const salesStatus=o.status==='CANCELLED'?'لغو شده':o.approvalStatus==='APPROVED'?'تأیید شده':'در انتظار تأیید فروش';
  // Mirror the server's store-addition guard; never make a pending request twice.
  const canAdd=o.orderType==='STORE'&&['SCHEDULED_REMOTE','WAREHOUSE_PENDING','WAREHOUSE_PREPARING'].includes(o.status)&&!o.warehouseCompletedAt&&!o.storeRunOps?.finalizedAt&&(o.storeOrderKind==='PARTIAL'?(!o.storeRunOps?.r1Shipment&&!o.storeWarehouseDocumentNos?.['1']&&!o.transportHandovers?.['1']):(!o.storeAdditionClosedAt&&!o.storeRunOps?.r2Shipment&&!o.storeWarehouseDocumentNos?.['2']&&!o.transportHandovers?.['2']&&!o.transportStoreTrips?.['2']));
  const addition=(o.storeAdditionRequests||[]).find(r=>['PENDING_SALES','PENDING_WAREHOUSE'].includes(r.status));
  openModal('جزئیات سفارش فروشگاه',`<div class="store-detail-modal">
    <div class="detail-modal-hero"><div><span class="eyebrow">STORE ORDER</span><h2>${esc(fa(o.orderNo||'—'))}</h2><p>${esc(storeAwareOrderName(o))} · ${o.storeOrderKind==='PARTIAL'?'سفارش جزئی':'سفارش روزانه'}${o.storeOrderKind==='PARTIAL'?(o.storePurpose==='STOCK'?' · تأمین تکمیلی':' · مشتری: '+esc(o.customer?.name||'—')):''}</p></div>${badge(o.status)}</div>
    <div class="detail-modal-grid"><div><span>تاریخ</span><b>${o.scheduledBusinessDay?esc(dateLabel(o.scheduledBusinessDay)):'تعیین نشده'}</b></div><div><span>زمان واقعی ورود به انبار</span><b>${o.scheduledAt?esc(formatDateTime24(o.scheduledAt)):'تعیین نشده'}</b></div><div><span>وضعیت تأیید فروش</span><b>${esc(salesStatus)}</b></div>${o.dispatchPlace?`<div><span>مقصد</span><b>${esc(o.dispatchPlace)}</b></div>`:''}</div>
    ${o.notes?`<div class="store-detail-note"><b>یادداشت سفارش</b><p>${esc(o.notes)}</p></div>`:''}
    ${o.status==='RETURNED_TO_STORE'&&o.storeReturn?.reason?`<div class="store-detail-note"><b>علت ارجاع به فروشگاه</b><p>${esc(o.storeReturn.reason)}</p></div>`:''}
    ${o.status==='RETURNED_TO_SALES'&&o.warehouseReturn?.reason?`<div class="store-detail-note"><b>علت ارجاع به فروش</b><p>${esc(o.warehouseReturn.reason)}</p></div>`:''}
    ${o.status==='CANCELLED'&&o.cancelReason?`<div class="store-detail-note"><b>علت لغو</b><p>${esc(o.cancelReason)}</p></div>`:''}
    ${(o.storeCancellationRequests||[]).map(r=>`<div class="store-detail-note"><b>درخواست لغو: ${r.status==='PENDING'?'در انتظار بررسی فروش':'بررسی‌شده'}</b><p>${esc(r.reason)}</p>${r.resolution?`<p>نتیجه بررسی: ${esc(r.resolution)}</p>`:''}</div>`).join('')}
    ${o.storeOrderKind!=='PARTIAL'&&o.storeRun?.enabled&&!['STORE_PENDING_SALES','CANCELLED'].includes(o.status)?`<div class="st-run-letterhead"><div class="st-run-chips"><span class="st-run-chip st-run-r1">سرویس اول: ${esc(o.storeRun.r1StageLabel||'هنوز به فروش ارسال نشده')}</span><span class="st-run-chip st-run-r2">سرویس دوم: ${esc(o.storeRun.r2StageLabel||'هنوز به فروش ارسال نشده')}</span></div></div>`:''}
    ${st38RunSummaryHtml(o)}
    <h3 class="store-detail-items-title">اقلام سفارش</h3><div class="detail-item-list">${active.map(it=>{const v=progress.get(it.id),show=v&&!['STORE_PENDING_SALES','CANCELLED'].includes(o.status);return `<div class="detail-item-row"><div><strong>${esc(it.product?.name||'—')}</strong><small>${esc(it.description||'بدون توضیح')}</small>${show?`<small>${o.storeOrderKind==='PARTIAL'?`وزن ثبت‌شده: ${qty(v.totalKg||0)} کیلوگرم${v.shortageClosed?' · کسری / عدم موجودی':''}`:`${esc(v.runStatus==='IN_SHIPPING'?'وزن‌کشی ثبت شده':(v.runStatusLabel||SR38_STATUS_LABEL[v.runStatus]||'در انتظار'))} · وزن ثبت‌شده: سرویس اول ${qty(v.r1Kg||0)} و سرویس دوم ${qty(v.r2Kg||0)} کیلوگرم · جمع ${qty(v.totalKg||0)} کیلوگرم${v.shortageKg?` · کسری ${qty(v.shortageKg)} کیلوگرم`:''}`}</small>`:''}</div><b>${qty(it.requestedQty)} ${esc(it.requestedUnit||'')}</b></div>`;}).join('')||'<div class="empty">قلم فعالی برای این سفارش وجود ندارد.</div>'}</div>
    ${storeRequestRowsHtml(o.storeRequestRows)}
    <div class="modal-actions"><button type="button" class="btn btn-secondary" data-action="close-modal">بستن</button>${o.status==='RETURNED_TO_STORE'?`<button type="button" class="btn btn-secondary" data-action="edit-store-order" data-id="${esc(o.id)}">ویرایش سفارش</button><button type="button" class="btn btn-primary" data-action="store-return-to-sales" data-id="${esc(o.id)}">ارسال اصلاحات به فروش</button>`:''}${canAdd?`<button type="button" class="btn btn-primary" data-action="store-request-addition" data-id="${esc(o.id)}" ${addition?'disabled':''}>${icon('plus',16)} افزودن محصول</button>${addition?`<span class="badge orange">${addition.status==='PENDING_SALES'?'درخواست افزودن محصول در انتظار فروش است':'درخواست افزودن محصول در انتظار انبار است'}</span>`:''}`:''}${o.status!=='CANCELLED'&&!(o.storeCancellationRequests||[]).some(r=>r.status==='PENDING')?`<button type="button" class="btn btn-secondary" data-store-cancel-request>${o.status==='STORE_PENDING_SALES'?'لغو سفارش':'درخواست لغو برای بررسی فروش'}</button>`:''}</div></div>`);
  const cancelButton=$('#modal [data-store-cancel-request]');
  if(cancelButton)cancelButton.onclick=async()=>{
   const reason=prompt('دلیل لغو یا درخواست لغو را وارد کنید:');if(!reason?.trim())return;
   const direct=o.status==='STORE_PENDING_SALES';
   if(!confirm(direct?'سفارش مستقیماً لغو شود؟':'درخواست برای بررسی فروش ثبت شود؟ این کار سفارش را خودکار لغو یا عملیات تحویل را متوقف نمی‌کند.'))return;
   cancelButton.disabled=true;try{await api('/api/store/orders/'+encodeURIComponent(id)+(direct?'/cancel':'/cancellation-request'),{method:'POST',body:JSON.stringify({reason:reason.trim()})});toast(direct?'سفارش لغو شد.':'درخواست به فروش ارجاع شد.');await renderStorePortal();await openStoreOrderDetails(id);}catch(e){cancelButton.disabled=false;toast(e.message);}
  };
  finishEntityNotices(notices);return true;
 }catch(e){toast(e.message);return false;}
}
async function openStoreOrderEdit(id){try{const o=(await api('/api/store/orders/'+id)).order;if(!['STORE_PENDING_SALES','RETURNED_TO_STORE'].includes(o.status))return toast('ویرایش فقط پیش از بررسی فروش یا پس از ارجاع به فروشگاه امکان‌پذیر است.');app.storeEditUpdatedAt=o.updatedAt;app.storeEditDraft=(o.items||[]).filter(i=>i.itemStatus!=='CANCELLED').map(i=>({id:i.id,productId:i.productId,productLabel:i.product?.name||'',quickCode:i.product?.quickCode||'',requestedQty:String(i.requestedQty),requestedUnit:i.requestedUnit||'کیلوگرم',description:i.description||''}));openModal('ویرایش سفارش فروشگاه',`<form id="storeOrderEditForm" data-id="${esc(id)}">${o.storeOrderKind!=='PARTIAL'?'':o.storePurpose==='STOCK'?'<p>تأمین تکمیلی فروشگاه</p>':`<div class="field"><label>نام مشتری</label><input name="name" required value="${esc(o.customer?.name||'')}"></div><div class="field"><label>شماره تماس (اختیاری)</label><input name="phone" inputmode="tel" value="${esc(o.customer?.phone||'')}"></div>`}<div id="store-edit-lines" class="op-lines"></div><button type="button" class="btn btn-secondary" id="storeEditAdd">افزودن ردیف</button><label>یادداشت سفارش<textarea name="notes">${esc(o.notes||'')}</textarea></label><div class="modal-actions"><button type="button" class="btn btn-secondary" data-action="close-modal">انصراف</button><button class="btn btn-primary">ذخیره تغییرات</button></div></form>`);const paint=()=>{const b=$('#store-edit-lines');if(b){b.innerHTML=renderDraftLinesTable(app.storeEditDraft.map((x,i)=>renderProductPickerLine(x,i,'storeedit')));bindOperationLines('storeedit','storeEditDraft')}};paint();$('#storeEditAdd').onclick=()=>{app.storeEditDraft.push(defaultOrderLine());paint()};$('#storeOrderEditForm').addEventListener('submit',async e=>{e.preventDefault();const f=Object.fromEntries(new FormData(e.currentTarget));if(!validateOrderDraftRows(app.storeEditDraft,'storeedit',e.target))return;const items=app.storeEditDraft.map(x=>({id:x.id||null,productId:x.productId,requestedQty:orderDraftQuantity(x.requestedQty),requestedUnit:x.requestedUnit,description:String(x.description||'').trim()}));const button=e.submitter;if(button)button.disabled=true;try{await api('/api/store/orders/'+encodeURIComponent(e.currentTarget.dataset.id),{method:'PUT',body:JSON.stringify({...f,items,expectedUpdatedAt:app.storeEditUpdatedAt})});closeModal();toast('سفارش ویرایش شد.');if(app.page==='store')await renderStorePortal()}catch(err){if(button)button.disabled=false;toast(err.message)}});$('#storeOrderEditForm').addEventListener('click',e=>{const pick=e.target.closest('[data-action=op-pick-product]');if(pick){pickOperationProduct(+pick.dataset.index,pick.dataset.productId,pick.dataset.label,pick.dataset.quick,'storeedit','storeEditDraft');return}const remove=e.target.closest('[data-action=op-remove-line]');if(remove){app.storeEditDraft.splice(+remove.dataset.index,1);if(!app.storeEditDraft.length)app.storeEditDraft.push(defaultOrderLine());paint()}});}catch(e){toast(e.message)}}
function storeOrderRowsV22(orders){return orders.map(o=>`<article class="store-order-row-v22"><div class="store-row-head"><div><span class="order-code">${esc(fa(o.orderNo||'—'))}</span><span class="date-chip">${o.scheduledBusinessDay?esc(dateLabel(o.scheduledBusinessDay)):'تعیین نشده'}</span></div>${badge(o.status)}</div><div class="store-row-customer"><b>${esc(storeAwareOrderName(o))}</b><span>${esc(storeAwareOrderPhone(o))}</span></div><div class="store-row-items">${(o.items||[]).filter(i=>i.itemStatus!=='CANCELLED').map(i=>`<div><span>${esc(i.product?.name||'')}</span><b>${qty(i.requestedQty)} ${esc(i.requestedUnit)}</b></div>`).join('')}</div><div class="store-row-foot"><span>زمان واقعی ورود به انبار: <b>${o.scheduledAt?esc(formatDateTime24(o.scheduledAt)):'تعیین نشده'}</b></span><span>ثبت: ${dt(o.createdAt)}</span><button class="btn btn-secondary btn-sm" data-action="store-order-details" data-id="${o.id}">${icon('eye',14)} جزئیات</button>${o.status==='STORE_PENDING_SALES'?`<button class="btn btn-secondary btn-sm" data-action="edit-store-order" data-id="${o.id}">${icon('edit',14)} ویرایش سفارش</button><button class="btn btn-ghost btn-sm" data-action="cancel-store-order" data-id="${o.id}">${icon('trash',14)} لغو</button>`:''}</div></article>`).join('')||'<div class="empty">هنوز سفارشی ثبت نشده است.</div>'}
/* warehouse workbench — no modal */

async function storeReturnToSales(id,button){if(!confirm('اصلاحات سفارش برای بررسی به فروش ارسال شود؟'))return;button.disabled=true;try{await api('/api/store/orders/'+encodeURIComponent(id)+'/return-to-sales',{method:'POST',body:'{}'});closeModal();toast('سفارش برای بررسی به فروش ارسال شد.');await renderStorePortal();await refreshIndicators();}catch(e){button.disabled=false;toast(e.message);}}

async function salesCancelStoreOrder(id,button){
 const reason=prompt('دلیل لغو سفارش فروشگاه را وارد کنید:');if(reason===null)return;
 if(!reason.trim())return toast('دلیل لغو را وارد کنید.');
 if(!confirm('سفارش لغو شود؟ این عملیات فقط در صورت نبود ارسال، تحویل یا سند مالی مجاز است.'))return;
 button.disabled=true;
 try{await api('/api/sales/store-orders/'+encodeURIComponent(id)+'/cancel',{method:'POST',body:JSON.stringify({reason:reason.trim()})});closeModal();toast('سفارش فروشگاه لغو شد.');await fetchSalesCache(true);await renderSales('stores');await refreshIndicators();}
 catch(e){button.disabled=false;toast(e.message);}
}
