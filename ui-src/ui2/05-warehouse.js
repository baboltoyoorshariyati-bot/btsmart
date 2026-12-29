/* ── bt-table: سیستم جدول مشترک کارتابل‌ها ─────────────────────────────────
   همهٔ فهرست‌های کارتابلی با همین الگو ساخته می‌شوند: هدر ثابت، ستون‌های
   مشخص، «مشخصات» هر آیتم در خط دوم همان سلول، و ستون عملیات در انتها.
   در عرض ≤۹۰۰px هر ردیف با CSS (نه با HTML) به کارت برچسب‌دار تبدیل می‌شود. */
function btDate(v){ const s=String(v||''); return /^\d{4}-\d{2}-\d{2}/.test(s)?dateLabel(s.slice(0,10)):'—'; }
function btTime(v){ const m=String(v||'').match(/[T ](\d{2}):(\d{2})/); return m?fa(m[1]+':'+m[2]):''; }
function wh38OrdersTable(orders,kind){
  const rows=orders.map(o=>{
    const name=storeAwareOrderName(o)||'—';
    const actions=[
      `<button type="button" class="btn btn-secondary btn-sm" data-action="wh38-order-details" data-id="${esc(o.id)}">${icon('eye',14)} جزئیات سفارش</button>`,
      app.features?.pickupStaging&&o.visit?.status==='PICKUP_PRESENT'&&!o.pickupCancellation?`<button type="button" class="btn btn-secondary btn-sm" data-action="pickup-cancel" data-id="${esc(o.id)}">ثبت انصراف بدون تحویل</button>`:'',
      o.pickupCancellation?.status==='PENDING_SALES'?'<span class="bt-cell-note">در انتظار تأیید انصراف فروش</span>':kind==='incoming'?'':`<button type="button" class="btn btn-primary btn-sm" data-action="wh38-start" data-id="${esc(o.id)}">شروع آماده‌سازی</button>`
    ].filter(Boolean).join('');
    return `<tr data-order="${esc(o.id)}">
      <td data-label="شماره سفارش"><span class="bt-cell-main order-code">${esc(fa(o.orderNo||'—'))}</span></td>
      <td data-label="نام مشتری"><span class="bt-cell-main" title="${esc(name)}">${esc(name)}</span></td>
      <td data-label="موعد کاری"><span class="bt-cell-main">${o.scheduledBusinessDay?esc(dateLabel(o.scheduledBusinessDay)):'تعیین نشده'}</span></td>
      <td data-label="تاریخ ثبت"><span class="bt-cell-main">${esc(formatDateTime24(o.createdAt))}</span></td>
      <td data-label="عملیات" class="bt-col-actions"><div class="bt-actions">${actions}</div></td>
    </tr>`;
  }).join('');
  return `<div class="bt-table-wrap"><table class="bt-table wh-orders-table">
    <caption class="bt-caption">${kind==='incoming'?'سفارش‌های ورودی انبار':'سفارش‌های در حال آماده‌سازی انبار'}</caption>
    <thead><tr><th scope="col">شماره سفارش</th><th scope="col">نام مشتری</th><th scope="col">موعد کاری</th><th scope="col">تاریخ ثبت</th><th scope="col" class="bt-col-actions">عملیات</th></tr></thead>
    <tbody>${rows}</tbody>
  </table></div>`;
}
function wh38Tabs(active){
  const inc=badgeCount('warehouseIncomingRegular'), prep=badgeCount('warehousePreparingRegular'), st=badgeCount('warehouseStores');
  return `<div class="wh38-tabs">
    <button type="button" class="wh38-tab ${active==='incoming'?'active':''}" data-wh38-tab="incoming"><span class="wh38-tab-idx">۰۱</span><span>${icon('truck',22)}</span><div><b>سفارش‌های ورودی</b><small>فقط مشتریان عادی — تأیید ورود به آماده‌سازی</small></div><em>${qty(inc)}</em></button>
    <button type="button" class="wh38-tab ${active==='preparing'?'active':''}" data-wh38-tab="preparing"><span class="wh38-tab-idx">۰۲</span><span>${icon('scale',22)}</span><div><b>آماده‌سازی و تحویل</b><small>فقط مشتریان عادی — ثبت وزن و ارسال به تسویه فروش</small></div><em>${qty(prep)}</em></button>
    <button type="button" class="wh38-tab ${active==='stores'?'active':''}" data-wh38-tab="stores" data-testid="wh-stores-tab"><span class="wh38-tab-idx">۰۳</span><span>${icon('store',22)}</span><div><b>فروشگاه‌ها</b><small>تأیید، آماده‌سازی و سرویس‌های ارسال فروشگاه‌ها</small></div><em>${qty(st)}</em></button>
    <button type="button" class="wh38-tab wh38-tab-history ${active==='history'?'active':''}" data-wh38-tab="history"><span class="wh38-tab-idx">۰۴</span><span>${icon('reports',22)}</span><div><b>سوابق و گزارش</b><small>سفارش‌های تحویل‌شده، خلاصهٔ کالاها و چاپ گزارش</small></div></button>
  </div>`;
}
/* v37.3.18 — compact incoming header: customer and three equal metadata cells. */
function wh38IncomingHeader(o){
  const name=storeAwareOrderName(o);
  const created=formatDateTime24(o.createdAt);
  const updated=formatDateTime24(o.updatedAt||o.createdAt);
  // محل ارسال را واحد فروش تعیین می‌کند؛ «محله» پروندهٔ مشتری معیار تحویل نیست.
  const place=String(o.dispatchPlace||'').trim();
  const contact=[storeAwareOrderPhone(o),place?`محل ارسال: ${place}`:''].filter(Boolean).join(' • ');
  const storeContact=place;
  return `<div class="wh38-incoming-heading"><div class="sd-chips"><span class="order-code">${esc(fa(o.orderNo||'—'))}</span>${sdTypeBadge(o)}</div>${badge(o.status)}</div>
    <div class="wh38-incoming-summary-scroll"><div class="wh38-incoming-summary">
      <div class="wh38-incoming-cell wh38-incoming-customer"><b>${o.orderType==='STORE'?'فروشگاه':'مشتری'}</b><h3 title="${esc(name)}">${esc(name)}</h3></div>
      <div class="wh38-incoming-cell"><b>اقلام</b><span>${qty(activeItemsOf(o).length)} قلم</span></div>
      <div class="wh38-incoming-cell"><b>ثبت</b><span title="${esc(created)}">${esc(created)}</span></div>
      <div class="wh38-incoming-cell"><b>آخرین اقدام</b><span title="${esc(updated)}">${esc(updated)}</span></div>
    </div></div>
    <p class="wh38-incoming-contact">${esc((o.orderType==='STORE'?storeContact:contact)||'محل ارسال ثبت نشده')}${showFutureDeliveryDate(o)?` <span class="wh38-delivery-date"> • تاریخ تحویل: <b>${esc(dateLabel(o.deliveryDate))}</b></span>`:''}</p>`;
}
/* v37.9.0 — Warehouse > Stores: horizontal sub-tabs (like Guard/Sales) + vertical forms.
   The order header is deliberately one line: order no. + store + items + time (+place).
   Full timestamps stay in the title tooltip; the 4-cell summary is not used for stores. */
function wh38StoreTabs(active,counts){
  // سربرگ سوم، فقط برای سفارش‌ها و اسناد فروشگاهی که در انبار ثبت شده‌اند.
  const tabs=[['incoming','ورودی'],['preparing','آماده‌سازی و سرویس‌ها'],['history','سوابق سفارش‌های ثبت‌شده'],['transfers','جابجایی']];
  return `<nav class="wh38-store-tabs" role="tablist" aria-label="بخش‌های فروشگاه در انبار">${tabs.map(([id,label])=>`<button type="button" role="tab" class="wh38-store-tab ${active===id?'active':''}" data-wh38-store-tab="${id}" aria-selected="${active===id}"><span>${label}</span><b ${id==='transfers'?'data-transfer-work-count="warehouse"':''}>${qty(id==='transfers'?(app.workload?.warehouseTransferIncoming||0):(counts[id]||0))}</b></button>`).join('')}</nav>`;
}
// Customer identity belongs to a customer partial order, never to stock replenishment.
function wh38PartialCustomerName(o){
 if(o?.storeOrderKind!=='PARTIAL'||o.storePurpose==='STOCK')return '';
 return String(o.customer?.name||o.customerName||'').trim();
}
function wh38StoreKindHtml(o,daily='سفارش روزانه'){
 if(o?.storeOrderKind!=='PARTIAL')return esc(daily);
 const name=wh38PartialCustomerName(o);
 return `سفارش جزئی${name?` <span class="wh38-partial-customer" data-partial-customer>نام مشتری: ${esc(name)}</span>`:o.storePurpose==='CUSTOMER'?' <span class="wh38-partial-customer" data-partial-customer>نام مشتری: ثبت نشده</span>':''}`;
}
function wh38StoreHeader(o){
  const details=arguments[1]===true;
  const name=storeAwareOrderName(o);
  const created=formatDateTime24(o.createdAt);
  const updated=formatDateTime24(o.updatedAt||o.createdAt);
  const place=String(o.dispatchPlace||'').trim();
  const tip=`ثبت: ${created} • آخرین اقدام: ${updated}${place?` • محل ارسال: ${place}`:''}`;
  const assignments=o.transportAssignments||{};
  const drivers=details?(o.storeOrderKind==='PARTIAL'?`<span class="wh38-store-driver">راننده: <b>${esc(assignments['1']?.driverName||'تعیین نشده')}</b></span>`:[1,2].map(run=>`<span class="wh38-store-driver">راننده سرویس ${run===1?'اول':'دوم'}: <b>${esc(assignments[String(run)]?.driverName||'تعیین نشده')}</b></span>`).join('')):'';
  const contact=o.storeOrderKind==='PARTIAL'?o.storePurpose==='STOCK'?'<span class="wh38-store-customer">تأمین تکمیلی فروشگاه</span>':`<span class="wh38-store-customer" data-partial-customer>نام مشتری: <b>${esc(wh38PartialCustomerName(o)||'ثبت نشده')}</b></span>`:'';
  return `<div class="wh38-store-head" title="${esc(tip)}"><span class="order-code">${esc(fa(o.orderNo||'—'))}</span><strong class="wh38-store-name" title="${esc(name)}">${esc(name)}</strong><span>${o.storeOrderKind==='PARTIAL'?'سفارش جزئی':'سفارش روزانه'}</span>${contact}<span class="wh38-store-meta">${qty(activeItemsOf(o).length)} قلم • ${esc(created)}${place?` • ${esc(place)}`:''}</span>${badge(o.status)}${drivers}</div>`;
}
function wh38StoreList(orders,kind){
  const incoming=kind==='incoming';
  const rows=orders.map(o=>{
    const store=String(o.storeName||'فروشگاه'),stock=o.storeOrderKind==='PARTIAL'&&o.storePurpose==='STOCK';
    const identityName=o.customer?.name||(o.storeOrderKind==='PARTIAL'?o.customerName:'');
    const identity=stock?'تأمین تکمیلی فروشگاه':(identityName?'مشتری: '+identityName:'—');
    const orderKind=wh38StoreKindHtml(o);
    const created=formatDateTime24(o.createdAt);
    const action=incoming
      ?`<button type="button" class="btn btn-secondary btn-sm" data-action="wh38-store-details" data-id="${esc(o.id)}">${icon('eye',14)} جزئیات</button>`
      :`<button type="button" class="btn btn-primary btn-sm" data-action="wh38-start" data-id="${esc(o.id)}">${icon('eye',14)} جزئیات آماده‌سازی</button>`;
    return `<tr data-store-order="${esc(o.id)}"><td data-label="فروشگاه / مشتری"><div class="wh38-store-table-identity"><strong title="${esc(store)}">${esc(store)}</strong><small>${esc(identity)}</small></div></td><td data-label="شماره سفارش"><span class="order-code">${esc(fa(o.orderNo||'—'))}</span></td><td data-label="نوع سفارش">${orderKind}</td><td data-label="تاریخ"><time title="تاریخ ثبت سفارش: ${esc(created)}">${o.scheduledBusinessDay?esc(dateLabel(o.scheduledBusinessDay)):'تعیین نشده'}</time></td><td data-label="وضعیت">${badge(o.status)}</td><td data-label="محل ارسال">${esc(String(o.dispatchPlace||'').trim()||'—')}</td><td data-label="اقلام">${qty(activeItemsOf(o).length)} قلم</td><td data-label="اقدامات"><div class="wh38-store-table-actions">${action}</div></td></tr>`;
  }).join('');
  return `<div class="wh38-store-list wh38-store-table-wrap"><table class="wh38-store-table wh38-store-${incoming?'incoming':'preparing'}"><thead><tr><th>فروشگاه / مشتری</th><th>شماره سفارش</th><th>نوع سفارش</th><th>تاریخ</th><th>وضعیت</th><th>محل ارسال</th><th>اقلام</th><th>اقدامات</th></tr></thead><tbody>${rows||'<tr><td colspan="8">سفارشی برای نمایش وجود ندارد.</td></tr>'}</tbody></table></div>`;
}
/* v37.22.0 — جزئیات کامل سفارش ورودی فروشگاه در انبار؛ تأیید در پایان فهرست اقلام و ورود به آماده‌سازی */
/* v37.35.0 — همان فرم، فشرده: سربرگ و مشخصات در دو خط، برچسب ستون‌ها فقط در سطر عنوان،
   ردیف‌های تک‌خطی کوتاه‌تر؛ شبکهٔ شش‌خانه و تکرار نام فروشگاه/مشتری حذف شد تا ارتفاع کم شود. */
async function wh38StoreDetails(id){
  const notices=captureEntityNotices('order',id);
  try{
    const d=await api('/api/orders/'+id); const o=d.order||{};
    if(o.orderType!=='STORE') return toast('این سفارش از نوع فروشگاهی نیست.');
    const items=activeItemsOf(o);
    const canAccept=o.status==='WAREHOUSE_PENDING';
    openModal('جزئیات سفارش فروشگاه',`<div class="whsin22-detail whd35-detail"><div class="whd35-head"><div class="whd35-title"><h2>${esc(o.storeName||'فروشگاه')}</h2>${o.storeOrderKind==='PARTIAL'?`<span class="wh38-partial-kind">${wh38StoreKindHtml(o)}</span>${o.storePurpose==='STOCK'?'<span>تأمین تکمیلی فروشگاه</span>':''}`:`<span>مشتری: ${esc(o.customer?.name||'—')}</span>`}</div>${badge(o.status)}</div><div class="whd35-meta"><span>شماره سفارش <b>${esc(fa(o.orderNo||'—'))}</b></span><span>ثبت <b>${esc(formatDateTime24(o.createdAt))}</b></span><span>ثبت‌کنندهٔ سفارش <b>${esc(o.createdByName||'ثبت‌کننده نامشخص')}</b></span>${o.scheduledAt?`<span>زمان ارسال <b>${esc(formatDateTime24(o.scheduledAt))}</b></span>`:''}${o.dispatchPlace?`<span>محل ارسال <b>${esc(o.dispatchPlace)}</b></span>`:''}</div>${o.notes?`<div class="detail-note whd35-note"><span>${icon('info',14)}</span><div><b>یادداشت سفارش</b><p>${esc(o.notes)}</p></div></div>`:''}<div class="whd23-list whd35-list"><div class="whd23-row whd35-headrow" aria-hidden="true"><span></span><span>محصول</span><span>مقدار</span><span>واحد</span><span>توضیحات</span></div>${items.map((it,k)=>`<div class="whd23-row"><span class="whd23-num">${fa(String(k+1))}</span><div class="whd23-box whd23-product"><b title="${esc(it.product?.name||'—')}">${esc(it.product?.name||'—')}</b></div><div class="whd23-box"><b>${qty(it.requestedQty)}</b></div><div class="whd23-box"><b>${esc(it.requestedUnit||'')}</b></div><div class="whd23-box whd23-desc${String(it.description||'').trim()?' has-order-description':''}"><b dir="auto" title="${esc(it.description||'بدون توضیح')}">${esc(it.description||'بدون توضیح')}</b></div></div>`).join('')||'<div class="empty">قلمی در این سفارش ثبت نشده است.</div>'}</div>${orderPendingAdditionsSection(o)}<div class="modal-actions"><button type="button" class="btn btn-secondary" data-action="close-modal">بستن</button>${canAccept?`<button type="button" class="btn btn-primary" data-action="wh38-accept-details" data-id="${o.id}">${icon('check',16)} تأیید دریافت و ورود به آماده‌سازی</button>`:''}</div></div>`);
    finishEntityNotices(notices);return true;
  }catch(e){toast(e.message);return false;}
}
async function wh38AcceptFromDetails(id,btn){
  const notices=captureEntityNotices('order',id);
  if(btn)btn.disabled=true;
  try{
    await api('/api/orders/'+id+'/warehouse/accept',{method:'POST'});
    finishEntityNotices(notices);
    closeModal();
    toast('سفارش تأیید شد و وارد مرحله آماده‌سازی شد.');
    await refreshIndicators();
    if(app.wh38.phase==='stores') wh38Paint('stores');
  }catch(e){ toast(e.message); if(btn)btn.disabled=false; }
}
function wh38List(orders,kind){
 if(!orders.length)return sdEmpty(kind==='incoming'?'truck':'scale',kind==='incoming'?'سفارش ورودی جدیدی نیست':'سفارشی در مرحله آماده‌سازی نیست','');
 // v1.1.11 — فهرست‌های ورودی/آماده‌سازی انبار به جدول واحد bt-table منتقل شدند؛
 // عملیات هر ردیف فقط «جزئیات سفارش» است و «شروع آماده‌سازی»/«ثبت انصراف»
 // از داخل همان صفحهٔ جزئیات انجام می‌شود تا جدول تک‌دکمه‌ای و یکدست بماند.
 return wh38OrdersTable(orders,kind);
}
async function wh38Paint(phase){
  if(phase==='history') return; // سوابق با فیلترهای کاربر؛ نوسازی خودکار ۷ ثانیه‌ای فیلترها را به‌هم نمی‌زند
  const host=$('#wh38Body'); if(!host||host.dataset.sheet==='1'||host.querySelector('[data-return-order] input:checked'))return;
  const paintSeq=app.wh38.paintSeq=(app.wh38.paintSeq||0)+1;
  try{
    if(phase==='delivered'){ await whDeliveredPaint(host); return; }
    if(phase==='document-edits'){ await whDocumentEditsPaint(host); return; }
    if(phase==='stores'){ // v37.9.0 — فروشگاه‌های انبار: سربرگ افقی، فرم/فهرست عمودی زیر آن
      const active=['incoming','preparing','history','transfers'].includes(app.wh38.storeTab)?app.wh38.storeTab:'incoming'; app.wh38.storeTab=active;
      if(active==='transfers'){
        let panel=host.querySelector('[data-transfer-panel]');
        if(!panel){host.innerHTML=`<div class="wh38-store-pane">${wh38StoreTabs(active,{})}<section class="wh38-store-panel"><div data-transfer-panel></div></section></div>`;panel=host.querySelector('[data-transfer-panel]');}
        if(panel._transferRefresh)await panel._transferRefresh();
        else if(!panel._transferLoading)await transferMount(panel,'warehouse');
        return;
      }
      if(active==='history'&&host.querySelector('[data-wh38-store-history]')) return; // v37.36.0 — فیلترهای سوابق با تازه‌سازی خودکار ۷ ثانیه‌ای به‌هم نمی‌ریزد
      const offsets=app.wh38.storeQueueOffsets||(app.wh38.storeQueueOffsets={incoming:0,preparing:0}),revisions=app.wh38.storeQueueRevisions||(app.wh38.storeQueueRevisions={});
      const offset=offsets[active]||0,kind=active==='preparing'?'preparing':'incoming';
      const [page,additionData,histAll]=await Promise.all([
        api('/api/warehouse/store-queue?kind='+kind+'&limit=10&offset='+offset+(offset&&revisions[kind]?'&revision='+encodeURIComponent(revisions[kind]):'')),
        active==='history'?Promise.resolve({orders:[]}):fetchPagedList('/api/warehouse/store-queue?kind=additions','orders'),
        api('/api/warehouse/history?from=2000-01-01&to='+businessToday()+'&orderType=STORE&countOnly=1')]);
      // A slow response for a previous tab or page must not replace the current one.
      if(!host.isConnected||host.dataset.sheet==='1'||app.wh38.phase!=='stores'||app.wh38.storeTab!==active||paintSeq!==app.wh38.paintSeq)return;
      if(active!=='history'&&offset>=page.total&&offset>0){offsets[kind]=Math.max(0,Math.ceil(page.total/10-1)*10);return wh38Paint('stores');}
      revisions[kind]=page.revision;
      const counts={...page.counts,history:(histAll&&histAll.summary&&histAll.summary.orders)||0};
      if(active==='history'){
        host.innerHTML=`<div class="wh38-store-pane">${wh38StoreTabs(active,counts)}<section class="wh38-store-panel" role="tabpanel" data-wh38-store-panel="history"><div data-wh38-store-history></div></section></div>`;
        renderWhStoreHistory();
        return;
      }
      const additions=(additionData.orders||[]).flatMap(o=>(o.storeAdditionRequests||[]).filter(r=>r.status==='PENDING_WAREHOUSE').map(r=>({o,r})));
      const additionPanel=additions.length?`<section class="store-addition-queue"><h3>درخواست‌های افزودن کالا در انتظار تأیید انبار</h3><div class="wh38-store-list wh38-store-table-wrap"><table class="wh38-store-table"><thead><tr><th>فروشگاه / مشتری</th><th>شماره سفارش</th><th>نوع سفارش</th><th>تاریخ</th><th>وضعیت</th><th>محل ارسال</th><th>اقلام</th><th>اقدامات</th></tr></thead><tbody>${additions.map(({o,r})=>{const identity=o.storeOrderKind!=='PARTIAL'?'سفارش کلی':o.storePurpose==='STOCK'?'تأمین تکمیلی فروشگاه':`مشتری: ${o.customer?.name||'—'}`;return `<tr data-store-addition-warehouse="${esc(o.id)}" data-request="${esc(r.id)}"><td data-label="فروشگاه / مشتری"><div class="wh38-store-table-identity"><strong>${esc(o.storeName||'فروشگاه')}</strong><small>${esc(identity)}</small></div></td><td data-label="شماره سفارش"><span class="order-code">${esc(fa(o.orderNo||'—'))}</span></td><td data-label="نوع سفارش">${wh38StoreKindHtml(o,'سفارش کلی')}</td><td data-label="تاریخ" title="زمان ثبت درخواست: ${esc(formatDateTime24(r.requestedAt))} · تاریخ ثبت سفارش: ${esc(formatDateTime24(o.createdAt))}">${o.scheduledBusinessDay?esc(dateLabel(o.scheduledBusinessDay)):'تعیین نشده'}</td><td data-label="وضعیت"><span class="badge orange">در انتظار تأیید انبار</span></td><td data-label="محل ارسال">${esc(String(o.dispatchPlace||'').trim()||'—')}</td><td data-label="اقلام">${qty((r.items||[]).length)} قلم افزوده</td><td data-label="اقدامات"><div class="wh38-store-table-actions"><button type="button" class="btn btn-secondary btn-sm" data-action="store-addition-open" data-role="warehouse" data-id="${esc(o.id)}" data-request="${esc(r.id)}">${icon('eye',14)} جزئیات درخواست</button></div></td></tr>`;}).join('')}</tbody></table></div></section>`:'';
      const rows=page.orders||[];
      const empty=active==='preparing'
        ?'<div class="sd-empty"><div>'+icon('scale',26)+'</div><strong>سفارش فروشگاهی در حال آماده‌سازی نیست</strong><span>پس از تأیید دریافت، سفارش فروشگاه برای سرویس‌بندی و ثبت وزن اینجا قرار می‌گیرد.</span></div>'
        :'<div class="sd-empty"><div>'+icon('store',26)+'</div><strong>سفارش فروشگاهی ورودی نیست</strong><span>وقتی فروش سفارش فروشگاه را به انبار ارسال کند، در همین سربرگ نمایش داده می‌شود.</span></div>';
      host.innerHTML=`<div class="wh38-store-pane">${wh38StoreTabs(active,counts)}<section class="wh38-store-panel" role="tabpanel" data-wh38-store-panel="${active}">${additionPanel}${rows.length?wh38StoreList(rows,active):empty}<nav class="wh-delivered-pages" aria-label="صفحات سفارش‌های فروشگاهی انبار"><button type="button" class="btn btn-secondary btn-sm" data-wh-store-queue-page="prev" ${offset===0?'disabled':''}>قبلی</button><span>${page.total?`${qty(offset+1)} تا ${qty(Math.min(offset+rows.length,page.total))} از ${qty(page.total)}`:'۰ سفارش'}</span><button type="button" class="btn btn-secondary btn-sm" data-wh-store-queue-page="next" ${offset+10>=page.total?'disabled':''}>بعدی</button></nav></section></div>`;
      return;
    }
    const status=phase==='incoming'?'WAREHOUSE_PENDING':'WAREHOUSE_PREPARING';
    const offsets=app.wh38.queueOffsets||(app.wh38.queueOffsets={incoming:0,preparing:0}),revisions=app.wh38.queueRevisions||(app.wh38.queueRevisions={}),offset=offsets[phase]||0;
    const base='/api/orders?scope=warehouse-regular&status='+encodeURIComponent(status);
    // Pending addition requests are an independent actionable queue and must
    // stay visible even when their order is not on the selected page.
    const [page,additionData]=await Promise.all([api(base+'&limit=10&offset='+offset+(offset&&revisions[phase]?'&revision='+encodeURIComponent(revisions[phase]):'')),fetchPagedList(base+'&pendingCustomerAdditions=1','orders')]);
    if(!host.isConnected||host.dataset.sheet==='1'||host.querySelector('[data-return-order] input:checked')||app.wh38.phase!==phase||paintSeq!==app.wh38.paintSeq)return;
    if(offset>=page.total&&offset>0){offsets[phase]=Math.max(0,Math.ceil(page.total/10-1)*10);return wh38Paint(phase);}
    revisions[phase]=page.revision;
    const orders=page.orders||[],additionOrders=additionData.orders||[];
    let waiting='';
    if(app.features?.pickupStaging&&phase==='incoming'){
      const active=(await fetchPagedList('/api/pickup/active','orders')).orders;
      const early=active.filter(o=>['SCHEDULED_REMOTE','RETURNED_TO_SALES'].includes(o.status)&&!o.cancellation);
      if(early.length)waiting=`<section class="sd-panel"><h3>مراجعهٔ سفارش‌های هنوز فعال‌نشده در انبار</h3><div class="bt-table-wrap"><table class="bt-table wh-early-pickup-table"><caption class="bt-caption">مراجعه‌های زودهنگام انبار</caption><thead><tr><th scope="col">شماره سفارش</th><th scope="col">صاحب سفارش</th><th scope="col">تحویل‌گیرنده</th><th scope="col">عملیات</th></tr></thead><tbody>${early.map(o=>`<tr><td data-label="شماره سفارش">${esc(fa(o.orderNo||'—'))}</td><td data-label="صاحب سفارش">${esc(o.customerName)}</td><td data-label="تحویل‌گیرنده">${esc(o.recipient?.name||'—')}</td><td data-label="عملیات" class="bt-col-actions"><button type="button" class="btn btn-secondary btn-sm" data-action="pickup-cancel" data-id="${esc(o.id)}">ثبت انصراف بدون تحویل</button></td></tr>`).join('')}</tbody></table></div></section>`;
    }
    let returns='';
    if(phase==='incoming'){
      const requests=(await fetchPagedList('/api/warehouse/settlement-cancellations','orders')).orders;
      if(requests.length)returns=`<section class="sd-panel"><h3>انصراف از تسویه — بررسی بازگشت کالا</h3><p>برای هر قلم وزن‌دار بازگشت کامل و نداشتن کالا نزد مراجعه‌کننده را کنترل کنید.</p>${requests.map(o=>`<article class="sd-panel" data-return-order="${esc(o.id)}"><h4>سفارش ${esc(fa(o.orderNo||'—'))} — ${esc(o.customerName||'—')}</h4><p>سند انبار: ${esc(fa(o.warehouseDocumentNo||'—'))} · دلیل: ${esc(o.reason)}</p>${o.items.filter(i=>i.itemStatus!=='CANCELLED'&&Number(i.deliveredKg)>0).map(i=>`<label><input type="checkbox" data-return-item="${esc(i.itemId)}"> بازگشت کامل ${esc(i.productName)} — ${qty(i.deliveredKg)} کیلوگرم</label><br>`).join('')}<label><input type="checkbox" data-return-no-goods> تأیید می‌کنم مراجعه‌کننده هیچ کالایی همراه ندارد.</label><br><button type="button" class="btn btn-primary" data-action="confirm-settlement-return" data-id="${esc(o.id)}">تأیید بازگشت و لغو سفارش</button></article>`).join('')}</section>`;
    }
    if(!host.isConnected||host.dataset.sheet==='1'||host.querySelector('[data-return-order] input:checked')||app.wh38.phase!==phase||paintSeq!==app.wh38.paintSeq)return;
    const pendingAdditions=additionOrders.flatMap(o=>(o.customerAdditionRequests||[]).filter(r=>r.status==='PENDING_WAREHOUSE').map(r=>({o,r})));
    const customerAdditions=pendingAdditions.length?`<section class="sd-panel"><h3>درخواست‌های افزودن کالا به سفارش مشتری</h3><div class="bt-table-wrap"><table class="bt-table"><thead><tr><th>مشتری</th><th>شماره سفارش</th><th>تاریخ</th><th>اقلام</th><th>عملیات</th></tr></thead><tbody>${pendingAdditions.map(({o,r})=>`<tr><td data-label="مشتری">${esc(storeAwareOrderName(o))}</td><td data-label="شماره سفارش">${esc(fa(o.orderNo||'—'))}</td><td data-label="تاریخ" title="تاریخ ثبت سفارش: ${esc(formatDateTime24(o.createdAt))} · زمان درخواست: ${esc(formatDateTime24(r.requestedAt))}">${o.scheduledBusinessDay?esc(dateLabel(o.scheduledBusinessDay)):'تعیین نشده'}</td><td data-label="اقلام">${qty(r.items.length)} قلم</td><td data-label="عملیات"><button type="button" class="btn btn-secondary" data-action="customer-addition-review" data-id="${esc(o.id)}" data-request="${esc(r.id)}">بررسی درخواست</button></td></tr>`).join('')}</tbody></table></div></section>`:'';
    host.innerHTML=returns+waiting+customerAdditions+wh38List(orders,phase)+`<nav class="wh-delivered-pages" aria-label="صفحات سفارش‌های انبار"><button type="button" class="btn btn-secondary btn-sm" data-wh-queue-page="prev" ${offset===0?'disabled':''}>قبلی</button><span>${page.total?`${qty(offset+1)} تا ${qty(Math.min(offset+orders.length,page.total))} از ${qty(page.total)}`:'۰ سفارش'}</span><button type="button" class="btn btn-secondary btn-sm" data-wh-queue-page="next" ${offset+10>=page.total?'disabled':''}>بعدی</button></nav>`;
  }
  catch(err){
    if(!host.isConnected||host.dataset.sheet==='1'||host.querySelector('[data-return-order] input:checked')||app.wh38.phase!==phase||paintSeq!==app.wh38.paintSeq)return;
    if(err.status===409&&phase==='stores'&&['incoming','preparing'].includes(app.wh38.storeTab)){const tab=app.wh38.storeTab;app.wh38.storeQueueOffsets[tab]=0;app.wh38.storeQueueRevisions[tab]='';toast('فهرست تغییر کرد؛ صفحهٔ اول دوباره دریافت می‌شود.');return wh38Paint('stores');}
    if(err.status===409&&['incoming','preparing'].includes(phase)){app.wh38.queueOffsets[phase]=0;app.wh38.queueRevisions[phase]='';toast('فهرست تغییر کرد؛ صفحهٔ اول دوباره دریافت می‌شود.');return wh38Paint(phase);}
    if(host.innerHTML)toast('دریافت صف انبار ناموفق بود؛ دوباره تلاش کنید.');else host.innerHTML='<div class="empty">خطا در دریافت صف انبار.</div>';
  }
}
async function openCustomerAdditionReview(id,requestId){
 try{
  const o=(await api('/api/orders/'+encodeURIComponent(id))).order;
  const r=(o.customerAdditionRequests||[]).find(x=>x.id===requestId&&x.status==='PENDING_WAREHOUSE');if(!r)return toast('درخواست دیگر در انتظار بررسی نیست.');
  const rows=(r.items||[]).map(x=>`<tr><td>${esc(x.productName)}</td><td>${qty(x.requestedQty)} ${esc(x.requestedUnit)}</td><td>${esc(x.description||'—')}</td></tr>`).join('');
  openModal('بررسی درخواست افزودن کالا',`<p>سفارش ${esc(fa(o.orderNo||'—'))} — ${esc(storeAwareOrderName(o))}</p><div class="bt-table-wrap"><table class="bt-table"><thead><tr><th>محصول</th><th>مقدار</th><th>توضیحات</th></tr></thead><tbody>${rows}</tbody></table></div><div class="modal-actions"><button type="button" class="btn btn-secondary" data-customer-review="REJECT">رد درخواست</button><button type="button" class="btn btn-primary" data-customer-review="APPROVE">تأیید و افزودن</button></div>`);
  $$('#modal [data-customer-review]').forEach(btn=>btn.addEventListener('click',async()=>{const decision=btn.dataset.customerReview;if(!confirm(decision==='APPROVE'?'اقلام درخواست به سفارش اضافه شود؟':'درخواست افزودن کالا رد شود؟'))return;$$('#modal [data-customer-review]').forEach(b=>b.disabled=true);try{await api('/api/warehouse/customer-orders/'+encodeURIComponent(id)+'/additions/review',{method:'POST',body:JSON.stringify({requestId,decision})});closeModal();toast(decision==='APPROVE'?'کالا به سفارش اضافه شد.':'درخواست رد شد.');await refreshIndicators();if(app.page==='warehouse')wh38Shell(app.wh38.phase);}catch(e){$$('#modal [data-customer-review]').forEach(b=>b.disabled=false);toast(e.message);}}));
 }catch(e){toast(e.message);}
}
// Completed regular warehouse orders: this is a read-only warehouse document,
// The printed acknowledgement requires the customer's handwritten signature;
// producing it alone does not record or verify a signature.
app.whDelivered=app.whDelivered||{q:'',from:'',to:'',all:false,seq:0};
async function whDeliveredPaint(host){
 if(!host.querySelector('[data-wh-delivered]')){
  const state=app.whDelivered,dateField=(label,name,value)=>`<div class="field"><label for="wh-delivered-${name}">${label}</label><input id="wh-delivered-${name}" class="jalali-date-input" data-target="${name}" value="${esc(isoToJalali(value||''))}" placeholder="۱۴۰۵/۰۷/۱۴" inputmode="numeric"><input type="hidden" name="${name}" value="${esc(value||'')}"></div>`;
  host.innerHTML=`<section class="wh-delivered" data-wh-delivered><div class="wh-delivered-heading"><div><h2>تحویل شده</h2><p>اسناد نهایی مشتریان عادی پس از ثبت وزن انبار؛ سفارش‌های فروشگاه در بخش فروشگاه‌ها هستند. اصلاح وزن/محصول فقط از درخواست فروش انجام می‌شود.</p></div></div><section class="wh-document-edit-queue" aria-label="درخواست‌های اصلاح سند انبار"><div class="wh-document-edit-queue-head"><div><b>درخواست‌های اصلاح رسیده از فروش</b><small>این اسناد تا پایان اصلاح از فهرست نهایی جدا می‌شوند.</small></div><span data-wh-edit-count>۰</span></div><div id="whDocumentEditQueue" aria-live="polite">در حال دریافت درخواست‌ها…</div></section><form class="wh-delivered-search"><label for="whDeliveredQ">جستجوی سند، سفارش، مشتری یا کالا</label><div><input id="whDeliveredQ" name="q" type="search" maxlength="80" value="${esc(state.q||'')}" placeholder="شماره سند یا سفارش، نام یا شماره تماس"><button class="btn btn-secondary" type="submit">جستجو</button></div><div class="gt-grid2">${dateField('از روز کاری','from',state.from)}${dateField('تا روز کاری','to',state.to)}</div><p>اسناد روز کاری جاری و تحویل‌های فیزیکیِ هنوز انجام‌نشده نمایش داده می‌شوند. برای دیدن سوابق، جستجو یا تاریخ را انتخاب کنید.</p><button type="button" class="btn btn-secondary btn-sm" data-wh-history-all>همه سوابق</button> <button type="button" class="btn btn-secondary btn-sm" data-wh-history-today>روز کاری جاری</button></form><div id="whDeliveredRows" aria-live="polite">در حال دریافت سفارش‌ها…</div><div id="whDeliveredPages" class="wh-delivered-pages"></div></section>`;
  bindJalaliDates(host);
  const pager=app.whDeliveredPager=storePagerCreate({root:host,host:host.querySelector('#whDeliveredRows'),pages:host.querySelector('#whDeliveredPages'),refreshLimit:50,current:()=>app.page==='warehouse'&&app.wh38.phase==='delivered',unit:'سند',renderRows:whDeliveredTable,
   empty:()=>'<div class="empty">سند انباری در این محدوده یافت نشد.</div>',
   url:(offset,revision,limit=10)=>{const p=new URLSearchParams({view:'daily',limit:String(limit),offset:String(offset)});for(const k of ['q','from','to'])if(state[k])p.set(k,state[k]);if(state.all)p.set('all','1');if(revision)p.set('revision',revision);return '/api/warehouse/delivered?'+p;}});
  const form=host.querySelector('.wh-delivered-search');form.onsubmit=e=>{e.preventDefault();const f=new FormData(form),from=String(f.get('from')||''),to=String(f.get('to')||'');if(from&&to&&from>to)return toast('بازه تاریخ معتبر نیست.');Object.assign(state,{q:String(f.get('q')||'').trim(),from,to,all:false});pager.reset();};
  form.querySelector('[data-wh-history-all]').onclick=()=>{Object.assign(state,{q:'',from:'',to:'',all:true});host.innerHTML='';void whDeliveredPaint(host);};
  form.querySelector('[data-wh-history-today]').onclick=()=>{Object.assign(state,{q:'',from:'',to:'',all:false});host.innerHTML='';void whDeliveredPaint(host);};
 }
 await whDeliveredLoad();
}

function whDeliveredRow(o){
 const handover=o.deliveryMode==='DELIVERY'?(o.handedOverToDriver?'تحویل به راننده ثبت شد':(o.driverName?'در انتظار تحویل به راننده':'در انتظار تعیین راننده')):'وزن نهایی ثبت شد';
 return `<tr class="wh-delivered-row" data-order="${esc(o.id)}"><td data-label="شماره سفارش">${esc(fa(o.orderNo||'—'))}</td><td data-label="شماره سند">${esc(fa(o.warehouseDocumentNo||'—'))}</td><td data-label="نام مشتری">${esc(o.customerName||'—')}</td><td data-label="تاریخ" title="تاریخ ثبت سفارش: ${esc(formatDateTime24(o.createdAt))}">${o.scheduledBusinessDay?esc(dateLabel(o.scheduledBusinessDay)):'تعیین نشده'}</td><td data-label="وضعیت"><span class="badge blue">${handover}</span></td><td data-label="عملیات" class="bt-col-actions"><button type="button" class="btn btn-secondary btn-sm" data-action="wh-delivered-details" data-id="${esc(o.id)}" ${o.deliveryMode==='DELIVERY'&&!o.driverName?'disabled title="پس از تعیین راننده قابل چاپ است"':''}>${icon('eye',14)} جزئیات و چاپ</button></td></tr>`;
}
function whDeliveredTable(rows){
 if(!rows.length)return '';
 return `<div class="bt-table-wrap"><table class="bt-table wh-delivered-table"><caption class="bt-caption">اسناد نهایی مشتریان</caption><thead><tr><th scope="col">شماره سفارش</th><th scope="col">شماره سند</th><th scope="col">نام مشتری</th><th scope="col">تاریخ</th><th scope="col">وضعیت</th><th scope="col">عملیات</th></tr></thead><tbody>${rows.map(whDeliveredRow).join('')}</tbody></table></div>`;
}

function whDocumentEditExpired(request){const explicit=Date.parse(request.expiresAt||'');if(Number.isFinite(explicit))return serverEpoch()>explicit;const base=Date.parse(request.baseAt||'');return !Number.isFinite(base)||serverEpoch()>base+7*24*60*60*1000;}
function whDocumentEditQueueRow(request){
 const managerOnly=whDocumentEditExpired(request)&&normalizeRole(app.user?.roleCode)!=='admin';
 const number=request.warehouseDocumentNo||request.invoiceNumber||'—',run=request.run?` · سرویس ${request.run===2?'دوم':'اول'}`:'';
 return `<tr data-order="${esc(request.orderId)}"><td data-label="مشتری">${esc(request.customerName||'—')}</td><td data-label="شماره سفارش">${esc(fa(request.orderNo||'—'))}</td><td data-label="سند و سرویس">سند ${esc(fa(number))}${run}</td><td data-label="تاریخ" title="تاریخ ثبت سفارش: ${esc(formatDateTime24(request.createdAt))}">${request.scheduledBusinessDay?esc(dateLabel(request.scheduledBusinessDay)):'تعیین نشده'}</td><td data-label="روز کاری درخواست و مهلت"><span title="زمان واقعی ارجاع: ${esc(formatDateTime24(request.requestedAt))}">ارجاع ${request.requestedBusinessDay?esc(dateLabel(request.requestedBusinessDay)):'نامشخص'}</span>${request.expiresAt?`<br><span title="زمان واقعی پایان مهلت: ${esc(formatDateTime24(request.expiresAt))}">مهلت ${request.expiresBusinessDay?esc(dateLabel(request.expiresBusinessDay)):'نامشخص'}</span>`:''}<details><summary>زمان‌های واقعی</summary><small>ارجاع ${esc(formatDateTime24(request.requestedAt))}${request.expiresAt?' · مهلت '+esc(formatDateTime24(request.expiresAt)):''}</small></details></td><td data-label="علت">${esc(request.reason||'اصلاح وزن یا محصول')}${managerOnly?'<br><em>مهلت گذشته؛ فقط مدیر مجاز به اصلاح است</em>':''}</td><td data-label="عملیات" class="bt-col-actions"><button type="button" class="btn btn-primary btn-sm" data-action="warehouse-document-edit" data-id="${esc(request.orderId)}" data-payment-id="${esc(request.paymentId)}" ${managerOnly?'disabled title="پس از ۷ روز فقط مدیر سیستم می‌تواند اصلاح کند"':''}>${icon('scale',14)} ${managerOnly?'فقط مدیر':'اصلاح سند'}</button></td></tr>`;
}
function whDocumentEditQueueTable(rows){
 if(!rows.length)return '';
 return `<div class="bt-table-wrap"><table class="bt-table wh-document-edit-table"><caption class="bt-caption">درخواست‌های اصلاح سند انبار</caption><thead><tr><th scope="col">مشتری</th><th scope="col">شماره سفارش</th><th scope="col">سند و سرویس</th><th scope="col">تاریخ</th><th scope="col">روز کاری درخواست و مهلت</th><th scope="col">علت</th><th scope="col">عملیات</th></tr></thead><tbody>${rows.map(whDocumentEditQueueRow).join('')}</tbody></table></div>`;
}

app.whDocumentEdits=app.whDocumentEdits||{seq:0};
async function whDocumentEditsPaint(host){
 if(!host)return;
 if(!host.querySelector('[data-wh-document-edits]'))host.innerHTML=`<section class="wh-delivered" data-wh-document-edits><div class="wh-delivered-heading"><div><h2>درخواست‌های اصلاح سند</h2><p>اسناد ارجاع‌شده پس از بررسی فروش در اینجا اصلاح و برای تأیید نهایی به فروش ارسال می‌شوند؛ سابقه تحویل حفظ می‌شود.</p></div><button type="button" class="btn btn-secondary btn-sm" data-wh-document-edits-refresh>به‌روزرسانی</button></div><section class="wh-document-edit-queue" aria-label="صف کنترل‌شدهٔ اصلاح اسناد"><div class="wh-document-edit-queue-head"><div><b>صف ارجاع فروش به انبار</b><small>مهلت ۷ روزه فقط برای ارجاع‌های قدیمی سند است؛ درخواست وزن فروشگاه جداگانه بررسی می‌شود.</small></div><span data-wh-edit-count>۰</span></div><div data-wh-line-cancel-rows></div><div data-wh-store-weight-rows></div><div data-wh-document-edit-rows aria-live="polite">در حال دریافت درخواست‌ها…</div></section></section>`;
 const seq=++app.whDocumentEdits.seq;
 try{
  const [{requests=[]},weights,lineCancels,settledCancels]=await Promise.all([api('/api/warehouse/document-edits'),api('/api/warehouse/store-weight-corrections'),api('/api/warehouse/line-cancellations'),api('/api/warehouse/settled-line-cancellations')]);
  if(seq!==app.whDocumentEdits.seq||app.page!=='warehouse'||app.wh38.phase!=='document-edits')return;
  const count=host.querySelector('[data-wh-edit-count]'),rows=host.querySelector('[data-wh-document-edit-rows]');
  if(count)count.textContent=qty(requests.length+(weights.requests||[]).length+(lineCancels.requests||[]).length+(settledCancels.requests||[]).length);
  const lineRows=host.querySelector('[data-wh-line-cancel-rows]');if(lineRows)lineRows.innerHTML=(lineCancels.requests||[]).map(r=>`<article class="sd-panel" data-line-cancel-warehouse><h3>درخواست لغو قلم — سفارش ${esc(fa(r.orderNo||'—'))}</h3><p>سند ${esc(fa(r.warehouseDocumentNo||'—'))} · ${esc(r.productName)} · ${qty(r.deliveredKg)} کیلوگرم</p><p>دلیل: ${esc(r.reason)}</p><p>${r.physicalHandover?'تحویل فیزیکی قبلاً ثبت شده است؛ بازگشت کامل همین کالا را کنترل کنید.':'تحویل فیزیکی ثبت نشده است؛ نبود تحویل را کنترل کنید.'}</p><button type="button" class="btn btn-primary btn-sm" data-action="line-cancel-warehouse-approve" data-id="${esc(r.orderId)}" data-request="${esc(r.requestId)}" data-physical="${r.physicalHandover?'1':'0'}">تأیید بررسی انبار</button> <button type="button" class="btn btn-secondary btn-sm" data-action="line-cancel-warehouse-reject" data-id="${esc(r.orderId)}" data-request="${esc(r.requestId)}">رد درخواست</button></article>`).join('');
  if(lineRows&&(settledCancels.requests||[]).length)lineRows.insertAdjacentHTML('beforeend',(settledCancels.requests||[]).map(r=>`<article class="sd-panel"><h3>لغو قلم تسویه‌شده — سفارش ${esc(fa(r.orderNo||'—'))}</h3><p>سند ${esc(fa(r.warehouseDocumentNo||'—'))} · ${esc(r.productName)} · ${qty(r.deliveredKg)} کیلوگرم</p><p>${r.reasonType==='MISTAKE'?'اشتباه ثبت':'مرجوعی واقعی'}: ${esc(r.reason)}</p><p>تحویل ثبت شده است؛ فقط پس از دریافت کامل و واقعی همین کالا تأیید کنید.</p><button type="button" class="btn btn-primary btn-sm" data-action="settled-line-warehouse-approve" data-id="${esc(r.orderId)}" data-request="${esc(r.requestId)}">تأیید بازگشت واقعی</button> <button type="button" class="btn btn-secondary btn-sm" data-action="settled-line-warehouse-reject" data-id="${esc(r.orderId)}" data-request="${esc(r.requestId)}">رد درخواست</button></article>`).join(''));
  const weightRows=host.querySelector('[data-wh-store-weight-rows]');if(weightRows)weightRows.innerHTML=storeWeightWarehousePanel(weights.requests||[]);
  if(rows)rows.innerHTML=whDocumentEditQueueTable(requests)||'<div class="empty">درخواست اصلاحی از فروش در صف نیست.</div>';
 }catch(error){
  if(seq!==app.whDocumentEdits.seq)return;
  const rows=host.querySelector('[data-wh-document-edit-rows]');if(rows)rows.innerHTML=`<div class="empty">خطا در دریافت صف اصلاح سند: ${esc(error.message)}</div>`;
 }
}
async function whDeliveredLoad(){
 const st=app.whDelivered,seq=++st.seq,pager=app.whDeliveredPager;
 // Refresh only pages already opened. The separate correction queue must stay
 // visible even if documents fail (and vice versa).
 void pager?.refresh();
 try{
  const {requests=[]}=await api('/api/warehouse/document-edits');
  if(seq!==st.seq||app.page!=='warehouse'||app.wh38.phase!=='delivered')return;
  const queue=$('#whDocumentEditQueue'),count=$('[data-wh-edit-count]'),rows=requests.filter(row=>row.orderType!=='STORE');
  if(count)count.textContent=qty(rows.length);if(queue)queue.innerHTML=whDocumentEditQueueTable(rows)||'<div class="empty">درخواست اصلاحی در صف نیست.</div>';
 }catch(e){if(seq!==st.seq||app.page!=='warehouse'||app.wh38.phase!=='delivered')return;const queue=$('#whDocumentEditQueue');if(queue)queue.innerHTML=`<div class="empty">خطا در دریافت درخواست‌ها: ${esc(e.message)}</div>`;}
}

// The interactive document keeps every recorded weighing separate; print omits them entirely.
function whDocumentTares(line){
 const types=[['basket18','سبد ۱٫۸ کیلوگرمی',true],['basket25','سبد ۲٫۵ کیلوگرمی',true],['box300','کارتن ۳۰۰ گرمی',true],['box400','کارتن ۴۰۰ گرمی',true],['box600','کارتن ۶۰۰ گرمی',true],['rackKg','راک',false],['cartKg','گاری',false]];
 const rows=Array.isArray(line.weighings)?line.weighings:[];
 const batches=rows.map((row,index)=>{
  const chips=types.map(([key,label,count])=>{const amount=Number(row[key]);return Number.isFinite(amount)&&amount>0?`<span class="whd-tare-chip"><span>${label}</span><b>${qty(amount)} ${count?'عدد':'کیلوگرم'}</b></span>`:'';}).join('');
  const weight=key=>row[key]==null||!Number.isFinite(Number(row[key]))?'نامشخص':qty(row[key]);
  return `<div class="whd-tare-batch"><b>نوبت ${fa(index+1)}</b><span>ناخالص ${weight('grossKg')} کیلوگرم · کسر ${weight('tareKg')} کیلوگرم · خالص ${weight('netKg')} کیلوگرم</span><div class="whd-tare-list">${chips||'<span class="whd-tare-empty">بدون ناخالصی</span>'}</div></div>`;
 }).join('');
 const incomplete=line.missingWeighings?'<span class="whd-tare-unknown">بخشی از جزئیات ثبت نشده</span>':(!Array.isArray(line.weighings)?'<span class="whd-tare-unknown">جزئیات ثبت نشده</span>':'');
 return batches||incomplete?batches+incomplete:'<span class="whd-tare-empty">—</span>';
}
function whDocumentProducts(lines,print=false,showNote=false,options={}){
 // Missing-stock items never belong on the handover document. Choices affect
 // the view/print only; saved lines and their notes remain unchanged.
 lines=(Array.isArray(lines)?lines:[]).filter(line=>line&&!line.outOfStock);
 const warehouse=options?.rowWarehouse!==false,order=options?.rowOrder!==false;
 const columns=3+(print?0:1)+Number(warehouse)+Number(order);
 let grams=0,unknown=!lines.length;
 const rows=lines.map((line,index)=>{
  const n=line.deliveredKg==null?NaN:Number(line.deliveredKg);
  if(Number.isFinite(n)&&n>=0)grams+=Math.round(n*1000);else unknown=true;
  return `<tr><td class="whd-number">${fa(index+1)}</td><td class="whd-product"><b>${esc(line.productName||'—')}</b>${line.cancelledAfterDocument?`<small>لغو شده پس از سند؛ وزن اولیه ${qty(line.originalDeliveredKg)} کیلوگرم</small>`:line.deferred&&n===0?'<small>موکول به سرویس دوم</small>':''}</td>${print?'':`<td class="whd-tare-cell"><div class="whd-tare-scroll">${whDocumentTares(line)}</div></td>`}${warehouse?`<td class="whd-note" dir="auto">${esc(line.warehouseNote||'—')}</td>`:''}${order?`<td class="whd-note" dir="auto">${esc(line.description||'—')}</td>`:''}<td class="whd-quantity whd-net">${Number.isFinite(n)&&n>=0?qty(n):'نامشخص'}</td></tr>`;
 }).join('')||`<tr><td colspan="${columns}">جزئیات اقلام در سابقه موجود نیست.</td></tr>`;
 return `<div class="whd-table-scroll"><table class="whd-products${print?' whd-print-products':''}"><colgroup><col class="whd-col-number"><col class="whd-col-product">${print?'':'<col class="whd-col-tares">'}${warehouse?'<col class="whd-col-note">':''}${order?'<col class="whd-col-note">':''}<col class="whd-col-weight"></colgroup><thead><tr><th>ردیف</th><th>محصول</th>${print?'':'<th>ناخالصی‌های کسرشده</th>'}${warehouse?'<th>توضیحات انبار</th>':''}${order?'<th>توضیحات سفارش</th>':''}<th>جمع خالص (کیلوگرم)</th></tr></thead><tbody>${rows}</tbody><tfoot><tr><td colspan="${columns-1}" class="whd-total-label">جمع کل خالص</td><td><div class="whd-total"><strong>${unknown?'نامشخص':qty(grams/1000)+' کیلوگرم'}</strong></div></td></tr></tfoot></table></div>`;
}
// Order notes are distinct from notes entered by the warehouse.
function whOrderNotes(notes){return String(notes||'').trim()?`<section class="whd-document-note whd-order-notes"><b>توضیحات سفارش:</b><div dir="auto">${esc(notes)}</div></section>`:'';}
function whCustomerGroupedLines(lines){
 const valid=(Array.isArray(lines)?lines:[]).filter(x=>x&&!x.outOfStock);if(valid.some(x=>x.cancelledAfterDocument))return valid;const grouped=groupStorePrintLines(valid);
 return grouped.map(g=>{const name=String(g.productName||'').trim().normalize('NFC');if(!name||['—','کالای حذف‌شده','کالا'].includes(name))return g;const sources=valid.filter(x=>String(x.productName||'').trim().normalize('NFC')===name);if(sources.length<2)return g;return {...g,weighings:sources.flatMap(x=>Array.isArray(x.weighings)?x.weighings:[]),missingWeighings:sources.some(x=>!Array.isArray(x.weighings)||x.missingWeighings)};});
}
// Print-only choices; they never modify order or handover snapshots.
function whGeneralPrintControls(options={}){
 return `<fieldset class="wh-print-options"><legend>انتخاب توضیحات سند چاپی</legend><div role="group" aria-label="توضیحات ردیف"><b>توضیحات ردیف:</b> <label><input type="checkbox" data-wh-print-row-order ${options.rowOrder!==false?'checked':''}> توضیحات سفارش</label> <label><input type="checkbox" data-wh-print-row-warehouse ${options.rowWarehouse!==false?'checked':''}> توضیحات انبار</label></div><div role="group" aria-label="توضیحات کلی"><b>توضیحات کلی:</b> <label><input type="checkbox" data-wh-print-order ${options.order!==false?'checked':''}> توضیحات سفارش</label> <label><input type="checkbox" data-wh-print-warehouse ${options.warehouse!==false?'checked':''}> توضیحات انبار</label></div></fieldset>`;
}
function whGeneralPrintRead(root){return {rowOrder:root?.querySelector('[data-wh-print-row-order]')?.checked!==false,rowWarehouse:root?.querySelector('[data-wh-print-row-warehouse]')?.checked!==false,order:root?.querySelector('[data-wh-print-order]')?.checked!==false,warehouse:root?.querySelector('[data-wh-print-warehouse]')?.checked!==false};}
function whChooseGeneralPrint(callback,showOrder){
 openModal('انتخاب توضیحات چاپ',whGeneralPrintControls()+`<div class="modal-actions"><button type="button" class="btn btn-secondary" data-action="close-modal">بستن</button>${showOrder?'<button type="button" class="btn btn-secondary" data-wh-show-order>نمایش سفارش</button>':''}<button type="button" class="btn btn-primary" data-wh-confirm-print>چاپ سند</button></div>`);
 const root=$('#modal');root.querySelector('[data-wh-show-order]')?.addEventListener('click',showOrder);root.querySelector('[data-wh-confirm-print]').addEventListener('click',()=>{const options=whGeneralPrintRead(root);closeModal();callback(options);});
}
function whDeliveredDocument(o,print=false,merge=false){
  const customerRaw=o.customerName||'—',customer=esc(customerRaw),phone=esc(fa(o.customerPhone||'—'));
  const driver=o.deliveryMode==='DELIVERY'?esc(o.driverName||'—'):'';
  const pickupRecipient=o.deliveryMode==='PICKUP'?(o.recipient?.name?o.recipient:(o.pickupRecipient?.name?o.pickupRecipient:null)):null;
  const deliveryReceiver=o.deliveryMode==='DELIVERY'&&o.driverName?{name:o.driverName,phone:o.driverPhone,vehicleType:o.vehicleType,plate:o.vehiclePlate}:null;
  const documentReceiver=pickupRecipient||deliveryReceiver||{name:customerRaw,phone:o.customerPhone,vehicleType:'',carType:'',plate:''};
  const customerPhoneRaw=String(o.customerPhone||'').trim();
  const receiverNameRaw=String(documentReceiver.name||customerRaw),receiverPhoneRaw=String(documentReceiver.phone||customerPhoneRaw||'').trim();
  const receiverName=esc(receiverNameRaw),receiverPhone=esc(fa(receiverPhoneRaw||'—'));
  const vehicleNameRaw=String(documentReceiver.carType||documentReceiver.vehicleType||'—'),vehicleName=esc(vehicleNameRaw);
  const receiverPlateRaw=String(documentReceiver.plate||'—'),receiverPlate=esc(fa(receiverPlateRaw));
  const deliveryAtRaw=formatDateTime24(o.handedOverAt||o.completedAt||o.warehouseCompletedAt||'')||'—',deliveryAt=esc(deliveryAtRaw);
  const receiverIsCustomer=receiverNameRaw.trim()===String(customerRaw).trim()&&(!receiverPhoneRaw||receiverPhoneRaw===customerPhoneRaw);
  const receiverSummary=receiverIsCustomer?'همان مشتری':receiverName,receiverContact=receiverIsCustomer?(customerPhoneRaw?'مشتری':'—'):receiverPhone,receiverContactRaw=receiverIsCustomer?(customerPhoneRaw?'مشتری':'—'):receiverPhoneRaw||'—';
  const documentNumberRaw=String(o.warehouseDocumentNo||'—'),orderNumberRaw=String(o.orderNo||'—');
  const documentNumber=esc(fa(documentNumberRaw)),orderNumber=esc(fa(orderNumberRaw));
  const remoteGroups=[
    {name:'customer',fields:[['مشتری',customer,customerRaw,''],['تماس',phone,customerPhoneRaw||'—','ltr']]},
    {name:'recipient',fields:[['گیرنده',receiverSummary,receiverIsCustomer?'همان مشتری':receiverNameRaw,''],['تماس',receiverContact,receiverContactRaw,receiverIsCustomer?'':'ltr']]},
    {name:'vehicle',fields:[['خودرو',vehicleName,vehicleNameRaw,''],['پلاک',receiverPlate,receiverPlateRaw,'ltr']]},
    {name:'order',fields:[['سند',documentNumber,documentNumberRaw,'ltr'],['سفارش',orderNumber,orderNumberRaw,'ltr']]},
    {name:'time',fields:[['تاریخ',o.scheduledBusinessDay?esc(dateLabel(o.scheduledBusinessDay)):'تعیین نشده',o.scheduledBusinessDay?dateLabel(o.scheduledBusinessDay):'تعیین نشده',''],['تحویل',deliveryAt,deliveryAtRaw,'']]},
  ];
  const remoteWeight=group=>group.fields.reduce((sum,[label,,value])=>sum+String(label).length+String(value||'—').length+3,0);
  const remoteHeaderChars=remoteGroups.reduce((sum,group)=>sum+remoteWeight(group),0);
  // سربرگ سند انبار: اندازهٔ متن با فضای کادر تراز می‌شود؛ کف و سقف بزرگ‌تر شد تا
  // برچسب‌ها در کادرهای کوتاه ریز و ناخوانا نمانند (قبلاً حداکثر ۸px بود).
  const remoteFontSize=Math.max(7.5,Math.min(9.5,9.5-Math.max(0,remoteHeaderChars-150)*0.014));
  const remoteStyle=`--whd-remote-font:${remoteFontSize.toFixed(1)}px;--whd-remote-columns:${remoteGroups.map(group=>`minmax(0,${remoteWeight(group)}fr)`).join(' ')};`;
  const compactPair=([label,value,,dir])=>`<span class="whd-remote-pair"><span class="whd-remote-label">${label}:</span><b${dir?' dir="ltr"':''} title="${value}">${value}</b></span>`;
  const remoteHeader=`<div class="whd-head whd-remote-head"><div class="whd-remote-meta" style="${remoteStyle}" aria-label="اطلاعات سفارش و تحویل">
    ${remoteGroups.map(group=>`<span class="whd-remote-group whd-remote-${group.name}">${group.fields.map(compactPair).join('')}</span>`).join('')}
  </div></div>`;
  const legacyHeader=`<div class="whd-head"><div class="whd-document-number"><span>شماره سند انبار</span><b dir="ltr">${esc(fa(o.warehouseDocumentNo||'—'))}</b></div><div class="whd-meta"><span><span class="whd-label">نام مشتری:</span><b>${customer}</b></span><span><span class="whd-label">شماره تماس:</span><b dir="ltr">${phone}</b></span><span><span class="whd-label">شماره سفارش:</span><b dir="ltr">${esc(fa(o.orderNo||'—'))}</b></span><span><span class="whd-label">تاریخ:</span><b>${o.scheduledBusinessDay?esc(dateLabel(o.scheduledBusinessDay)):'تعیین نشده'}</b></span></div></div>`;
  const header=o.orderType==='REMOTE'?remoteHeader:legacyHeader;
  return `<div class="whd-doc">${header}${whDocumentProducts(merge?whCustomerGroupedLines(o.items):o.items,print,false,o._printGeneralNotes)}${((!print&&!o._printGeneralNotes)||o._printGeneralNotes?.order)?whOrderNotes(o.notes):''}${((!print&&!o._printGeneralNotes)||o._printGeneralNotes?.warehouse)&&o.documentNote?`<section class="whd-document-note"><b>توضیحات کلی انبار:</b><div dir="auto">${esc(o.documentNote)}</div></section>`:''}${whSealDocument(o.sealNumbers)}<section class="whd-acknowledgement">${o.warehouseCorrectionPendingReview?'<p class="whd-declaration"><strong>اصلاح انبار ثبت شده و بازبینی فروش هنوز در انتظار است.</strong></p>':''}${o.correctedDocument?'<p class="whd-declaration"><strong>نسخه اصلاح‌شده؛ این نسخه جایگزین سند و امضای تحویل فیزیکی اولیه نیست.</strong></p>':o.salesPreviewBeforeHandover?`<p class="whd-declaration"><strong>پیش‌نمایش سند — تحویل فیزیکی به راننده هنوز ثبت نشده است.</strong></p>`:driver?`<p class="whd-declaration">اینجانب <strong style="text-decoration:underline;text-underline-offset:3px">${driver}</strong> اقلام فوق را صحیح و سالم از انبار برای حمل و تحویل به مشتری <strong style="text-decoration:underline;text-underline-offset:3px">${customer}</strong> دریافت نمودم.</p><div class="whd-signature"><span>نام و امضاء راننده پخش هنگام دریافت از انبار</span><b>${driver} – ${esc(fa(o.driverPhone||'—'))}</b></div>`:`<p class="whd-declaration">اینجانب <strong style="text-decoration:underline;text-underline-offset:3px">${receiverName}</strong> اقلام فوق را صحیح و سالم تحویل گرفته و اقلام تحویلی به صورت امانت تا زمان پرداخت مبلغی ریالی آن نزد اینجانب می‌باشد.</p><div class="whd-signature"><span>${pickupRecipient?'امضاء تحویل‌گیرنده':'نام و امضاء مشتری'}</span><b>${receiverName} – ${receiverPhone}</b></div>`}</section></div>`;
}
function whCanRegisterHandover(){return app.page==='warehouse' && ['warehouse','admin'].includes(normalizeRole(app.user?.roleCode));}
async function whDeliveredDetails(id){
  const notices=captureEntityNotices('order',id);
  try{
    const {order}=await api('/api/warehouse/delivered/'+encodeURIComponent(id));
    openModal('جزئیات سند انبار',`<label><input type="checkbox" data-wh-merge> ادغام محصولات هم‌نام در نمایش و چاپ سند</label>${whGeneralPrintControls()}<div data-wh-document-preview>${whDeliveredDocument({...order,_printGeneralNotes:{order:true,warehouse:true}},false)}</div><div class="modal-actions"><button type="button" class="btn btn-secondary" data-action="close-modal">بستن</button><button type="button" class="btn btn-secondary" data-wh-show-order>نمایش سفارش</button><button type="button" class="btn btn-primary" data-wh-delivered-print>${icon('receipt',16)} چاپ سند انبار</button>${order.handoverToken&&whCanRegisterHandover()?'<button type="button" class="btn btn-primary" data-wh-handover>ثبت تحویل و چاپ سند</button>':''}</div>`);
    const paint=()=>{const host=$('#modal [data-wh-document-preview]');host.innerHTML=whDeliveredDocument({...order,_printGeneralNotes:whGeneralPrintRead($('#modal'))},false,$('#modal [data-wh-merge]').checked);BTPrintDigits.convert(host);};
    $$('#modal [data-wh-merge],#modal [data-wh-print-order],#modal [data-wh-print-warehouse],#modal [data-wh-print-row-order],#modal [data-wh-print-row-warehouse]').forEach(el=>el.addEventListener('change',paint));
    $('#modal [data-wh-show-order]').addEventListener('click',()=>openWarehouseHistoryOrder(id,{fromDocument:true}));
    $('#modal [data-wh-delivered-print]').addEventListener('click',()=>whDeliveredPrint(id,$('#modal [data-wh-merge]').checked,whGeneralPrintRead($('#modal'))));
    $('#modal [data-wh-handover]')?.addEventListener('click',e=>whTransportHandover(e.currentTarget,id,0,order.handoverToken,$('#modal [data-wh-merge]').checked,whGeneralPrintRead($('#modal'))));
    BTPrintDigits.convert(document.querySelector('#modal .whd-doc'));
    finishEntityNotices(notices);return true;
  }catch(e){toast(e.message);return false;}
}
async function whTransportHandover(button,id,run,token,merge=false,printOptions={}){
  if(!confirm('آیا کالا را واقعاً به راننده تحویل داده‌اید؟ پس از ثبت، سند برای چاپ باز می‌شود؛ امضای دستی راننده را روی نسخه چاپی بگیرید. این ثبت، تحویل به مشتری یا تسویه نیست.'))return;
  button.disabled=true;
  let result;
  try{result=await api('/api/warehouse/transport-handovers/'+encodeURIComponent(id),{method:'POST',body:JSON.stringify({run,handoverToken:token,physicalHandoverConfirmed:true})});}
  catch(e){button.disabled=false;toast(e.message);return;}
  closeModal();
  toast('تحویل فیزیکی ثبت شد. سند را چاپ و امضای دستی راننده را دریافت کنید.');
  try{whPrintDocument(result.handover.document,run,merge,printOptions);}catch(e){toast('تحویل ثبت شد اما چاپ باز نشد؛ از جزئیات سند دوباره چاپ کنید.');}
  if(run)void loadWhStoreDocuments();else void whDeliveredLoad();
}
function whPrintDocument(doc,run,merge,printOptions={}){
  doc={...doc,_printGeneralNotes:{order:true,warehouse:true,...printOptions}};
  const body=run?whStoreDocument(doc,true,merge===undefined?true:merge):whDeliveredDocument(doc,true,!!merge);
  const started=BTPrintFrame.html(BTPrintDigits.documentHtml(`<!doctype html><html lang="fa" dir="rtl"><head><meta charset="utf-8"><link rel="stylesheet" href="/fonts.css"><link rel="stylesheet" href="/warehouse-document.css?v=37.50.7"><title>سند انبار ${esc(fa(doc.warehouseDocumentNo||'—'))}</title><style>body{margin:0;padding:0;font-family:"Vazirmatn",Tahoma,sans-serif}@page{size:A4;margin:12mm}</style></head><body>${body}<script src="/print-ready.js"><\/script></body></html>`));
  if(!started)throw new Error('چاپ قبلی هنوز در حال آماده‌سازی است؛ سند را از جزئیات دوباره چاپ کنید.');
}
async function whDeliveredPrint(id,merge=false,printOptions={}){
  try{const {order}=await api('/api/warehouse/delivered/'+encodeURIComponent(id));whPrintDocument(order,0,merge,printOptions);}catch(e){toast(e.message);}
}
/* سوابق فروشگاه‌ها: فهرست اسناد سفارش‌هایی که برای انبار ثبت شده‌اند؛ بدون گزارش پایین و فیلترهای بازه‌ای. */
function renderWhStoreHistory(){
  const host=document.querySelector('[data-wh38-store-history]'); if(!host) return;
  host.innerHTML='<div data-wh-store-documents></div>';
  renderWhStoreDocuments();
}
// Individual store-service handover documents remain available even while the
// order is still being prepared or after it leaves the preparation list.
app.whStoreDocs=app.whStoreDocs||{q:'',offset:0,seq:0};
function renderWhStoreDocuments(){
  const host=document.querySelector('[data-wh-store-documents]');if(!host)return;
  const st=app.whStoreDocs;
  host.innerHTML=`<section class="wh-delivered wh-store-documents"><div class="wh-delivered-heading"><div><h2>سوابق سفارش‌های ثبت‌شدهٔ فروشگاه‌ها</h2><p>فقط سرویس‌هایی که برای انبار ثبت شده‌اند نمایش داده می‌شوند؛ جزئیات هر سفارش شامل محصول و ناخالصی‌هاست.</p></div><button type="button" class="btn btn-secondary btn-sm" data-store-doc-action="refresh">به‌روزرسانی</button></div><section class="wh-document-edit-queue wh-document-edit-queue-store" aria-label="درخواست‌های اصلاح سند فروشگاه"><div class="wh-document-edit-queue-head"><div><b>درخواست‌های اصلاح سرویس فروشگاه</b><small>سند تا پایان اصلاح از فهرست چاپ جدا می‌شود.</small></div><span data-wh-store-edit-count>۰</span></div><div data-wh-store-edit-rows aria-live="polite">در حال دریافت درخواست‌ها…</div></section><form class="wh-delivered-search"><label for="whStoreDocsQ">جستجوی سند، سفارش، فروشگاه، راننده یا کالا</label><div><input id="whStoreDocsQ" type="search" maxlength="80" value="${esc(st.q)}"><button class="btn btn-secondary" type="submit">جستجو</button></div></form><div data-wh-store-doc-rows aria-live="polite">در حال دریافت اسناد…</div></section>`;
  host.querySelector('form').addEventListener('submit',e=>{e.preventDefault();st.q=host.querySelector('#whStoreDocsQ').value.trim();st.offset=0;loadWhStoreDocuments();});
  host.addEventListener('click',e=>{const btn=e.target.closest('[data-store-doc-action]');if(!btn)return;e.stopPropagation();if(btn.dataset.storeDocAction==='refresh'){loadWhStoreDocuments();}else if(btn.dataset.storeDocAction==='prev'){st.offset=Math.max(0,st.offset-50);loadWhStoreDocuments();}else if(btn.dataset.storeDocAction==='next'){st.offset+=50;loadWhStoreDocuments();}else if(btn.dataset.storeDocAction==='details'){whStoreDocumentDetails(btn.dataset.id,Number(btn.dataset.run));}else if(btn.dataset.storeDocAction==='order'){openWarehouseHistoryOrder(btn.dataset.id,{fromDocument:true});}});
  loadWhStoreDocuments();
}
function whStoreDocumentRow(x){
 const driver=x.driverName?'تحویل‌گیرنده: '+esc(x.driverName):(x.driverStatus==='PENDING'?'در انتظار تعیین راننده':'نام راننده در سوابق موجود نیست');
 const status=typeof x.handedOverToDriver==='boolean'?(x.handedOverToDriver?'تحویل به راننده ثبت شد':'در انتظار تحویل به راننده'):(x.driverName?'راننده تعیین شده':'در انتظار راننده');
 return `<tr class="wh-delivered-row" data-order="${esc(x.orderId)}"><td data-label="فروشگاه">${esc(x.storeName||'—')}</td><td data-label="شماره سفارش">${esc(fa(x.orderNo||'—'))}</td><td data-label="تاریخ" title="تاریخ ثبت سفارش: ${esc(formatDateTime24(x.createdAt))}">${x.scheduledBusinessDay?esc(dateLabel(x.scheduledBusinessDay)):'تعیین نشده'}</td><td data-label="وضعیت"><span class="badge blue">${status}</span></td><td data-label="اقلام">${qty(x.itemCount)} قلم</td><td data-label="شماره سند">${esc(fa(x.warehouseDocumentNo||'—'))}</td><td data-label="سرویس">${x.storeOrderKind==='PARTIAL'?wh38StoreKindHtml(x):`سرویس ${x.run===2?'دوم':'اول'}`}</td><td data-label="راننده">${driver}</td><td data-label="عملیات" class="bt-col-actions"><button type="button" class="btn btn-secondary btn-sm" data-store-doc-action="order" data-id="${esc(x.orderId)}">${icon('eye',14)} نمایش سفارش</button> <button type="button" class="btn btn-secondary btn-sm" data-store-doc-action="details" data-id="${esc(x.orderId)}" data-run="${x.run}" ${x.driverName?'':(x.driverStatus==='PENDING'?'disabled title="پس از تعیین راننده قابل چاپ است"':'disabled title="نام راننده در سوابق موجود نیست"')}>${icon('eye',14)} جزئیات</button></td></tr>`;
}
function whStoreDocumentTable(rows){
 if(!rows.length)return '';
 return `<div class="bt-table-wrap"><table class="bt-table wh-store-document-table"><caption class="bt-caption">اسناد سرویس فروشگاه</caption><thead><tr><th scope="col">فروشگاه</th><th scope="col">شماره سفارش</th><th scope="col">تاریخ</th><th scope="col">وضعیت</th><th scope="col">اقلام</th><th scope="col">شماره سند</th><th scope="col">سرویس</th><th scope="col">راننده</th><th scope="col">عملیات</th></tr></thead><tbody>${rows.map(whStoreDocumentRow).join('')}</tbody></table></div>`;
}

async function loadWhStoreDocuments(){
  const st=app.whStoreDocs,seq=++st.seq;
  try{
    const params=new URLSearchParams({q:st.q,offset:String(st.offset)}),[docsResult,queueResult]=await Promise.allSettled([api('/api/warehouse/store-documents?'+params),api('/api/warehouse/document-edits')]);
    if(seq!==st.seq)return;
    const queue=document.querySelector('[data-wh-store-edit-rows]'),count=document.querySelector('[data-wh-store-edit-count]');
    if(queueResult.status==='fulfilled'){
      const requests=(queueResult.value.requests||[]).filter(row=>row.orderType==='STORE');if(count)count.textContent=qty(requests.length);
      if(queue)queue.innerHTML=whDocumentEditQueueTable(requests)||'<div class="empty">درخواست اصلاح سرویس فروشگاه در صف نیست.</div>';
    }else if(queue)queue.innerHTML=`<div class="empty">خطا در دریافت درخواست‌های اصلاح: ${esc(queueResult.reason?.message||'خطای نامشخص')}</div>`;
    if(docsResult.status==='rejected')throw docsResult.reason;
    const d=docsResult.value;
    if(d.offset>=d.total&&d.offset>0){st.offset=Math.max(0,Math.ceil(d.total/d.limit-1)*d.limit);return loadWhStoreDocuments();}
    const host=document.querySelector('[data-wh-store-doc-rows]');if(!host)return;
    host.innerHTML=`${whStoreDocumentTable(d.documents)||'<div class="empty">سند سرویس فروشگاهی یافت نشد.</div>'}<div class="wh-delivered-pages"><button type="button" class="btn btn-secondary btn-sm" data-store-doc-action="prev" ${d.offset===0?'disabled':''}>قبلی</button><span>${qty(d.total)} سند${d.total?` • ${qty(d.offset+1)} تا ${qty(Math.min(d.offset+d.limit,d.total))}`:''}</span><button type="button" class="btn btn-secondary btn-sm" data-store-doc-action="next" ${d.offset+d.limit>=d.total?'disabled':''}>بعدی</button></div>`;
  }catch(e){const host=document.querySelector('[data-wh-store-doc-rows]');if(host&&seq===st.seq)host.innerHTML=`<div class="empty">خطا در دریافت اسناد: ${esc(e.message)}</div>`;}
}
function whStoreDocument(o,print=false,merge=print){
  const fullShopName=String(o.storeName||'—').trim()||'—';
  const shop=esc(fullShopName),shopHeader=esc(fullShopName),driver=esc(o.driverName||'—'),run=o.run===2?'دوم':'اول';
  const salesNotes=o._salesPrintNotes,baseLines=salesNotes?(o.lines||[]).map(line=>{const row=(salesNotes.snapshot?.rows||[]).find(r=>r.itemId===line.itemId);return {...line,warehouseNote:row?.warehouseText||'',description:row?.orderText||''};}):o.lines;
  const withRequestNotes=groupStorePrintLines.withRequestNotes(baseLines,o.requestRows);
  // Sales-only print preference; never alter the warehouse document or snapshots.
  const lines=salesNotes?.settings?.rows===false?withRequestNotes.map(line=>({...line,description:'',warehouseNote:''})):withRequestNotes;
  return `<div class="whd-doc whd-store-doc${print?' whd-store-print':''}">${o.previewStatus?`<section class="whd-preview-warning" style="border:2px solid #a00;padding:10px;margin-bottom:12px;font-weight:bold;text-align:center">${o.previewStatus==='CORRECTION_PENDING'?'آخرین اطلاعات ثبت‌شده — در انتظار اصلاح؛ سند نهایی نیست':'پیش‌نویس سرویس — سند نهایی یا تأیید تحویل نیست'}</section>`:''}<div class="whd-head"><div class="whd-meta whd-store-meta"><span class="whd-store-identity">${print?'':'<span class="whd-label">نام فروشگاه:</span>'}<b>${shopHeader}</b></span><span><span class="whd-label">تحویل‌گیرنده:</span><b>${driver}</b></span><span><span class="whd-label">تاریخ:</span><b>${o.scheduledBusinessDay?esc(dateLabel(o.scheduledBusinessDay)):'تعیین نشده'}</b></span><span><span class="whd-label">شماره سفارش:</span><b dir="ltr">${esc(fa(o.orderNo))}</b></span><span class="whd-document-number"><span>شماره سند انبار</span><b dir="ltr">${esc(fa(o.warehouseDocumentNo||'—'))}</b></span><span><span class="whd-label">نوع سفارش:</span><b>${o.storeOrderKind==='PARTIAL'?`جزئی${o.customerName?' — نام مشتری: '+esc(o.customerName):''}`:`روزانه — سرویس: ${run}`}</b></span></div></div>${whDocumentProducts(merge?whCustomerGroupedLines(lines):lines,print,true,o._printGeneralNotes)}${salesNotes?'':((!print&&!o._printGeneralNotes)||o._printGeneralNotes?.order?whOrderNotes(o.notes):'')}${salesNotes?salesPrintNotesHtml(salesNotes):(((!print&&!o._printGeneralNotes)||o._printGeneralNotes?.warehouse)&&o.documentNote?`<section class="whd-document-note"><b>توضیحات کلی انبار:</b><div dir="auto">${esc(o.documentNote)}</div></section>`:'')}${whSealDocument(o.sealNumbers)}${!print&&o.storeOrderKind==='PARTIAL'?storeRequestRowsHtml(o.requestRows||(o.lines||[]).map(l=>({...l,source:'ORIGINAL'}))):''}${o.previewStatus?'':o.correctedDocument?'<section class="whd-acknowledgement"><p class="whd-declaration"><b>سند اصلاح‌شده وزنی یا محصول</b> — این نسخه پس از تحویل اصلاح شده و جایگزین امضای تحویل فیزیکی اولیه نیست.</p></section>':`<section class="whd-acknowledgement"><p class="whd-declaration">اینجانب <strong style="text-decoration:underline;text-underline-offset:3px">${driver}</strong> اقلام فوق را صحیح و سالم از انبار جهت حمل و تحویل به ${shop} دریافت نمودم.</p><div class="whd-signature"><span>امضاء تحویل‌گیرنده</span><b>${driver}</b></div></section>`}</div>`;
}
async function whStoreDocumentDetails(id,run,initialMerge=false){
  try{
    const {document:doc}=await api('/api/warehouse/store-documents/'+encodeURIComponent(id)+'/'+run);
    openModal(doc.storeOrderKind==='PARTIAL'?'سند انبار سفارش جزئی':'سند انبار سرویس '+(run===2?'دوم':'اول'),`<label><input type="checkbox" data-wh-store-merge ${initialMerge?'checked':''}> ادغام محصولات هم‌نام در نمایش و چاپ سند</label>${whGeneralPrintControls()}<div data-wh-store-preview>${whStoreDocument({...doc,_printGeneralNotes:{order:true,warehouse:true}},false,initialMerge)}</div><div class="modal-actions bt-standard-actions"><button type="button" class="btn btn-secondary" data-action="close-modal">بستن</button><button type="button" class="btn btn-secondary" data-wh-show-order>نمایش سفارش</button><button type="button" class="btn btn-primary" data-wh-store-print>${icon('receipt',16)} چاپ سند انبار</button>${doc.handoverToken&&whCanRegisterHandover()?'<button type="button" class="btn btn-primary" data-wh-handover>ثبت تحویل و چاپ سند</button>':''}</div>`);
    const paint=()=>{const host=$('#modal [data-wh-store-preview]');host.innerHTML=whStoreDocument({...doc,_printGeneralNotes:whGeneralPrintRead($('#modal'))},false,$('#modal [data-wh-store-merge]').checked);BTPrintDigits.convert(host);};
    $$('#modal [data-wh-store-merge],#modal [data-wh-print-order],#modal [data-wh-print-warehouse],#modal [data-wh-print-row-order],#modal [data-wh-print-row-warehouse]').forEach(el=>el.addEventListener('change',paint));
    $('#modal [data-wh-show-order]').addEventListener('click',()=>openWarehouseHistoryOrder(id,{fromDocument:true}));
    $('#modal [data-wh-store-print]').addEventListener('click',()=>whStoreDocumentPrint(id,run,$('#modal [data-wh-store-merge]').checked,whGeneralPrintRead($('#modal'))));
    $('#modal [data-wh-handover]')?.addEventListener('click',e=>whTransportHandover(e.currentTarget,id,run,doc.handoverToken,$('#modal [data-wh-store-merge]').checked,whGeneralPrintRead($('#modal'))));
  }catch(e){toast(e.message);}
}
async function whStoreDocumentPrint(id,run,merge,printOptions={}){
  try{const {document:doc}=await api('/api/warehouse/store-documents/'+encodeURIComponent(id)+'/'+run);whPrintDocument(doc,run,merge,printOptions);}catch(e){toast(e.message);}
}
function wh38Shell(phase){
  const c=$('#content'); if(!c)return;
  app.wh38.phase=phase;
  // The delivery rail entry groups preparation and completed deliveries without removing either workflow.
  const deliveryTabs=['preparing','delivered'].includes(phase)?`<nav class="cartable-section-tabs" aria-label="بخش‌های تحویل">${[['preparing','تحویل و آماده‌سازی'],['delivered','تحویل‌شده']].map(([key,label])=>`<button type="button" data-wh38-tab="${key}" class="${phase===key?'active':''}" aria-current="${phase===key?'page':'false'}">${label}</button>`).join('')}</nav>`:'';
  c.innerHTML=`<section class="wh38-shell">${deliveryTabs}<div id="wh38Body"></div></section>`;
  c.onchange=e=>{const check=e.target.closest('[data-seal-check]');if(!check)return;const box=check.closest('[data-seal-control]');box.querySelector('[data-seal-body]').hidden=!check.checked;const body=$('#wh38Body');if(body)body.dataset.dirty='1';};
  c.oninput=e=>{if(e.target.matches('[data-seal-number]')){const body=$('#wh38Body');if(body)body.dataset.dirty='1';}};
  c.onclick=async e=>{
    const storeQueuePage=e.target.closest('[data-wh-store-queue-page]');
    if(storeQueuePage){const tab=app.wh38.storeTab,offsets=app.wh38.storeQueueOffsets||(app.wh38.storeQueueOffsets={});offsets[tab]=Math.max(0,(offsets[tab]||0)+(storeQueuePage.dataset.whStoreQueuePage==='next'?10:-10));return wh38Paint('stores');}
    const queuePage=e.target.closest('[data-wh-queue-page]');
    if(queuePage){const phase=app.wh38.phase,offsets=app.wh38.queueOffsets||(app.wh38.queueOffsets={});offsets[phase]=Math.max(0,(offsets[phase]||0)+(queuePage.dataset.whQueuePage==='next'?10:-10));return wh38Paint(phase);}
    const st=e.target.closest('[data-wh38-store-tab]');
    if(st){ app.wh38.storeTab=['incoming','preparing','history','transfers'].includes(st.dataset.wh38StoreTab)?st.dataset.wh38StoreTab:'incoming'; wh38Paint('stores'); return; }
    const t=e.target.closest('[data-wh38-tab]');
    if(t){ app.wh38.phase=t.dataset.wh38Tab; app.sub.warehouse=app.wh38.phase; renderNav(); wh38Shell(app.wh38.phase); return; }
    if(e.target.closest('[data-wh-document-edits-refresh]')){void whDocumentEditsPaint($('#wh38Body'));return;}
    const el=e.target.closest('[data-action]'); if(!el)return;
    const a=el.dataset.action, id=el.dataset.id;
    try{
      if(a==='settled-line-warehouse-approve'||a==='settled-line-warehouse-reject'){
       const approve=a.endsWith('approve');let body;if(approve){if(!confirm('آیا بازگشت کامل و واقعی همین کالا به انبار را تأیید می‌کنید؟'))return;body={decision:'APPROVE',confirmedReturned:true};}else{const reason=prompt('دلیل رد درخواست:');if(!reason?.trim())return;body={decision:'REJECT',reason:reason.trim()};}
       el.disabled=true;try{await api('/api/warehouse/settled-line-cancellations/'+encodeURIComponent(id)+'/'+encodeURIComponent(el.dataset.request),{method:'POST',body:JSON.stringify(body)});toast(approve?'بازگشت ثبت شد؛ تأیید فروش لازم است.':'درخواست رد شد.');await whDocumentEditsPaint($('#wh38Body'));await refreshIndicators();}catch(err){el.disabled=false;toast(err.message);}return;
      }
      if(a==='line-cancel-warehouse-approve'||a==='line-cancel-warehouse-reject'){
       const physical=el.dataset.physical==='1',approve=a.endsWith('approve');let body;
       if(approve){if(!confirm(physical?'بازگشت کامل کالای همین قلم به انبار را تأیید می‌کنید؟':'تأیید می‌کنید این قلم تحویل فیزیکی نشده است؟'))return;body={decision:'APPROVE',confirmedReturned:physical,confirmedNotHandedOver:!physical};}
       else{const reason=prompt('دلیل رد درخواست:');if(!reason?.trim())return;body={decision:'REJECT',reason:reason.trim()};}
       el.disabled=true;try{await api('/api/warehouse/line-cancellations/'+encodeURIComponent(id)+'/'+encodeURIComponent(el.dataset.request),{method:'POST',body:JSON.stringify(body)});toast(approve?'بررسی ثبت شد؛ تأیید نهایی فروش لازم است.':'درخواست رد شد.');await whDocumentEditsPaint($('#wh38Body'));await refreshIndicators();}catch(error){el.disabled=false;toast(error.message);}return;
      }
      if(a==='wh-seal-add'){const box=el.closest('[data-seal-control]'),list=box.querySelector('[data-seal-list]');if(list.children.length>=20)return toast('حداکثر ۲۰ پلمپ قابل ثبت است.');list.insertAdjacentHTML('beforeend',whSealInput());list.lastElementChild.querySelector('input').focus();$('#wh38Body').dataset.dirty='1';return;}
      if(a==='wh-seal-remove'){const list=el.closest('[data-seal-list]');if(list.children.length===1){list.querySelector('input').value='';}else el.closest('.wh-seal-row').remove();$('#wh38Body').dataset.dirty='1';return;}
      if(a==='sr38-notes-save'){return sr38SaveNotes(el.dataset.id,Number(el.dataset.run));}
      if(['sr38-seal-save','sr38-weight','sr38-move','sr38-complete','sr38-oos','sr38-reopen','sr38-return-first','sr38-restore-shortage','sr38-send-run'].includes(a)&&sr38NotesDirty()){toast('ابتدا توضیحات تغییرکرده را ذخیره کنید.');return;}
      if(a==='sr38-seal-save'){const run=Number(el.dataset.run),seals=whSealRead(run);if(!whSealValid(seals))return;el.disabled=true;const result=await sr38Post(app.wh38.sheetOrder.id,'seals',{run,revision:app.wh38.sheetOrder.storeSealDrafts?.[String(run)]?.revision||0,...seals});if(result)toast('پلمپ سرویس ذخیره شد؛ ارسال و تحویل هنوز ثبت نشده است.');else el.disabled=false;return;}
      if(a==='confirm-settlement-return'){
        const box=el.closest('[data-return-order]'),checks=[...box.querySelectorAll('[data-return-item]')];
        if(checks.some(x=>!x.checked)||!box.querySelector('[data-return-no-goods]')?.checked)return toast('ابتدا بازگشت همه اقلام و نبود کالا نزد مراجعه‌کننده را تأیید کنید.');
        if(!confirm('بازگشت کامل کالا و خروج بدون کالا تأیید و سفارش لغو شود؟'))return;
        el.disabled=true;await api('/api/warehouse/settlement-cancellations/'+encodeURIComponent(id)+'/confirm',{method:'POST',body:JSON.stringify({returnedItems:checks.map(x=>x.dataset.returnItem),confirmedNoGoods:true})});toast('انصراف ثبت شد؛ خروج بدون کالا به نگهبانی ارجاع شد.');await refreshIndicators();wh38Shell(app.wh38.phase);return;
      }
      if(a==='pickup-cancel'){ const reason=prompt('دلیل انصراف را وارد کنید:');if(!reason?.trim())return;if(!confirm('آیا انبار تأیید می‌کند هیچ کالایی به این مراجعه تحویل نشده است؟'))return;el.disabled=true;await api('/api/pickup/'+encodeURIComponent(id)+'/cancellation',{method:'POST',body:JSON.stringify({reason,confirmedNoGoods:true})});toast('عدم تحویل ثبت شد و در انتظار تأیید فروش است.');await refreshIndicators();wh38Shell(app.wh38.phase);return;}
      if(a==='customer-addition-review')return openCustomerAdditionReview(id,el.dataset.request);
      if(a==='store-addition-open')return openStoreAdditionReview(id,el.dataset.request,'warehouse');
      if(a==='wh-history-document')return whDeliveredDetails(id);
      if(a==='wh-history-store-document')return whStoreDocumentDetails(id,Number(el.dataset.run)||1);
      if(a==='wh-delivered-details'){ return whDeliveredDetails(id); }
      if(a==='warehouse-document-edit'){ return warehouseDocumentEditOpen(id,el.dataset.paymentId); }
      if(a==='print-store-service'){ const merge=$('#wh38Body [data-sr38-merge]');return printStoreService(id,Number(el.dataset.run),merge?merge.checked:undefined,whGeneralPrintRead($('#wh38Body'))); }
      if(a==='wh38-accept'){ const notices=captureEntityNotices('order',id); el.disabled=true; await api('/api/orders/'+id+'/warehouse/accept',{method:'POST'}); finishEntityNotices(notices); toast('سفارش تأیید شد و وارد مرحله آماده‌سازی شد.'); await refreshIndicators(); if(app.page==='warehouse'&&app.wh38.phase==='incoming')wh38Shell('incoming'); else if(app.wh38.phase==='stores')wh38Paint('stores'); }
      else if(a==='wh38-store-details'){ wh38StoreDetails(id); }
      else if(a==='wh38-order-details'){ await openOrderDetails(id); }
      else if(a==='wh38-start'){ el.disabled=true; const r=await api('/api/orders/'+id+'/warehouse/start-preparing',{method:'POST',body:'{}'}); toast('آماده‌سازی سفارش ثبت شد.'); if(r.order&&r.order.storeRun&&r.order.storeRun.enabled) sr38Sheet(r.order); else wh38Sheet(r.order); }
      else if(a==='wh-weight-details'){whOpenWeighing(el.closest('tr[data-wh38-item],tr[data-sr318-row],article')?.querySelector('[data-wh38-weight],[data-sr38-weight]'));}
      else if(a==='wh38-back'){ const body=$('#wh38Body');if(body?.dataset.saving==='1')return toast('ابتدا ذخیره وزن‌ها به پایان برسد.');if(body?.dataset.dirty==='1'&&!confirm('تغییرات ذخیره‌نشده از بین می‌روند. به فهرست تحویل و آماده‌سازی بازگردید؟'))return;app.sub.warehouse='preparing';renderNav();wh38Shell('preparing'); }
      else if(a==='wh38-save-draft'){ el.disabled=true;const body=$('#wh38Body');body.dataset.saving='1';try{await wh38SaveDraft(id);}finally{delete body.dataset.saving;el.disabled=false;} }
      else if(a==='wh38-finalize'){ await wh38Finalize(id); }
      else if(a==='wh38-all-unavailable'){ await wh38Finalize(id,true); }
      else if(a==='wh38-return'){ const reason=prompt('دلیل ارجاع به فروش را وارد کنید:','اصلاح سفارش / اصلاح وزن')||''; if(!reason)return; await api('/api/orders/'+id+'/return-sales',{method:'POST',body:JSON.stringify({reason})}); toast('سفارش به فروش ارجاع شد.'); await refreshIndicators(); if(app.wh38.phase==='stores'){app.wh38.storeTab='preparing'; wh38Shell('stores');}else wh38Shell('preparing'); }
      else if(a==='sr38-handover-document'){ await whStoreDocumentDetails(id,Number(el.dataset.run),!!$('#wh38Body [data-sr38-merge]')?.checked); }
      else if(a==='sr38-history'){const it=(app.wh38.sheetOrder?.items||[]).find(x=>x.id===el.dataset.item);if(it)openModal('سوابق وزن‌کشی — '+(it.product?.name||'محصول'),sr38Hist(it));}
      else if(a==='sr38-refresh'){
        const body=$('#wh38Body'),unsaved=body?.dataset.dirty==='1'||Array.from(body?.querySelectorAll('[data-sr38-weight]')||[]).some(input=>input.value.trim());
        if(unsaved&&!confirm('وزن یا پلمپ ذخیره‌نشده از بین می‌رود. به‌روزرسانی انجام شود؟'))return;
        el.disabled=true;body.inert=true;let fresh;try{fresh=(await api('/api/orders/'+encodeURIComponent(id))).order;}finally{body.inert=false;el.disabled=false;}
        if($('#wh38Body')!==body||body.dataset.sheet!=='1'||app.wh38.sheetOrder?.id!==id)return;
        if(!fresh?.storeRun?.enabled)throw new Error('دریافت برگه آماده‌سازی ممکن نیست.');
        if(fresh.storeRun.finalizedAt){toast('کار انبار این سفارش پایان یافته است.');if(app.wh38.phase==='stores'){app.wh38.storeTab='preparing';wh38Shell('stores');}else wh38Shell('preparing');return;}
        sr38Sheet(fresh);toast('اقلام و وضعیت سفارش به‌روزرسانی شد.');
      }
      else if(a==='sr38-back'){ const body=$('#wh38Body');if((body?.dataset.dirty==='1'||Array.from(body?.querySelectorAll('[data-sr38-weight]')||[]).some(input=>input.value.trim()))&&!confirm('وزن یا پلمپ ذخیره‌نشده از بین می‌رود. بازگردید؟'))return; if(app.wh38.phase==='stores'){app.wh38.storeTab='preparing'; wh38Shell('stores');}else wh38Shell('preparing'); }
      else if(a==='sr38-weight'){ const inp=el.closest('.sr-table-ops,.sr38-ops')?.querySelector('input[data-sr38-weight]'); const raw=String(inp?inp.value:'').trim(); const kg=whWeightNet(inp); const run=Number(el.dataset.run)===2?2:1; if(raw===''||!Number.isFinite(kg)||kg<0){ toast('وزن واقعی را وارد کنید؛ برای انتقال این قلم به سرویس دوم، وزن صفر ثبت کنید.'); return; } if(kg===0){ if(app.wh38.sheetOrder?.storeOrderKind==='PARTIAL'){toast('برای کالای ناموجود گزینه عدم موجودی را انتخاب کنید.');return;} if(run===2){ toast('در سرویس دوم وزن صفر ثبت نمی‌شود؛ اگر کالا موجود نیست «عدم موجودی» و اگر تمام شده «تکمیل محصول» را بزنید.'); return; } if(!confirm('وزن صفر وارد شده است؛ این قلم به سرویس دوم منتقل شود؟'))return; el.disabled=true; if(await sr38Post(id,'move',{itemId:el.dataset.item})) toast('وزن صفر ثبت شد؛ قلم به سرویس دوم منتقل شد.'); return; } el.disabled=true; if(await sr38Post(id,'weights',{run,items:[{itemId:el.dataset.item,deliveredKg:kg,weighings:whWeightPayload(inp)}]})) toast(app.wh38.sheetOrder?.storeOrderKind==='PARTIAL'?'وزن ذخیره شد؛ تحویل فیزیکی هنوز ثبت نشده است.':'وزن واقعی سرویس '+(run===2?'دوم':'اول')+' ثبت شد؛ این وزن ذخیره شد؛ تا ارسال سرویس و تحویل به راننده، تحویل فیزیکی ثبت نمی‌شود.'); }
      else if(a==='sr38-move'){ if(!confirm('این محصول به سرویس دوم منتقل شود؟ وزن‌های ثبت‌شده سرویس اول حفظ می‌شود.'))return; el.disabled=true; if(await sr38Post(id,'move',{itemId:el.dataset.item})) toast('قلم به سرویس دوم منتقل شد.'); }
      else if(a==='sr38-return-first'){const input=el.closest('.sr-table-ops')?.querySelector('[data-sr38-weight]');if(input?.value.trim())return toast('ابتدا وزن واردشده را ذخیره یا پاک کنید.');if(!confirm('این قلم به سرویس اول بازگردد؟ وزن‌های ثبت‌شده سرویس دوم به سرویس اول منتقل و در سابقه ثبت می‌شوند. توضیحات ذخیره‌شده هر سرویس را بررسی کنید.'))return;el.disabled=true;if(await sr38Post(id,'return-first',{itemId:el.dataset.item,expectedAt:el.dataset.expectedAt,expectedWeightCount:Number(el.dataset.expectedWeightCount)}))toast('قلم با حفظ وزن‌های ثبت‌شده به سرویس اول بازگشت.');else el.disabled=false; }
      else if(a==='sr38-restore-shortage'){if(!confirm('عدم موجودی این قلم لغو شود و با حفظ وزن‌های ثبت‌شده به وزن‌کشی بازگردد؟'))return;el.disabled=true;if(await sr38Post(id,'restore-shortage',{itemId:el.dataset.item,expectedAt:el.dataset.expectedAt}))toast('قلم ناموجود به وزن‌کشی بازگشت.');else el.disabled=false; }
      else if(a==='sr38-complete'){ if(!confirm('ارسال این محصول نهایی و «تکمیل‌شده» ثبت شود؟'))return; el.disabled=true; if(await sr38Post(id,'complete',{itemId:el.dataset.item})) toast('ارسال قلم تکمیل شد.'); }
      else if(a==='sr38-oos'){ const reason=prompt('توضیح «عدم موجودی / بسته با کسری» برای این قلم (اختیاری):','مانده درخواست در انبار موجود نیست'); if(reason===null)return; el.disabled=true; if(await sr38Post(id,'out-of-stock',{itemId:el.dataset.item,note:reason||''})) toast('قلم با «عدم موجودی» بسته شد.'); }
      else if(a==='sr38-reopen'){ if(!confirm('وزن‌های ارسال‌نشده این محصول از جمع حذف شود و وزن‌کشی از صفر آغاز شود؟ سوابق ابطال‌شده حفظ می‌شود.'))return;el.disabled=true;if(await sr38Post(id,'reopen-item',{itemId:el.dataset.item}))toast('وزن‌کشی محصول از صفر باز شد.');else el.disabled=false; }
      else if(a==='sr38-send-run'){const run=Number(el.dataset.run)===2?2:1;const merge=!!$('#wh38Body [data-sr38-merge]')?.checked;const printOptions=whGeneralPrintRead($('#wh38Body'));const seals=whSealRead(run);if(!whSealValid(seals))return;const sealRevision=app.wh38.sheetOrder?.storeSealDrafts?.[String(run)]?.revision||0;const noteRevision=app.wh38.sheetOrder?.storeNoteDrafts?.[String(run)]?.revision||0;const partial=app.wh38.sheetOrder?.storeOrderKind==='PARTIAL';if(!confirm(`ارسال ${partial?'محموله سفارش جزئی':'سرویس '+(run===2?'دوم':'اول')} به معنی تحویل فیزیکی کالا به راننده است. تأیید می‌کنید؟`))return;el.disabled=true;const sent=await sr38Post(id,'send-run',{run,...seals,sealRevision,noteRevision,physicalHandoverConfirmed:true});if(!sent){el.disabled=false;return;}toast('ارسال و تحویل به راننده ثبت شد؛ سند را چاپ و امضای دستی راننده را دریافت کنید.');await whStoreDocumentPrint(id,run,merge,printOptions);}


    }catch(err){ toast(err.message); el.disabled=false; }
  };
  if(app.wh38.timer){clearInterval(app.wh38.timer);app.wh38.timer=null}
  app.wh38.timer=setInterval(()=>{ if(app.page==='warehouse') wh38Paint(app.wh38.phase); },7000);
  if(phase==='history') renderWarehouseHistory(); else wh38Paint(phase);
}
// A small modal keeps the preparation row single-line; the draft stays local
// until the existing explicit weight/finalize action succeeds on the server.
const whWeighingDrafts=new WeakMap();
function whParseWeight(s){const v=String(s).trim().replace(/[۰-۹٠-٩]/g,d=>String('۰۱۲۳۴۵۶۷۸۹'.includes(d)?'۰۱۲۳۴۵۶۷۸۹'.indexOf(d):'٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/٫/g,'.');return /^(?:\d+|\d{1,3}(?:[,٬]\d{3})+)(?:\.\d+)?$/.test(v)?Number(v.replace(/[,٬]/g,'')):NaN;}
function whWeightNet(input){const draft=whWeighingDrafts.get(input);return draft?draft.reduce((s,r)=>s+Math.round(r.netKg*1000),0)/1000:(input.value.trim()?whParseWeight(input.value):0);}
function whWeightPayload(input){const draft=whWeighingDrafts.get(input);return draft?draft.map(({netKg,...row})=>row):[{grossKg:input.value,basket18:0,basket25:0,box300:0,box400:0,box600:0,rackKg:0,cartKg:0}];}
// Correction dialogs reuse the weighing editor without treating the old snapshot
// as an edit until the user explicitly applies it. Never seed stale totals.
function whBindCorrectionWeighings(form,original,corrected,inputSelector,buttonSelector){
 const touched=new WeakSet();
 for(const input of form.querySelectorAll(inputSelector)){
  const id=input.dataset.weightItem||input.closest('[data-wh-edit-line]')?.dataset.itemId;
  const old=(original||[]).find(x=>x.itemId===id),revision=(corrected||[]).find(x=>x.itemId===id);
  if(revision&&!revision.missingWeighings&&Array.isArray(revision.weighings)&&revision.weighings.length&&JSON.stringify(revision.weighings)!==JSON.stringify(old?.weighings)&&Number(input.value)===Number(revision.deliveredKg)){
   whWeighingDrafts.set(input,revision.weighings.map(x=>({...x})));input.readOnly=true;
  }
  input.addEventListener('input',()=>{if(!input.readOnly){touched.add(input);whWeighingDrafts.delete(input);}});
 }
 form.addEventListener('click',ev=>{
  const button=ev.target.closest(buttonSelector);if(!button||button.disabled)return;
  const input=button.closest('tr').querySelector(inputSelector);if(!input||input.disabled)return;
  const id=input.dataset.weightItem||input.closest('[data-wh-edit-line]')?.dataset.itemId,old=(original||[]).find(x=>x.itemId===id),revision=(corrected||[]).find(x=>x.itemId===id);
  let seeded=false;
  if(!touched.has(input)&&!whWeighingDrafts.has(input)&&!old?.missingWeighings&&Array.isArray(old?.weighings)&&old.weighings.length&&(!revision||whParseWeight(input.value)===Number(old.deliveredKg))&&Math.abs(old.weighings.reduce((sum,row)=>sum+Number(row.netKg||0),0)-Number(old.deliveredKg))<1e-7){
   whWeighingDrafts.set(input,old.weighings.map(x=>({...x})));seeded=true;
  }
  const modal=$('#modal'),children=[...modal.childNodes];children.forEach(x=>x.remove());let restored=false;
  const restore=()=>{if(restored)return;restored=true;modal.removeEventListener('click',cancel,true);document.removeEventListener('keydown',cancelKey,true);modal.replaceChildren(...children);modal.classList.add('open');};
  const dismiss=()=>{if(seeded)whWeighingDrafts.delete(input);closeModal();restore();};
  const cancel=e=>{if(e.target.closest('[data-action=close-modal]')){e.preventDefault();e.stopImmediatePropagation();dismiss();}};
  const cancelKey=e=>{if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();dismiss();}};
  modal.addEventListener('click',cancel,true);document.addEventListener('keydown',cancelKey,true);whOpenWeighing(input,()=>{touched.add(input);restore();});
 });
}
function whOpenWeighing(input,onDone){
 if(!input||input.disabled)return;
 const original=whWeighingDrafts.get(input),initial=original?original.map(x=>({...x})):[{grossKg:input.value}];
 const tareTypes=[['basket18','سبد ۱٫۸ کیلویی',true],['basket25','سبد ۲٫۵ کیلویی',true],['box300','کارتن ۳۰۰ گرمی',true],['box400','کارتن ۴۰۰ گرمی',true],['box600','کارتن ۶۰۰ گرمی',true],['rackKg','راک',false],['cartKg','گاری',false]];
 const group=(key='',value='')=>{
  const type=tareTypes.find(x=>x[0]===key);
  return `<div class="wh-tare-group" data-wt-group><label class="wh-tare-kind"><span>نوع ناخالصی</span><select data-wt-type aria-label="نوع ناخالصی"><option value="">بدون ناخالصی</option>${tareTypes.map(([k,label])=>`<option value="${k}" ${key===k?'selected':''}>${label}</option>`).join('')}</select></label><label class="wh-tare-amount" data-wt-amount-label ${type?'':'hidden'}><span>${type?.[2]?'تعداد':'وزن (کیلوگرم)'}</span><input type="text" inputmode="decimal" autocomplete="off" data-wt-value value="${esc(String(value))}" aria-label="${type?.[2]?'تعداد':'وزن ناخالصی به کیلوگرم'}" ${type?'':'disabled'}></label><button type="button" class="btn btn-secondary btn-sm wh-tare-remove" data-wt-remove-tare aria-label="حذف ناخالصی">×</button></div>`;
 };
 const line=(row={})=>{
  const selected=tareTypes.filter(([key])=>Number(row[key])>0);
  return `<tr class="wh-weight-table-row" data-wt-line><td data-label="نوبت"><button type="button" class="btn btn-secondary btn-sm wh-wt-select" data-wt-select-line aria-pressed="false">نوبت</button></td><td data-label="وزن ناخالص (کیلوگرم)"><label class="wh-gross"><span>وزن ناخالص (کیلوگرم)</span><input type="text" inputmode="decimal" autocomplete="off" data-wt-field="grossKg" value="${esc(String(row.grossKg??''))}" aria-label="وزن ناخالص"></label></td><td data-label="ناخالصی‌ها"><div class="wh-tare-groups" data-wt-groups>${selected.length?selected.map(([key])=>group(key,row[key])).join(''):group()}</div></td><td data-label="وزن خالص"><div class="wh-weight-net"><span>وزن خالص</span><b data-wt-net>—</b></div></td><td data-label="عملیات" class="bt-col-actions"><button type="button" class="btn btn-secondary btn-sm" data-wt-remove>حذف نوبت</button></td></tr>`;
 };
 openModal('وزن ناخالص و ناخالصی‌ها',`<div class="wh-weight-dialog"><p>نوع ناخالصی را انتخاب کنید و تعداد یا وزن آن را وارد کنید؛ برای ترکیب چند نوع از «افزودن ناخالصی» استفاده کنید. وزن‌ها به کیلوگرم است.</p><div class="wh-weight-scroll bt-table-wrap"><table class="bt-table wh-weight-table"><caption class="bt-caption">نوبت‌های وزن‌کشی</caption><thead><tr><th scope="col">نوبت</th><th scope="col">وزن ناخالص (کیلوگرم)</th><th scope="col">ناخالصی‌ها</th><th scope="col">وزن خالص</th><th scope="col">عملیات</th></tr></thead><tbody data-wt-lines>${initial.map(line).join('')}</tbody></table></div><div class="wh-weight-summary">جمع وزن خالص: <b data-wt-total>—</b></div><p data-wt-error role="alert"></p><div class="modal-actions"><button type="button" class="btn btn-secondary" data-wt-add-tare>افزودن ناخالصی</button><button type="button" class="btn btn-secondary" data-wt-add>افزودن نوبت</button><button type="button" class="btn btn-secondary" data-wt-clear>پاک کردن جزئیات</button><button type="button" class="btn btn-primary" data-wt-apply>تأیید وزن</button></div></div>`);
 const host=$('#modal .wh-weight-dialog'),container=host.querySelector('[data-wt-lines]');
 let activeLine=container.querySelector('[data-wt-line]');
 function selectLine(line){
  if(line&&container.contains(line))activeLine=line;
  const lines=[...container.querySelectorAll('[data-wt-line]')];
  if(!lines.includes(activeLine))activeLine=lines[0];
  lines.forEach((el,i)=>{const selected=el===activeLine,btn=el.querySelector('[data-wt-select-line]');el.classList.toggle('is-active',selected);btn.textContent='نوبت '+fa(i+1);btn.setAttribute('aria-pressed',String(selected));});
  host.querySelector('[data-wt-add-tare]').textContent=lines.length>1?'افزودن ناخالصی به نوبت '+fa(lines.indexOf(activeLine)+1):'افزودن ناخالصی';
 }
 function syncOptions(el){const selects=[...el.querySelectorAll('[data-wt-type]')],used=new Set(selects.map(x=>x.value).filter(Boolean));for(const select of selects)for(const option of select.options)option.disabled=!!option.value&&option.value!==select.value&&used.has(option.value);}
 function calculate(){let sum=0,error='',rows=[];for(const el of container.querySelectorAll('[data-wt-line]')){
  const v={grossKg:whParseWeight(el.querySelector('[data-wt-field=grossKg]').value),basket18:0,basket25:0,box300:0,box400:0,box600:0,rackKg:0,cartKg:0},seen=new Set();let duplicate=false;
  for(const entry of el.querySelectorAll('[data-wt-group]')){const key=entry.querySelector('[data-wt-type]').value;if(!key)continue;if(seen.has(key))duplicate=true;seen.add(key);v[key]=whParseWeight(entry.querySelector('[data-wt-value]').value);}
  const kg=['grossKg','rackKg','cartKg'],counts=['basket18','basket25','box300','box400','box600'];
  const good=!duplicate&&kg.every(k=>Number.isFinite(v[k])&&v[k]>=0&&v[k]<=100000&&Math.abs(v[k]*1000-Math.round(v[k]*1000))<.000001)&&counts.every(k=>Number.isInteger(v[k])&&v[k]>=0&&v[k]<=100000);
  const gross=Math.round(v.grossKg*1000),tare=v.basket18*1800+v.basket25*2500+v.box300*300+v.box400*400+v.box600*600+Math.round(v.rackKg*1000)+Math.round(v.cartKg*1000),net=(gross-tare)/1000;
  if(!good||!(net>0)){error=duplicate?'هر نوع ناخالصی در هر نوبت فقط یک بار قابل انتخاب است.':'اعداد معتبر و حداکثر سه رقم اعشار وارد کنید؛ مجموع ناخالصی باید کمتر از ناخالص باشد.';el.querySelector('[data-wt-net]').textContent='—';continue;}
  v.netKg=net;sum+=net;rows.push(v);el.querySelector('[data-wt-net]').textContent=qty(net);
 }if(!rows.length||sum>100000)error=error||'جمع وزن خالص نامعتبر است.';host.querySelector('[data-wt-error]').textContent=error;host.querySelector('[data-wt-total]').textContent=error?'—':qty(sum)+' کیلوگرم';return error?null:rows;}
 for(const el of container.querySelectorAll('[data-wt-line]'))syncOptions(el);
 selectLine(activeLine);
 host.addEventListener('focusin',e=>{const line=e.target.closest('[data-wt-line]');if(line)selectLine(line);});
 host.addEventListener('input',calculate);
 host.addEventListener('change',e=>{if(!e.target.matches('[data-wt-type]'))return;const entry=e.target.closest('[data-wt-group]'),type=tareTypes.find(x=>x[0]===e.target.value),label=entry.querySelector('[data-wt-amount-label]'),amount=entry.querySelector('[data-wt-value]');label.hidden=!type;amount.disabled=!type;amount.value='';label.querySelector('span').textContent=type?.[2]?'تعداد':'وزن (کیلوگرم)';amount.setAttribute('aria-label',type?.[2]?'تعداد':'وزن ناخالصی به کیلوگرم');syncOptions(entry.closest('[data-wt-line]'));calculate();if(type)amount.focus();});
 host.addEventListener('click',e=>{
  const el=e.target.closest('[data-wt-line]');
  if(e.target.closest('[data-wt-select-line]'))selectLine(el);
  if(e.target.closest('[data-wt-add-tare]')){const row=activeLine,list=row.querySelector('[data-wt-groups]'),blank=[...list.querySelectorAll('[data-wt-type]')].find(x=>!x.value);if(blank){blank.focus();return;}if(list.children.length>=tareTypes.length)return;list.insertAdjacentHTML('beforeend',group());syncOptions(row);list.lastElementChild.querySelector('select').focus();calculate();}
  if(e.target.closest('[data-wt-remove-tare]')){const entry=e.target.closest('[data-wt-group]'),list=entry.parentElement;entry.remove();if(!list.children.length)list.insertAdjacentHTML('beforeend',group());syncOptions(el);calculate();}
  if(e.target.closest('[data-wt-add]')){if(container.children.length>=100)return;container.insertAdjacentHTML('beforeend',line());selectLine(container.lastElementChild);activeLine.querySelector('[data-wt-field=grossKg]').focus();calculate();}
  if(e.target.closest('[data-wt-remove]')){if(container.children.length>1){el.remove();selectLine(null);}calculate();}
  if(e.target.closest('[data-wt-clear]')){whWeighingDrafts.delete(input);input.readOnly=false;input.value='';input.dispatchEvent(new Event('input',{bubbles:true}));closeModal();if(onDone)onDone();}
  if(e.target.closest('[data-wt-apply]')){const rows=calculate();if(!rows)return;whWeighingDrafts.set(input,rows);input.value=String(rows.reduce((s,r)=>s+Math.round(r.netKg*1000),0)/1000);input.readOnly=true;input.dispatchEvent(new Event('input',{bubbles:true}));closeModal();if(onDone)onDone();}
 });calculate();
}
// Seal identifiers are text (leading zeroes are significant). Each store
// service has its own draft and immutable sent snapshot.
function whSealInput(value='',locked=false){return `<div class="wh-seal-row"><input data-seal-number type="text" maxlength="80" autocomplete="off" dir="auto" aria-label="شماره پلمپ" placeholder="شماره پلمپ" value="${esc(value)}" ${locked?'readonly':''}>${locked?'':`<button type="button" class="btn btn-secondary btn-sm" data-action="wh-seal-remove" aria-label="حذف شماره پلمپ">حذف</button>`}</div>`;}
function whSealControl(run,numbers=[],locked=false,storeOrder=false){
 const values=Array.isArray(numbers)?numbers:[],label=run===0?'':run===1?' — سرویس اول':' — سرویس دوم';
 return `<fieldset class="wh-seal-control" data-seal-control="${run}" ${locked?'data-seal-locked="1"':''}><legend>پلمپ${label}</legend><label><input type="checkbox" data-seal-check ${values.length?'checked':''} ${locked?'disabled':''}> دارای پلمپ</label><div data-seal-body ${values.length?'':'hidden'}><div data-seal-list>${(values.length?values:['']).map(x=>whSealInput(x,locked)).join('')}</div>${locked?'':`<button type="button" class="btn btn-secondary btn-sm" data-action="wh-seal-add">افزودن پلمپ</button>`}</div>${!locked&&storeOrder?` <button type="button" class="btn btn-secondary btn-sm" data-action="sr38-seal-save" data-run="${run}">ذخیره پلمپ</button>`:''}${locked?'<small>شماره‌های این سرویس پس از ارسال قابل تغییر نیستند.</small>':storeOrder?'<small>شماره‌ها را ذخیره کنید یا هنگام ارسال سرویس ثبت کنید.</small>':'<small>پلمپ‌ها همراه وزن یا هنگام تحویل ذخیره می‌شوند.</small>'}</fieldset>`;
}
function whSealRead(run){const control=document.querySelector(`[data-seal-control="${run}"]`);if(!control)return {hasSeals:false,sealNumbers:[]};const hasSeals=control.querySelector('[data-seal-check]').checked;return {hasSeals,sealNumbers:hasSeals?[...control.querySelectorAll('[data-seal-number]')].map(x=>x.value.trim()):[]};}
function whSealValid(value){if(!value.hasSeals)return true;if(!value.sealNumbers.length||value.sealNumbers.some(x=>!x)){toast('برای هر پلمپ شماره وارد کنید.');return false;}if(value.sealNumbers.length>20||new Set(value.sealNumbers).size!==value.sealNumbers.length){toast('شماره پلمپ‌ها باید متفاوت و حداکثر ۲۰ مورد باشند.');return false;}return true;}
function whSealSnapshot(){return [...document.querySelectorAll('#wh38Body [data-seal-control]')].map(control=>({run:control.dataset.sealControl,checked:control.querySelector('[data-seal-check]').checked,values:[...control.querySelectorAll('[data-seal-number]')].map(x=>x.value)}));}
function whSealRestore(snapshot,skipRun){for(const v of snapshot){if(Number(v.run)===skipRun)continue;const box=document.querySelector(`#wh38Body [data-seal-control="${v.run}"]`);if(!box||box.dataset.sealLocked)continue;box.querySelector('[data-seal-check]').checked=v.checked;box.querySelector('[data-seal-body]').hidden=!v.checked;box.querySelector('[data-seal-list]').innerHTML=(v.values.length?v.values:['']).map(x=>whSealInput(x)).join('');}}
function whSealIsDirty(order){return [...document.querySelectorAll('#wh38Body [data-seal-control]')].some(box=>{if(box.dataset.sealLocked)return false;const run=box.dataset.sealControl,current=whSealRead(run).sealNumbers,saved=order.storeSealDrafts?.[run]?.sealNumbers||[];return JSON.stringify(current)!==JSON.stringify(saved);});}
function whSealDocument(numbers){return Array.isArray(numbers)&&numbers.length?`<p class="whd-seals" style="overflow-wrap:anywhere"><b>شماره پلمپ:</b> ${numbers.map(x=>esc(fa(x))).join('، ')}</p>`:'';}
function whDocumentNoteRead(){
 const check=$('#wh38Body [data-wh-document-note-check]'),field=$('#wh38Body [data-wh-document-note]');
 return {documentNoteEnabled:!!check?.checked,documentNote:check?.checked?field?.value||'':''};
}
function wh38Sheet(o){
  const body=$('#wh38Body'); if(!body)return;
  body.dataset.sheet='1';
  body.dataset.dirty='0';
  app.wh38.sheetOrder=o;
  const items=activeItemsOf(o);
  body.innerHTML=`<section class="wh38-sheet">
    <div class="wh38-sheet-head wh38-sheet-head-compact"><div class="wh38-sheet-heading"><span class="stl-eyebrow">آماده‌سازی و تحویل</span></div>${orderCustomerStripHtml(o,false,['نام مشتری','شماره تماس','شماره سفارش','محل ارسال'])}</div>
    ${app.features?.pickupStaging&&o.visit?.status==='PICKUP_PRESENT'?`<div class="wh38-note"><b>تحویل‌گیرنده: ${esc(o.visit.recipient?.name||'—')}</b><span>تماس: ${esc(fa(o.visit.recipient?.phone||'—'))} • ${esc([o.visit.recipient?.vehicleType,o.visit.recipient?.carType,o.visit.recipient?.plate].filter(Boolean).join(' — '))}</span></div>`:''}
    ${whOrderNotes(o.notes)}
    <div class="wh38-progress"><span class="done">۱ سفارش ورودی</span><i></i><span class="active">۲ آماده‌سازی</span><i></i><span>۳ ارسال به تسویه فروش</span></div>
    <div class="bt-table-wrap wh-prep-table-wrap"><table class="bt-table wh-prep-table"><caption class="bt-caption">اقلام آماده‌سازی انبار</caption><thead><tr><th scope="col">ردیف</th><th scope="col">محصول</th><th scope="col">مقدار درخواستی</th><th scope="col">توضیحات ردیف</th><th scope="col">وزن خالص</th><th scope="col">عدم موجودی</th><th scope="col">توضیح انبار برای فروش</th></tr></thead><tbody>${items.map((it,k)=>`<tr data-wh38-item="${esc(it.id)}">
      <td data-label="ردیف">${fa(String(k+1))}</td>
      <td data-label="محصول"><div class="wh38-cell-box wh38-prep-title" title="${esc(it.product?.name||'—')}"><strong>${esc(it.product?.name||'—')}</strong></div></td>
      <td data-label="مقدار درخواستی"><div class="wh38-cell-box wh38-req"><b>${qty(it.requestedQty)} ${esc(it.requestedUnit||'')}</b></div></td>
      <td data-label="توضیحات ردیف"><div class="wh38-cell-box wh38-prep-desc${String(it.description||'').trim()?' has-order-description':''}" dir="auto" title="${esc(it.description||'بدون توضیح')}">${esc(it.description||'بدون توضیح')}</div></td>
      <td data-label="وزن خالص"><div class="wh38-weight"><div class="wh38-cell-box wh-weight-main"><input id="wh38-weight-${esc(it.id)}" type="text" inputmode="decimal" autocomplete="off" aria-label="وزن خالص ${esc(it.product?.name||'محصول')} به کیلوگرم" data-wh38-weight="${esc(it.id)}" placeholder="۰٫۰۰۰"><button type="button" class="btn btn-secondary btn-sm wh-weight-open" data-action="wh-weight-details">ناخالصی</button></div></div></td>
      <td data-label="عدم موجودی"><div class="wh38-stock-cell"><label class="wh38-oos" title="عدم موجودی ${esc(it.product?.name||'محصول')}"><input type="checkbox" aria-label="عدم موجودی ${esc(it.product?.name||'محصول')}" data-wh38-oos="${esc(it.id)}"></label></div></td>
      <td data-label="توضیح انبار برای فروش"><div class="wh38-note-box"><textarea id="wh38-note-${esc(it.id)}" rows="2" maxlength="300" autocomplete="off" dir="auto" placeholder="اختیاری — مثلاً: دو کارتن نمدار بود" aria-label="توضیح انبار برای فروش دربارهٔ ${esc(it.product?.name||'محصول')}" data-wh38-note="${esc(it.id)}">${esc(it.warehouseNote||'')}</textarea><span class="wh38-note-count" data-wh38-note-count aria-hidden="true"></span></div></td>
    </tr>`).join('')||'<tr><td colspan="7">قلمی برای آماده‌سازی نیست.</td></tr>'}</tbody></table></div>
    ${o.orderType!=='STORE'?`<section class="wh-document-note-control"><label><input type="checkbox" data-wh-document-note-check ${o.warehouseWeightDraft?.documentNoteEnabled?'checked':''}> ثبت توضیحات کلی انبار</label><div data-wh-document-note-body ${o.warehouseWeightDraft?.documentNoteEnabled?'':'hidden'}><label for="wh-document-note">توضیحات سند انبار</label><textarea id="wh-document-note" data-wh-document-note rows="3" maxlength="1000" dir="auto" placeholder="توضیحی که در سند چاپ می‌شود">${esc(o.warehouseWeightDraft?.documentNote||'')}</textarea><small>برای چاپ این متن، گزینهٔ توضیحات کلی انبار را انتخاب کنید.</small></div></section>`:''}
    ${whSealControl(0,o.warehouseWeightDraft?.sealNumbers||[])}
    ${whGeneralPrintControls()}<label><input type="checkbox" data-wh38-merge> ادغام محصولات هم‌نام در سند چاپی (وزن هر ردیف جدا ثبت می‌شود)</label><div class="wh38-sheet-foot"><div><span>جمع وزن نهایی</span><strong id="wh38Total">۰ کیلوگرم</strong><small data-wh38-draft-status aria-live="polite">${o.warehouseWeightDraft?.revision?'وزن‌ها ذخیره شده‌اند.':'تغییرات هنوز ذخیره نشده است.'}</small></div>
      <div class="toolbar"><button type="button" class="btn btn-secondary btn-lg" data-action="wh38-back">بازگشت</button><button type="button" class="btn btn-secondary btn-lg" data-action="wh38-save-draft" data-id="${o.id}">ذخیره وزن‌ها</button><button type="button" class="btn btn-secondary btn-lg" data-action="wh38-return" data-id="${o.id}">${icon('arrow',16)} ارجاع به فروش</button><button type="button" class="btn btn-secondary btn-lg" data-action="wh38-all-unavailable" data-id="${o.id}" disabled title="ابتدا عدم موجودی همه اقلام را ثبت و ذخیره کنید">لغو به علت عدم موجودی</button><button type="button" class="btn btn-primary btn-lg" data-action="wh38-finalize" data-id="${o.id}">${icon('send',17)} ${app.features?.pickupStaging&&o.deliveryMode==='PICKUP'&&o.orderType==='REMOTE'?'ثبت وزن و تحویل واقعی و چاپ':'ثبت وزن، تحویل و چاپ سند'}</button></div></div>
  </section>`;
  const saved=new Map((o.warehouseWeightDraft?.items||[]).map(x=>[x.itemId,x]));
  $$('#wh38Body [data-wh38-weight]').forEach(el=>{
    const row=saved.get(el.dataset.wh38Weight);if(row){const check=$(`#wh38Body [data-wh38-oos="${el.dataset.wh38Weight}"]`);if(row.outOfStock){check.checked=true;el.disabled=true;}else{el.value=String(row.deliveredKg);if(Array.isArray(row.weighings)&&row.weighings.length){whWeighingDrafts.set(el,row.weighings.map(x=>({...x})));el.readOnly=true;}}}
    el.addEventListener('input',()=>{wh38Total();const status=$('#wh38Body [data-wh38-draft-status]');if(status)status.textContent='تغییرات جدید هنوز ذخیره نشده است.';});
  });
  $$('#wh38Body [data-wh38-note]').forEach(el=>{
    const row=saved.get(el.dataset.wh38Note);
    if(row&&typeof row.note==='string')el.value=row.note;
    el.dataset.savedNote=el.value;
    const count=el.parentElement.querySelector('[data-wh38-note-count]');
    const paint=()=>{if(count)count.textContent=el.value.trim()?fa(String(el.value.trim().length)):'';};
    paint();
    el.addEventListener('input',()=>{paint();const status=$('#wh38Body [data-wh38-draft-status]');if(status)status.textContent='تغییرات جدید هنوز ذخیره نشده است.';});
  });
  $$('#wh38Body [data-wh38-oos]').forEach(ch=>ch.addEventListener('change',()=>{ const w=$(`#wh38Body [data-wh38-weight="${ch.dataset.wh38Oos}"]`); if(w){w.disabled=ch.checked; if(ch.checked){w.value='';w.readOnly=false;whWeighingDrafts.delete(w);}} wh38Total();const status=$('#wh38Body [data-wh38-draft-status]');if(status)status.textContent='تغییرات جدید هنوز ذخیره نشده است.'; }));
  const documentNoteCheck=body.querySelector('[data-wh-document-note-check]'),documentNoteField=body.querySelector('[data-wh-document-note]');
  documentNoteCheck?.addEventListener('change',()=>{body.querySelector('[data-wh-document-note-body]').hidden=!documentNoteCheck.checked;body.dataset.dirty='1';wh38SyncUnavailableButton();const status=body.querySelector('[data-wh38-draft-status]');if(status)status.textContent='تغییرات جدید هنوز ذخیره نشده است.';if(documentNoteCheck.checked)documentNoteField?.focus();});
  documentNoteField?.addEventListener('input',()=>{body.dataset.dirty='1';wh38SyncUnavailableButton();const status=body.querySelector('[data-wh38-draft-status]');if(status)status.textContent='تغییرات جدید هنوز ذخیره نشده است.';});
  body.querySelectorAll('[data-wh38-weight], [data-wh38-note]').forEach(el=>el.addEventListener('input',()=>{body.dataset.dirty='1';wh38SyncUnavailableButton();}));
  body.querySelectorAll('[data-wh38-oos], [data-wh38-merge]').forEach(el=>el.addEventListener('change',()=>{body.dataset.dirty='1';wh38SyncUnavailableButton();}));
  wh38Total();wh38SyncUnavailableButton();
}
function wh38SyncUnavailableButton(){
 const body=$('#wh38Body'),button=body?.querySelector('[data-action=wh38-all-unavailable]'),order=app.wh38.sheetOrder;if(!button||!order)return;
 const rows=order.warehouseWeightDraft?.items||[],active=activeItemsOf(order),checked=$$('#wh38Body [data-wh38-oos]');
 button.disabled=body.dataset.dirty==='1'||!active.length||rows.length!==active.length||!active.every(item=>rows.some(row=>row.itemId===item.id&&row.outOfStock===true))||checked.length!==active.length||checked.some(ch=>!ch.checked);
}
async function wh38SaveDraft(id){
  const selected=app.wh38.sheetOrder;if(!selected||selected.id!==id)return toast('سفارش مجدداً باز شود.');
  const noteOf=id=>{const el=$(`#wh38Body [data-wh38-note="${id}"]`);return el?el.value:'';};
  const collect=()=>$$('#wh38Body [data-wh38-weight]').flatMap(w=>{
    const out=$(`#wh38Body [data-wh38-oos="${w.dataset.wh38Weight}"]`)?.checked||false;
    if(out)return [{itemId:w.dataset.wh38Weight,outOfStock:true,note:noteOf(w.dataset.wh38Weight)}];
    if(!w.value.trim())return [];
    return [{itemId:w.dataset.wh38Weight,outOfStock:false,deliveredKg:whWeightNet(w),note:noteOf(w.dataset.wh38Weight),...(whWeighingDrafts.has(w)?{weighings:whWeightPayload(w)}:{})}];
  });
  const items=collect();
  if(items.some(x=>!x.outOfStock&&(!Number.isFinite(x.deliveredKg)||x.deliveredKg<=0)))return toast('وزن‌های واردشده باید معتبر و مثبت باشند.');
  const body=$('#wh38Body');
  const snapshot=()=>JSON.stringify({items:collect(),notes:$$('#wh38Body [data-wh38-note]').map(n=>n.value),merge:$('#wh38Body [data-wh38-merge]')?.checked,seals:whSealRead(0),documentNote:whDocumentNoteRead()});
  const seals=whSealRead(0);if(!whSealValid(seals))return;
  const before=snapshot();
  try{const {draft}=await api('/api/orders/'+encodeURIComponent(id)+'/warehouse/draft',{method:'POST',body:JSON.stringify({revision:selected.warehouseWeightDraft?.revision||0,items,...seals,...whDocumentNoteRead()})});selected.warehouseWeightDraft=draft;
    for(const item of items){const note=$(`#wh38Body [data-wh38-note="${item.itemId}"]`);if(note)note.dataset.savedNote=item.note;}
    const unchanged=before===snapshot(),pendingNotes=$$('#wh38Body [data-wh38-note]').some(n=>n.value!==n.dataset.savedNote);
    body.dataset.dirty=unchanged&&!pendingNotes&&!$('#wh38Body [data-wh38-merge]')?.checked?'0':'1';wh38SyncUnavailableButton();
    const status=$('#wh38Body [data-wh38-draft-status]');if(status)status.textContent=body.dataset.dirty==='0'?'وزن آماده‌سازی ذخیره شده است.':'بعضی تغییرات هنوز ذخیره نشده است.';toast('وزن‌ها ذخیره شد؛ تحویل کالا هنوز ثبت نشده است.');}
  catch(e){toast(e.message);}
}
function wh38Total(){ const total=$$('#wh38Body [data-wh38-weight]').reduce((s,e)=>s+(e.disabled?0:whWeightNet(e)),0); const el=$('#wh38Total'); if(el)el.textContent=Number.isFinite(total)?qty(total)+' کیلوگرم':'وزن نامعتبر'; }
async function wh38Finalize(id,allUnavailableOnly=false){
  const noteOf=id=>{const el=$(`#wh38Body [data-wh38-note="${id}"]`);return el?el.value:'';};
  const items=$$('#wh38Body [data-wh38-weight]').map(w=>{ const out=$(`#wh38Body [data-wh38-oos="${w.dataset.wh38Weight}"]`)?.checked||false; return {itemId:w.dataset.wh38Weight, deliveredKg:out?0:whWeightNet(w), outOfStock:out, note:noteOf(w.dataset.wh38Weight), ...(!out?{weighings:whWeightPayload(w)}:{})}; });
  if(!items.length)return toast('قلمی برای ثبت وزن وجود ندارد.');
  if(items.some(x=>!x.outOfStock&&(!Number.isFinite(x.deliveredKg)||x.deliveredKg<=0)))return toast('برای همه اقلام موجود وزن نهایی معتبر وارد کنید.');
  const merge=$('#wh38Body [data-wh38-merge]')?.checked===true;
  const printOptions=whGeneralPrintRead($('#wh38Body'));
  const seals=whSealRead(0);if(!whSealValid(seals))return;
  let result;
  const draftRevision=app.wh38.sheetOrder?.warehouseWeightDraft?.revision||0;
  let selected=app.wh38.sheetOrder;
  if(app.features?.pickupStaging&&selected?.id===id&&selected.orderType==='REMOTE'&&selected.deliveryMode==='PICKUP'){
    try{selected=(await api('/api/orders/'+encodeURIComponent(id))).order;}catch(e){return toast(e.message);}
  }
  const pickup=app.features?.pickupStaging&&selected?.id===id&&selected.orderType==='REMOTE'&&selected.deliveryMode==='PICKUP'&&(selected.pickupWorkflow===1||selected.visit?.status==='PICKUP_PRESENT'||!selected.warehouseCompletedAt);
  const hasGoods=items.some(i=>!i.outOfStock&&i.deliveredKg>0);
  if(allUnavailableOnly&&hasGoods)return toast('همه اقلام باید ناموجود باشند.');
  if(!hasGoods&&!allUnavailableOnly)return toast('ابتدا عدم موجودی همه اقلام را ذخیره کنید، سپس «لغو به علت عدم موجودی» را بزنید.');
  if(pickup&&hasGoods&&selected.visit?.status!=='PICKUP_PRESENT')return toast('ابتدا نگهبانی ورود تحویل‌گیرنده را برای این سفارش ثبت کند.');
  if(!hasGoods&&!confirm('همه اقلام ناموجودند. سفارش بدون ثبت تحویل یا تسویه برای تعیین تکلیف به فروش برگردد؟'))return;
  if(hasGoods&&pickup&&!confirm(`آیا کالا را واقعاً به ${selected.visit.recipient?.name||'تحویل‌گیرنده ثبت‌شده'} (${selected.visit.recipient?.phone||'—'}) داده‌اید؟ پس از ثبت، سند برای امضای دستی چاپ می‌شود.`))return;
  if(hasGoods&&!pickup&&!confirm(selected?.deliveryMode==='DELIVERY'?'ارسال به معنی تحویل فیزیکی به راننده پخش است. کالا را تحویل داده‌اید؟ سند برای امضای راننده چاپ می‌شود.':'ارسال به معنی تحویل فیزیکی کالا به مشتری یا تحویل‌گیرنده است. تأیید می‌کنید؟ سند برای امضا چاپ می‌شود.'))return;
  try{if(pickup&&selected.visit?.status==='PICKUP_PRESENT')result=await api('/api/pickup/'+encodeURIComponent(id)+'/handover',{method:'POST',body:JSON.stringify({items,draftRevision,...seals,documentNote:whDocumentNoteRead().documentNote,physicalHandoverConfirmed:hasGoods})});else result=await api('/api/orders/'+id+'/warehouse',{method:'POST',body:JSON.stringify({items,draftRevision,...seals,documentNote:whDocumentNoteRead().documentNote,physicalHandoverConfirmed:hasGoods})});}
  catch(e){toast(e.message);return;}
  if(result.allUnavailable){toast('همه اقلام ناموجود است؛ سفارش بدون تحویل برای تعیین تکلیف به فروش برگشت.');if(app.page==='warehouse')wh38Shell('preparing');void refreshIndicators();return;}
  if(pickup){try{whPrintDocument(result.handover.document,0,merge,printOptions);}catch(e){toast('تحویل ثبت شد؛ چاپ را از بخش تحویل‌شده تکرار کنید.');}if(app.page==='warehouse'){toast('تحویل واقعی ثبت شد؛ سند را چاپ و امضای دستی تحویل‌گیرنده را دریافت کنید.');wh38Shell('preparing');void refreshIndicators();}return;}
  if(app.page!=='warehouse')return;
  void refreshIndicators();
  if(!items.some(i=>!i.outOfStock&&i.deliveredKg>0)){toast('عدم موجودی ثبت و برای فروش ارسال شد؛ کالایی تحویل نشده است.');wh38Shell('preparing');return;}
  app.sub.warehouse='delivered';renderNav();wh38Shell('delivered');
  try{const doc=result.handover?.document||(await api('/api/warehouse/delivered/'+encodeURIComponent(id))).order;whPrintDocument(doc,0,merge,printOptions);toast('تحویل فیزیکی ثبت شد؛ سند را چاپ و امضای تحویل‌گیرنده را دریافت کنید.');}catch(e){toast('تحویل ثبت شد؛ چاپ را از بخش تحویل‌شده تکرار کنید: '+e.message);}


}
/* ---------------- v37.4.0 — سفارش فروشگاه: برگهٔ دو سرویس ارسال انبار ---------------- */
const SR38_STATUS_LABEL={AWAITING_R1:'در انتظار سرویس اول',IN_SHIPPING:'وزن ذخیره‌شده',MOVED_R2:'در انتظار سرویس دوم',COMPLETED:'تکمیل‌شده',CLOSED_SHORT:'بسته با کسری'};
