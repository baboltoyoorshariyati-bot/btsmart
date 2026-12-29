/* ================================================================
   v38 UI LAYER — بازطراحی رابط کاربری (قدم اول: شل + کارتابل فروش)
   این فایل بعد از app.js بارگذاری می‌شود و رندررهای کارتابل فروش را
   با طراحی جدید جایگزین می‌کند. همه‌ی شناسه‌ها و data-actionهایی که
   منطق برنامه به آن‌ها وابسته است، حفظ شده‌اند.
   ================================================================ */
window.BT_UI_BUILD='37.7.4';

/* ---------- کمکی ---------- */
/* fallback plateViewHtml for ui2 — will be overridden by app.js if loaded */
if(typeof plateViewHtml === 'undefined'){
  function plateViewHtml(value, fallback='—', compact=false){
    const raw=String(value||'').trim();
    if(!raw) return `<span style="color:var(--muted);font-size:12px;font-weight:700">${typeof esc==='function'?esc(fallback):fallback}</span>`;
    let a='',letter='',c='',prov='';
    try{
      if(typeof parsePlate==='function'){ const pr=parsePlate(raw); a=pr.a||''; letter=pr.letter||''; c=pr.c||''; prov=pr.province||''; }
      else throw new Error('no parse');
    } catch(e){
      const m=raw.match(/(\d{1,2})\s*([^\d\s\-\.]+)?\s*(\d{1,3})?\s*[-\s]*\s*(\d{1,2})?/);
      if(m){ a=m[1]||''; letter=m[2]||''; c=m[3]||''; prov=m[4]||''; } else { a=raw; }
    }
    const escFn = typeof esc==='function' ? esc : (v=>String(v||''));
    const cls = compact ? 'iran-plate is-readonly is-compact' : 'iran-plate is-readonly';
    return `<div class="${cls}" style="display:inline-grid;vertical-align:middle" dir="ltr"><div class="blue-strip"><span>IR<br>ایران</span></div><div class="plate-part"><span>${escFn(a)}</span></div><div class="plate-part"><span>${escFn(letter)}</span></div><div class="plate-part"><span>${escFn(c)}</span></div><div class="plate-part plate-code"><span>${escFn(prov)}</span></div></div>`;
  }
}

function sdEmpty(name, title, subtitle){
  return `<div class="sd-empty"><div>${icon(name,26)}</div><strong>${esc(title)}</strong><span>${esc(subtitle||'')}</div>`;
}
function sdStatusAccent(status){
  return ({WAREHOUSE_PENDING:'is-orange',WAREHOUSE_PREPARING:'is-purple',RETURNED_TO_SALES:'is-red',ORDERED:'is-blue',SETTLEMENT_PENDING:'is-blue',SETTLED:'is-green',EXITED:'is-green',SCHEDULED_REMOTE:'is-purple',STORE_PENDING_SALES:'is-orange'})[status]||'is-gray';
}
function sdTypeBadge(o){
  if(o?.orderType==='ONSITE') return '<span class="sd-type onsite">حضوری</span>';
  if(o?.orderType==='STORE') return `<span class="sd-type store">${o.storeOrderKind==='PARTIAL'?'سفارش جزئی فروشگاه':'سفارش روزانه فروشگاه'}</span>`;
  return '<span class="sd-type phone">تلفنی</span>';
}

/* جایگزین‌های سبک‌تر برای عنوان/خالی/نوع سفارش */
function salesEmptyV25(name,title,subtitle){ return sdEmpty(name,title,subtitle); }
function salesKindBadge(o){ return sdTypeBadge(o); }
function salesSectionTitle(kicker,title,subtitle,count=''){
  return `<div class="sd-head"><div class="sd-head-main"><h2>${esc(title)}</h2><p>${esc(subtitle||'')}</p></div>${count!==''?`<div class="sd-count"><strong>${qty(count)}</strong><span>مورد</span></div>`:''}</div>`;
}

/* ---------- نوار کناری ---------- */
/* renderNav is centralized in app.js; do not override the role-specific cartable sidebar here. */

/* ---------- نوار تب‌های هفت‌گانه فروش ---------- */
function renderSalesTabsV29(tab){
  const counts=Object.fromEntries(SALES_TABS_V29.map(id=>[id,navUnread('sales',id)]));
  return `<nav class="sd-tabs sd-sales-tabs" aria-label="هفت بخش کارتابل فروش">${SALES_TABS_V29.map((id,i)=>{
    const [label,sub,ico]=SALES_LABELS_V29[id],count=counts[id];
    return `<button type="button" class="sd-tab ${tab===id?'active':''}" data-sales-tab="${id}"><span class="sd-tab-index">${fa(String(i+1).padStart(2,'0'))}</span><span class="sd-tab-ico">${icon(ico,19)}</span><span class="sd-tab-copy"><strong>${esc(label)}</strong><small>${esc(sub)}</small></span><b class="sd-tab-count ${count>0?'show':''}" data-sales-count="${id}">${count>0?qty(count):''}</b></button>`;
  }).join('')}</nav>`;
}

/* ---------- تب ۱: حضوری ---------- */
function renderSalesOnsiteV25(visits){
  return `<section class="sd-pane">
    <section class="sd-panel">
      <div class="sd-head"><div class="sd-head-main"><span class="sd-head-ico">${icon('gate',20)}</span><div><h2>مشتریان حضوری</h2><p>فقط مراجعانی که نگهبانی ثبت کرده و در صف فروش قرار دارند. برای ثبت سفارش، مشتری را انتخاب کنید.</p></div></div><div class="sd-count"><strong>${qty(visits.length)}</strong><span>در صف</span></div></div>
      <label class="sd-search">${icon('search',18)}<input id="salesSearchV25" placeholder="جستجوی نام، شماره تماس یا پلاک..."></label>
      <div id="salesOnsiteListV25" class="sd-queue">${salesOnsiteRowsV25(visits)}</div>
    </section>
  </section>`;
}
function salesOnsiteRowsV25(visits){
  const rows=visits.map(v=>`<tr data-onsite-visit="${esc(v.id)}">
    <td data-label="نام مشتری"><span class="bt-cell-main">${esc(v.customer?.name||'—')}</span></td>
    <td data-label="نوع خودرو">${esc(v.vehicleType||v.customer?.vehicleType||'—')}</td>
    <td data-label="روز کاری ورود" title="زمان واقعی ورود: ${esc(formatDateTime24(v.createdAt))}">${v.createdBusinessDay?esc(dateLabel(v.createdBusinessDay)):'نامشخص'}</td>
    <td data-label="عملیات" class="bt-col-actions"><button type="button" class="btn btn-primary btn-sm" data-action="open-order" data-id="${esc(v.id)}">ثبت سفارش ${icon('arrow',14)}</button> <button type="button" class="btn btn-secondary btn-sm" data-action="cancel-onsite" data-id="${esc(v.id)}">لغو مراجعه</button></td>
  </tr>`).join('');
  return `<div class="bt-table-wrap"><table class="bt-table sd-queue-table"><thead><tr><th>نام مشتری</th><th>نوع خودرو</th><th>روز کاری ورود</th><th>عملیات</th></tr></thead><tbody>${rows||`<tr><td colspan="4">${sdEmpty('user','صف حضوری خالی است','با ثبت مراجعه جدید در نگهبانی، مشتری در این فهرست قرار می‌گیرد.')}</td></tr>`}</tbody></table></div>`;
}

/* ---------- صفحه ثبت سفارش حضوری ---------- */
async function openOrder(visitId){
  const notices=captureEntityNotices('visit',visitId);
  try{
    const visits=(await api('/api/visits?id='+encodeURIComponent(visitId))).visits||[]; const v=visits.find(x=>x.id===visitId && x.status==='WAITING_SALES'); if(!v)return;
    app.orderDraft=[defaultOrderLine()];
    $('#content').innerHTML=renderSalesTabsV29('onsite')+`<div class="v29-sales-shell">
      <div class="sd-oe-banner">
        <div class="sd-oe-banner-right">
          <button class="btn btn-secondary" data-action="back-order-intake">${icon('arrow',15)} بازگشت</button>
          <div><h2>ثبت سفارش مشتری حضوری</h2><p>اقلام را با کد سریع یا نام محصول انتخاب کنید؛ پس از ثبت، سفارش مستقیم به انبار می‌رود.</p></div>
        </div>
        <div class="sd-oe-banner-actions"><div class="sd-stepper"><span class="done">۱ مشتری</span><i></i><span class="active">۲ سفارش</span><i></i><span>۳ انبار</span></div><span class="badge orange">در انتظار ثبت سفارش</span><button class="btn btn-primary btn-lg" data-action="submit-order" data-id="${visitId}">${icon('send',17)} ثبت و ارسال به انبار</button></div>
      </div>
      <div class="sd-oe-customer">
        <div class="onsite-customer-scroll" role="region" aria-label="مشخصات مشتری و روش تحویل" tabindex="0">
          <div class="onsite-customer-facts">
            <div><span>نام مشتری:</span><strong>${esc(v.customer?.name||'—')}</strong></div>
            <div><span>شماره تماس:</span><strong dir="auto">${esc(v.customer?.phone||'—')}</strong></div>
            <div><span>پلاک:</span>${plateViewHtml(v.customer?.plate, 'بدون پلاک', true)}</div>
            <div><span>زمان ورود:</span><strong>${esc(formatDateTime24(v.createdAt))}</strong></div>
            ${app.features?.experimentalTransport?`<div class="sd-onsite-delivery" title="سفارش بیعانه‌دار فقط تحویل در انبار است.">${deliveryModeInputHtml('onsite')}</div>`:''}
          </div>
        </div>
      </div>
      <div class="sd-oe-layout">
        <section class="sd-panel">
          <div class="sd-lines-head"><div><h3>اقلام سفارش</h3><p>محصول را با نام یا کد سریع دو رقمی انتخاب کنید؛ توضیحات هر ردیف جداگانه ثبت می‌شود.</p></div><span class="sd-chip">کیلوگرم / بسته / عدد / کارتن</span></div>
          <div class="sd-lines-body"><div id="orderLines" class="sd-lines"></div>
            <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;margin-top:8px;flex-wrap:wrap"><button class="btn btn-secondary" data-action="add-line">${icon('plus',16)} افزودن ردیف محصول</button><span style="font-size:11.5px;color:var(--muted)">برای حذف هر ردیف از آیکن سطل استفاده کنید.</span></div>
          </div>
        </section>
        
      </div>
    </div>`;
    renderOrderLines(); updateOrderDraftSummary();finishEntityNotices(notices);return true;
  }catch(e){toast(e.message);return false;}
}
function renderOrderLines(){
  const box=$('#orderLines'); if(!box)return;
  box.innerHTML=renderDraftLinesTable((app.orderDraft||[]).map((x,i)=>renderDraftLine(x,i,'onsite')));
  $$('#orderLines [data-product-search]').forEach(inp=>inp.addEventListener('input',()=>productSearch(inp.dataset.productSearch,inp.value)));
  $$('#orderLines [data-qty]').forEach(inp=>inp.addEventListener('input',()=>{app.orderDraft[Number(inp.dataset.qty)].requestedQty=inp.value;updateOrderDraftSummary()}));
  $$('#orderLines [data-unit]').forEach(sel=>sel.addEventListener('change',()=>{app.orderDraft[Number(sel.dataset.unit)].requestedUnit=sel.value;updateOrderDraftSummary()}));
  $$('#orderLines [data-description]').forEach(inp=>inp.addEventListener('input',()=>{app.orderDraft[Number(inp.dataset.description)].description=inp.value;}));
}
function updateOrderDraftSummary(){
  const box=$('#orderDraftSummary');if(!box)return;
  const valid=(app.orderDraft||[]).filter(x=>x.productId&&n(x.requestedQty)>0);
  const total=valid.reduce((s,x)=>s+n(x.requestedQty),0);
  box.innerHTML=`<div style="margin-top:10px"><div class="sd-summary-stat"><span>قلم معتبر</span><strong>${qty(valid.length)}</strong></div><div class="sd-summary-stat"><span>مجموع مقدار</span><strong>${qty(total)}</strong></div>
  <div class="sd-summary-list">${valid.map(x=>`<div><span><span class="code-pill">${esc(x.quickCode||'')}</span>${esc(x.productLabel||'')}</span><b>${qty(x.requestedQty)} ${esc(x.requestedUnit||'')}</b></div>`).join('')||'<div class="empty" style="padding:16px 8px;font-size:12px">هنوز قلم معتبری ثبت نشده است.</div>'}</div></div>`;
}

/* جدول مستقل اقلام قابل ویرایش در تمام فرم‌های سفارش. */
function renderDraftLinesTable(rows){
  return `<div class="bt-table-wrap draft-lines-wrap"><table class="bt-table draft-lines-table"><caption class="bt-caption">اقلام سفارش</caption><thead><tr>${['ردیف','محصول','مقدار','واحد','توضیحات','عملیات'].map(x=>`<th scope="col">${x}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>`;
}
function renderDraftLine(x,i,prefix){
  const idx=String(i), onsite=prefix==='onsite';
  const key=onsite?idx:`${prefix}-${idx}`;
  const draftKey=({remote:'remoteDraft',phone:'phoneDraft',future:'futureDraft',store:'storeDraft',storeedit:'storeEditDraft',sales:'orderDraft',onsite:'orderDraft'})[prefix]||'orderDraft';
  const units=['کیلوگرم','بسته','عدد','کارتن'];
  return `<tr data-line="${idx}">
    <td data-label="ردیف"><span class="sd-line-no">${fa(String(i+1).padStart(2,'0'))}</span></td>
    <td data-label="محصول"><div class="sd-line-cell cell-product draft-product">
      <div class="input-shell"><span>${icon('search',14)}</span><input ${onsite?'data-product-search':'data-op-product-search'}="${key}" value="${esc(x.productLabel||'')}" placeholder="محصول (نام/کد سریع)" autocomplete="off" aria-label="محصول ردیف ${fa(String(i+1))}"></div>
      <div class="product-suggest" ${onsite?'data-suggest-for':'data-op-suggest'}="${key}"></div>
      ${!['onsite','phone','remote','future','store','storeedit'].includes(prefix)?(x.productId?`<span class="sd-picked-inline" title="انتخاب شد">${icon('check',11)}<span class="code-pill">${esc(x.quickCode||'')}</span></span>`:(prefix!=='store'?'<span class="draft-not-picked">هنوز محصولی انتخاب نشده</span>':'')):''}
    </div></td>
    <td data-label="مقدار"><div class="sd-line-cell cell-qty"><div class="input-shell"><input ${onsite?'data-qty':'data-op-qty'}="${key}" inputmode="decimal" required aria-required="true" value="${esc(x.requestedQty||'')}" placeholder="مقدار الزامی" aria-label="مقدار ردیف ${fa(String(i+1))}"></div></div></td>
    <td data-label="واحد"><div class="sd-line-cell cell-unit"><div class="input-shell"><select ${onsite?'data-unit':'data-op-unit'}="${key}" aria-label="واحد ردیف ${fa(String(i+1))}">${units.map(u=>`<option ${x.requestedUnit===u?'selected':''}>${u}</option>`).join('')}</select></div></div></td>
    <td data-label="توضیحات"><div class="sd-line-cell cell-desc"><div class="input-shell"><input type="text" ${onsite?'data-description':'data-op-desc'}="${key}" value="${esc(x.description||'')}" maxlength="500" placeholder="توضیح (اختیاری)" aria-label="توضیح ردیف ${fa(String(i+1))}"></div></div></td>
    <td data-label="عملیات"><button type="button" class="sd-line-del" data-action="${onsite?'remove-line':'op-remove-line'}" ${onsite?'':`data-prefix="${prefix}" data-draft-key="${draftKey}"`} data-index="${idx}" title="حذف ردیف" aria-label="حذف ردیف">${icon('trash',15)}</button></td>
  </tr>`;
}
function renderProductPickerLine(x,i,prefix='sales'){return renderDraftLine(x,i,prefix);}
function renderFutureLineRow(x,i){ return renderProductPickerLine(x,i,'future'); }

/* ---------- تب ۲: غیرحضوری ---------- */
function sdStoreCard(o){
  return `<article class="sd-store-card">
    <div class="sd-store-top">
      <div><div class="sd-chips"><span class="order-code">${esc(fa(o.orderNo||'—'))}</span>${sdTypeBadge(o)}</div>
        <h3>${esc(o.storeName||'فروشگاه')}</h3><p></p></div>
      <span class="badge orange">در انتظار تأیید</span>
    </div>
    <div class="sd-store-items">${activeItemsOf(o).map((it,k)=>`<div><span class="sd-row-no">${fa(String(k+1))}</span><span>${esc(it.product?.name||'—')}</span><b>${qty(it.requestedQty)} ${esc(it.requestedUnit||'')}</b></div>`).join('')||'<div class="empty" style="padding:14px">قلمی در این سفارش ثبت نشده است.</div>'}</div>
    <div class="sd-store-meta"><span><b>ثبت سفارش:</b> ${formatDateTime24(o.createdAt)}</span><span><b>یادداشت:</b> ${esc(o.notes||'بدون یادداشت')}</div>
    <div class="sd-store-foot"><div class="toolbar"><button class="btn btn-secondary btn-sm" data-action="store-order-details-v25" data-id="${o.id}">${icon('eye',14)} جزئیات</button><button class="btn btn-secondary btn-sm" data-action="sales-edit-store-order" data-id="${o.id}">${icon('edit',14)} ویرایش سفارش</button><button class="btn btn-primary btn-sm" data-action="store-approve-v25" data-id="${o.id}">${icon('calendar',14)} تأیید و تعیین زمان</button></div></div>
  </article>`;
}
function remotePhoneQueueRowsV40(orders){
  const queue=(Array.isArray(orders)?orders:[]).filter(o=>o&&o.orderType==='REMOTE'&&['WAREHOUSE_PENDING','WAREHOUSE_PREPARING','RETURNED_TO_SALES','SETTLEMENT_PENDING'].includes(o.status)&&!(o.transportWorkflow===1&&o.deliveryMode==='DELIVERY'&&['PREPARED','CLOSED'].includes(o.transportInvoice?.status))&&!['DELIVERED','SALES_FINALIZED','CLOSED'].includes(o.dispatch?.status));
  const rows=queue.map(o=>{const editReason=remoteEditReason(o),cancelReason=remoteCancelReason(o);return `<tr data-order="${esc(o.id)}">
    <td data-label="نام مشتری"><span class="bt-cell-main">${esc(storeAwareOrderName(o)||'—')}</span><span class="bt-cell-sub">${esc(storeAwareOrderPhone(o)||'—')}</span></td>
    <td data-label="شماره سفارش"><bdi>${esc(fa(o.orderNo||'—'))}</bdi></td>
    <td data-label="تاریخ" title="تاریخ ثبت سفارش: ${esc(formatDateTime24(o.createdAt))}">${o.scheduledBusinessDay?esc(dateLabel(o.scheduledBusinessDay)):'تعیین نشده'}</td>
    <td data-label="وضعیت">${badge(o.status)}</td>
    <td data-label="اقلام">${qty(activeItemsOf(o).length)} قلم</td>
    <td data-label="عملیات" class="bt-col-actions"><div class="bt-actions phone-queue-actions"><button class="btn btn-secondary btn-sm" data-action="order-details" data-id="${esc(o.id)}">${icon('eye',14)} جزئیات سفارش</button><button type="button" class="btn btn-secondary btn-sm" data-action="future-edit" data-id="${esc(o.id)}"${orderActionAttributes(editReason)}>ویرایش سفارش</button><button type="button" class="btn btn-ghost btn-sm danger-text" data-action="future-cancel" data-id="${esc(o.id)}"${orderActionAttributes(cancelReason)}>لغو سفارش</button></div></td>
  </tr>`;}).join('');
  const empty=`<tr><td colspan="6">${salesEmptyV25('phone','سفارش تلفنی فعالی در روند نیست','پس از ثبت سفارش غیرحضوری، اینجا قابل پیگیری است.')}</td></tr>`;
  return {queue,html:`<div class="bt-table-wrap"><table class="bt-table phone-queue-table"><caption class="bt-caption">سفارش‌های تلفنی در روند</caption><thead><tr><th scope="col">نام مشتری</th><th scope="col">شماره سفارش</th><th scope="col">تاریخ</th><th scope="col">وضعیت</th><th scope="col">اقلام</th><th scope="col">عملیات</th></tr></thead><tbody>${rows||empty}</tbody></table></div>`};
}
function renderSalesRemoteV32(orders){
  const all=Array.isArray(orders)?orders:[];
  const {queue,html:queueHtml}=remotePhoneQueueRowsV40(all);
  const phoneQueue=queue;
  return `<section class="sales-pane-v25 sales-pane-v40" data-sales-pane="remote"><div class="sales-panel-v25 telephone-form-v25">
    <div class="sales-section-title-v25 phone-form-title"><h2>ثبت سفارش غیرحضوری</h2></div>
    <form id="phoneOrderFormV25" class="sales-form-v25 sales-form-v40">
      ${salesCustomerPickerHtml('phone')}
      <div class="sales-customer-grid-v25 sales-remote-customer-grid-v40">
        <div class="field contact-field-v41"><label for="phoneCustomerName">نام مشتری</label><div class="input-shell"><span>${icon('user',18)}</span><input id="phoneCustomerName" name="name" required placeholder="نام و نام خانوادگی"></div></div>
        <div class="field contact-field-v41"><label for="phoneCustomerPhone">شماره تماس</label><div class="input-shell"><span>${icon('phone',18)}</span><input id="phoneCustomerPhone" name="phone" required inputmode="tel" placeholder="۰۹۱۲ ..."></div></div>
        ${app.features?.experimentalTransport?deliveryModeInputHtml('phone'):''}
        <div class="field sales-remote-place-v40" data-sales-dispatch-place><label for="phoneDispatchPlace">محل ارسال</label><div class="input-shell"><span>${icon('truck',18)}</span><input id="phoneDispatchPlace" name="dispatchPlace" placeholder="مقصد یا آدرس ارسال"></div></div>

      </div>
      <div class="sales-items-head-v25"><div><span class="eyebrow">ORDER LINES</span><h3>اقلام سفارش</h3><p>با کلیدهای جهت‌دار محصول را انتخاب کنید؛ Enter از مقدار و واحد به توضیح می‌رود و در پایان ردیف، قلم بعدی را باز می‌کند. Insert نیز ردیف جدید می‌افزاید؛ ارسال فقط با دکمهٔ ثبت انجام می‌شود.</p></div></div>
      <div id="phone-lines" class="op-lines"></div>
      <div class="sales-lines-add-v41"><button type="button" class="btn btn-secondary" data-action="phone-add-line">${icon('plus',18)} افزودن ردیف محصول</button></div>
      <div class="sd-note-box sales-phone-notes-v40"><div class="sd-note-head"><span>${icon('info',17)}</span><div><strong>یادداشت تکمیلی</strong><small>هماهنگی مشتری، بسته‌بندی یا نکته‌ای که لازم است فروش و انبار بدانند.</small></div></div><textarea aria-label="یادداشت تکمیلی سفارش" name="notes" maxlength="1000" rows="4" placeholder="توضیحات سفارش را اینجا وارد کنید..."></textarea><div class="sd-note-foot"><span>حداکثر ۱۰۰۰ نویسه</span><span>متن برای واحد فروش و انبار ذخیره می‌شود.</span></div></div>
      ${depositEntryHtml()}
      <div class="sales-form-bottom-v25"><span class="form-helper-v32">واحدهای مجاز: کیلوگرم، بسته، عدد، کارتن</span><button type="submit" class="btn btn-primary btn-lg">${icon('send',18)} ثبت و ارسال به انبار</button></div>
    </form>
  </div><section class="sales-panel-v25 phone-queue-panel-v40"><div class="sales-section-title-v25"><div><span class="eyebrow">REMOTE ORDERS</span><h2>سفارش‌های تلفنی در روند</h2><p>فقط سفارش‌های غیرحضوری؛ برای ریز اقلام و گردش انبار، جزئیات را باز کنید.</p></div><div class="sales-section-count"><strong>${qty(phoneQueue.length)}</strong><span>سفارش</span></div></div><div class="phone-queue-list-v40">${queueHtml}</div></section></section>`;
}
function sdStoreInvoiceChips(o){
  const pays=Array.isArray(o.payments)?o.payments:[];
  if(!pays.length) return '';
  return `<div class="sd-store-invoices">${pays.slice().sort((a,b)=>(a.deliveryRun||0)-(b.deliveryRun||0)).map(p=>{
    const netKg=(p.priceLines||[]).reduce((sum,l)=>sum+Number(l.deliveredKg||0),0);
    const run=p.deliveryRun?` · سرویس ${p.deliveryRun===2?'دوم':'اول'}`:'';
    return `<span class="sd-store-invoice-chip" title="سند تحویل (بدون مبلغ)">${icon('receipt',12)} سند <b>${esc(fa(p.invoiceNumber||'—'))}</b>${run} · <b>${qty(netKg)}</b> کیلوگرم${p.verifiedAt?` · ${esc(formatDateTime24(p.verifiedAt))}`:''}<button class="btn chip-btn" type="button" data-action="invoice" data-id="${esc(o.id)}"${p.deliveryRun?` data-run="${p.deliveryRun}"`:''}>${icon('eye',11)} نمایش</button><button class="btn chip-btn" type="button" data-action="print-invoice" data-id="${esc(o.id)}"${p.deliveryRun?` data-run="${p.deliveryRun}"`:''}>${icon('receipt',11)} چاپ</button></span>`;
  }).join('')}</div>`;
}
function sdStoreTotalsLine(o){
  const items=activeItemsOf(o);
  const requested=items.reduce((sum,i)=>sum+n(i.requestedQty),0);
  const delivered=items.reduce((sum,i)=>sum+n(i.deliveredKg||0),0);
  return `<span>${qty(items.length)} قلم</span><span>درخواستی <b>${qty(requested)} کیلوگرم</b></span>${delivered>0?`<span>تحویلی <b>${qty(delivered)} کیلوگرم</b></span>`:''}`;
}
function storeReceiptEntries(o){
  const ds=[...(o.dispatchRuns||o.dispatches||[]),...(o.dispatch?[o.dispatch]:[])];
  return ds.filter(d=>d&&['DELIVERED','SALES_FINALIZED','CLOSED'].includes(d.status)).map(d=>{const confirmedAt=d.storeReceiptConfirmedAt||(!d.run?o.storeReceiptConfirmedAt:null);return {run:Number(d.run)||0,confirmed:!!confirmedAt,confirmedAt};}).filter((d,i,a)=>a.findIndex(x=>x.run===d.run)===i);
}
function storeReceiptSummary(o){const rows=storeReceiptEntries(o);if(!rows.length)return '';return `<div class="store-receipt-summary">${rows.map(d=>`<span class="badge ${d.confirmed?'green':'orange'}">${d.run?`سرویس ${d.run===2?'دوم':'اول'}: `:''}${d.confirmed?`دریافت فروشگاه تأیید شد · ${esc(formatDateTime24(d.confirmedAt))}`:'منتظر تأیید دریافت فروشگاه'}</span>`).join('')}</div>`;}
function storeReturnPrintButton(o){return o?.hasReturnedGoods?`<button type="button" class="btn btn-secondary btn-sm" data-action="print-store-return" data-id="${esc(o.id)}">${icon('receipt',14)} چاپ مرجوعی</button>`:'';}
// Addition reviews use the same order-table and details pattern in both roles.
// Fetch again on opening so another workstation's decision is not shown as current.
async function openStoreAdditionReview(id,requestId,role){
 const status=role==='warehouse'?'PENDING_WAREHOUSE':'PENDING_SALES';
 try{
  const o=(await api('/api/orders/'+encodeURIComponent(id))).order;
  const request=(o.storeAdditionRequests||[]).find(r=>r.id===requestId&&r.status===status);
  if(!request){toast('این درخواست دیگر در انتظار بررسی نیست.');return false;}
  const identity=o.storeOrderKind!=='PARTIAL'?'سفارش کلی':o.storePurpose==='STOCK'?'تأمین تکمیلی فروشگاه':`مشتری: ${o.customer?.name||'—'}`;
  const lines=(rows,added)=>rows.map((i,k)=>`<tr><td data-label="ردیف">${fa(k+1)}</td><td data-label="محصول">${esc((added?i.productName:i.product?.name)||'—')}</td><td data-label="مقدار">${qty(i.requestedQty)}</td><td data-label="واحد">${esc(i.requestedUnit||'')}</td><td data-label="توضیحات">${esc(i.description||'—')}</td></tr>`).join('');
  const table=(rows,added)=>`<div class="bt-table-wrap"><table class="bt-table store-addition-detail-table"><thead><tr><th>ردیف</th><th>محصول</th><th>مقدار</th><th>واحد</th><th>توضیحات</th></tr></thead><tbody>${lines(rows,added)}</tbody></table></div>`;
  openModal('جزئیات درخواست افزودن کالا',`<div class="store-addition-review"><div class="whd35-head"><div class="whd35-title"><h2>${esc(o.storeName||'فروشگاه')}</h2><span>${esc(identity)}</span></div><span class="badge orange">${role==='warehouse'?'در انتظار تأیید انبار':'در انتظار تأیید فروش'}</span></div><div class="whd35-meta"><span>شماره سفارش <b>${esc(fa(o.orderNo||'—'))}</b></span><span>تاریخ درخواست <b>${esc(formatDateTime24(request.requestedAt))}</b></span>${o.dispatchPlace?`<span>محل ارسال <b>${esc(o.dispatchPlace)}</b></span>`:''}</div><p>درخواست زیر به همین سفارش مربوط است و تا تأیید انبار به اقلام سفارش اضافه نمی‌شود.</p><h3>کالاهای درخواستی جدید</h3>${table(request.items||[],true)}<h3>اقلام فعلی سفارش</h3>${table(activeItemsOf(o),false)}<div class="modal-actions"><button type="button" class="btn btn-secondary" data-action="close-modal">بستن</button><button type="button" class="btn btn-secondary" data-addition-decision="REJECT">رد درخواست</button><button type="button" class="btn btn-primary" data-addition-decision="APPROVE">${role==='warehouse'?'تأیید و افزودن به سفارش':'تأیید و ارسال به انبار'}</button></div></div>`);
  const review=$('#modal .store-addition-review');
  review.querySelectorAll('[data-addition-decision]').forEach(button=>button.addEventListener('click',async()=>{
   const decision=button.dataset.additionDecision;
   if(!confirm(decision==='APPROVE'?(role==='warehouse'?'کالاها به همین سفارش اضافه شوند؟':'درخواست افزودن کالا تأیید و به انبار ارسال شود؟'):'درخواست افزودن کالا رد شود؟'))return;
   const buttons=[...review.querySelectorAll('[data-addition-decision]')];buttons.forEach(b=>b.disabled=true);
   try{
    await api(`/api/${role==='warehouse'?'warehouse':'sales'}/store-orders/${encodeURIComponent(id)}/additions/review`,{method:'POST',body:JSON.stringify({requestId,decision})});
    closeModal();toast('نتیجه بررسی ثبت شد.');await refreshIndicators();
    if(role==='warehouse'&&app.page==='warehouse'&&app.wh38.phase==='stores')await wh38Paint('stores');
    if(role==='sales'&&app.page==='sales'&&app.sub.sales==='stores'){await fetchSalesCache(true);await renderSales('stores');}
   }catch(e){buttons.forEach(b=>b.disabled=false);toast(e.message);}
  }));
  return true;
 }catch(e){toast(e.message);return false;}
}
// A review belongs to one physically handed-over service, not the entire
// order. Warehouse work and another unreviewed service can remain in progress.
function salesStoreReviewedRuns(o){
 if(o?.transportWorkflow!==1)return [];
 return (o.storeOrderKind==='PARTIAL'?[1]:[1,2]).filter(run=>o.transportHandovers?.[String(run)]&&o.transportStoreReviews?.[String(run)]);
}
function salesStoreStillProcessing(o){
 if(!['WAREHOUSE_PENDING','WAREHOUSE_PREPARING','RETURNED_TO_SALES'].includes(o.status))return false;
 if(o.status!=='WAREHOUSE_PREPARING'||!o.storeRunOps?.finalizedAt)return true;
 const reviewed=salesStoreReviewedRuns(o);
 if(!reviewed.length)return true;
 return (o.storeOrderKind==='PARTIAL'?[1]:[1,2]).some(run=>o.transportHandovers?.[String(run)]&&!reviewed.includes(run));
}
function salesStoreReviewedStatus(o,run){
 const trip=o.transportStoreTrips?.[String(run)];
 if(trip?.storeReceiptConfirmedAt)return 'دریافت فروشگاه تأیید شد';
 if(trip?.departedAt||trip?.status==='IN_TRANSIT')return 'خروج ثبت شد؛ در حال ارسال';
 return 'تأیید فروش؛ منتظر خروج نگهبانی';
}
// The order's warehouse status can remain WAREHOUSE_PREPARING while a
// shipment is already at a later stage. Describe each actual shipment and
// label any remaining warehouse work separately rather than conflating them.
function salesStoreServiceStage(o,run){
 const key=String(run),trip=o.transportStoreTrips?.[key];
 if(trip?.storeReceiptConfirmedAt||['RECEIPT_CONFIRMED','CLOSED'].includes(trip?.status))return 'دریافت فروشگاه تأیید شد';
 if(trip?.departedAt||trip?.status==='IN_TRANSIT')return 'در حال ارسال به فروشگاه';
 const dispatch=[o.dispatch,...(o.dispatchRuns||[]),...(o.dispatches||[])].find(d=>d&&(Number(d.run)||0)===run);
 if(dispatch){
  if(dispatch.storeReceiptConfirmedAt||(!dispatch.run&&o.storeReceiptConfirmedAt))return 'دریافت فروشگاه تأیید شد';
  const stages={PENDING_ASSIGN:'در انتظار تعیین راننده',ASSIGNED:'راننده تعیین شد؛ منتظر اعلام خروج',DRIVER_EXIT_REPORTED:'منتظر تأیید خروج نگهبانی',IN_TRANSIT:'در حال ارسال به فروشگاه',DELIVERED:'تحویل راننده ثبت شد؛ منتظر تأیید فروش',SALES_FINALIZED:'منتظر تأیید دریافت فروشگاه',CLOSED:'منتظر تأیید دریافت فروشگاه'};
  if(stages[dispatch.status])return stages[dispatch.status];
 }
 if(o.transportStoreReviews?.[key]&&o.transportHandovers?.[key])return 'تأیید فروش؛ منتظر خروج نگهبانی';
 if(o.transportHandovers?.[key])return 'تحویل به راننده ثبت شد؛ منتظر بررسی فروش';
 const shipment=run===1?o.storeRunOps?.r1Shipment:run===2?o.storeRunOps?.r2Shipment:null;
 if(shipment)return o.transportWorkflow===1?'سند انبار ثبت شد؛ منتظر تحویل به راننده':'ارسال انبار ثبت شد؛ منتظر اقدام فروش';
 return null;
}
function salesStoreProgressHtml(o){
 const stages=[0,...(o.storeOrderKind==='PARTIAL'?[1]:[1,2])].map(run=>({run,label:salesStoreServiceStage(o,run)})).filter(x=>x.label);
 if(!stages.length)return badge(o.status);
 const terminal=['CLOSED','SETTLED','EXITED','OUT_OF_STOCK','CANCELLED'].includes(o.status);
 const orderStatus=terminal?badge(o.status):o.status==='RETURNED_TO_SALES'?'<span class="badge orange">باقی سفارش: برگشت به فروش</span>':o.status==='WAREHOUSE_PENDING'?'<span class="badge orange">باقی سفارش: در صف انبار</span>':o.status==='WAREHOUSE_PREPARING'&&!o.storeRunOps?.finalizedAt?'<span class="badge purple">باقی سفارش: در حال آماده‌سازی انبار</span>':'';
 return `<div class="sales-store-progress" data-sales-store-progress>${orderStatus}${stages.map(({run,label})=>`<span class="badge blue" data-store-progress-run="${run}">${run===0?'محموله قدیمی (بدون شماره سرویس)':o.storeOrderKind==='PARTIAL'?'محموله':`سرویس ${run===1?'اول':'دوم'}`}: ${esc(label)}</span>`).join('')}</div>`;
}
function renderSalesStoresV41(orders,deliveries={}){ // سفارش زمان‌بندی‌شده و سرویس‌های تأییدشده مستقل‌اند
  const all=(Array.isArray(orders)?orders:[]).filter(o=>o&&o.orderType==='STORE');
  const incoming=all.filter(o=>o.status==='STORE_PENDING_SALES').sort((a,b)=>String(a.createdAt||'').localeCompare(String(b.createdAt||'')));
  const scheduled=all.filter(o=>o.status==='SCHEDULED_REMOTE').sort((a,b)=>String(a.scheduledAt||a.createdAt||'').localeCompare(String(b.scheduledAt||b.createdAt||'')));
  // A physically handed-over service can be printed even before sales review.
  // Keep its pending review status explicit; printing must never approve it.
  const handedOver=all.filter(o=>o.transportWorkflow===1&&!['CLOSED','SETTLED','EXITED','OUT_OF_STOCK','CANCELLED'].includes(o.status)).flatMap(o=>(o.storeOrderKind==='PARTIAL'?[1]:[1,2]).filter(run=>o.transportHandovers?.[String(run)]).map(run=>({order:o,run,reviewed:!!o.transportStoreReviews?.[String(run)]}))).sort((a,b)=>String(b.order.transportStoreReviews?.[String(b.run)]?.at||b.order.transportHandovers?.[String(b.run)]?.at||'').localeCompare(String(a.order.transportStoreReviews?.[String(a.run)]?.at||a.order.transportHandovers?.[String(a.run)]?.at||'')));
  const approved=[...scheduled.map(order=>({order,run:null})),...handedOver];
  const processing=all.filter(salesStoreStillProcessing).sort((a,b)=>String(b.updatedAt||b.createdAt||'').localeCompare(String(a.updatedAt||a.createdAt||'')));
  const history=all.filter(o=>['CLOSED','SETTLED','EXITED','OUT_OF_STOCK','CANCELLED'].includes(o.status)||(o.payments||[]).length>0||storeReceiptEntries(o).some(d=>d.confirmed)).filter(o=>historyOrderMatches(o,app.salesStoreHistoryQ)).sort((a,b)=>String(b.updatedAt||b.createdAt||'').localeCompare(String(a.updatedAt||a.createdAt||'')));
  const card=(o,kind)=>{
    const storeSub=o.storeOrderKind==='PARTIAL'?'سفارش جزئی':'سفارش روزانه';
    const customerSub=o.storeOrderKind==='PARTIAL'&&o.storePurpose==='STOCK'?'تأمین تکمیلی فروشگاه':o.customer?.name?`مشتری: ${esc(o.customer?.name||'—')}`:'';
    const actions=`<button class="btn btn-secondary btn-sm" data-action="store-order-details-v25" data-id="${esc(o.id)}">${icon('eye',14)} ${kind==='history'?'نمایش سفارش':'جزئیات سفارش'}</button>${kind==='approved'?`<button class="btn btn-secondary btn-sm" data-action="store-quick-send-v40" data-id="${esc(o.id)}">${icon('send',14)} ارسال سریع به انبار</button>`:''}${kind==='history'?storeSalesDocumentButtons(o,true,false):''}${kind==='history'?storeReturnPrintButton(o):''}`;
    const reviewedRuns=kind==='processing'?salesStoreReviewedRuns(o):[];
    const notes=(reviewedRuns.length?`<small>باقی سفارش در جریان است؛ ${reviewedRuns.map(run=>o.storeOrderKind==='PARTIAL'?'محموله':`سرویس ${run===1?'اول':'دوم'}`).join(' و ')} در «تأیید شده» است.</small>`:'')+(kind==='processing'&&warehouseReturnNoteHtml(o)?warehouseReturnNoteHtml(o):'')+(kind==='processing'&&storeReceiptSummary(o)?storeReceiptSummary(o):'');
    return `<tr data-store-summary-id="${esc(o.id)}">
      <td data-label="فروشگاه"><span class="bt-cell-main">${esc(o.storeName||'فروشگاه')}</span><span class="bt-cell-sub">${storeSub}${customerSub?` · ${customerSub}`:''}</span></td>
      <td data-label="شماره سفارش">${esc(fa(o.orderNo||'—'))}</td>
      <td data-label="تاریخ"><span title="تاریخ ثبت سفارش: ${esc(formatDateTime24(o.createdAt))}">${o.scheduledBusinessDay?esc(dateLabel(o.scheduledBusinessDay)):'تعیین نشده'}</span></td>
      <td data-label="وضعیت">${salesStoreProgressHtml(o)}${kind==='history'?storeReceiptSummary(o):''}</td>
      ${kind==='processing'?'':`<td data-label="اقلام">${qty(activeItemsOf(o).length)} قلم</td>`}
      <td data-label="عملیات" class="bt-col-actions"><div class="store-action-buttons">${actions}</div>${notes?`<div class="bt-cell-notes">${notes}</div>`:''}</td>
    </tr>`;
  };
  const approvedCard=({order:o,run,reviewed})=>{
    if(!run)return card(o,'approved');
    const hand=o.transportHandovers?.[String(run)],count=hand?.document?.lines?.length||0;
    const service=o.storeOrderKind==='PARTIAL'?'محموله سفارش جزئی':`سرویس ${run===1?'اول':'دوم'}`;
    const correctionPending=storeSalesCorrectionPending(o,run);
    return `<tr data-store-summary-id="${esc(o.id)}" ${reviewed?'data-approved-run':'data-handover-run'}="${run}">
      <td data-label="فروشگاه"><span class="bt-cell-main">${esc(o.storeName||'فروشگاه')}</span><span class="bt-cell-sub">${esc(service)}</span></td>
      <td data-label="شماره سفارش">${esc(fa(o.orderNo||'—'))}</td>
      <td data-label="تاریخ"><span title="تاریخ ثبت سفارش: ${esc(formatDateTime24(o.createdAt))}">${o.scheduledBusinessDay?esc(dateLabel(o.scheduledBusinessDay)):'تعیین نشده'}</span></td>
      <td data-label="وضعیت"><span class="badge ${reviewed?'blue':'orange'}">${esc(reviewed?salesStoreReviewedStatus(o,run):'تحویل به راننده ثبت شد؛ منتظر بررسی فروش')}</span></td>
      <td data-label="اقلام">${qty(count)} قلم محموله</td>
      <td data-label="عملیات" class="bt-col-actions"><div class="store-action-buttons"><button type="button" class="btn btn-secondary btn-sm" data-action="store-order-details-v25" data-id="${esc(o.id)}">${icon('eye',14)} جزئیات سفارش</button> <button type="button" class="btn btn-secondary btn-sm" data-action="sales-store-document-print" data-id="${esc(o.id)}" data-run="${run}" ${correctionPending?'data-preview="1" title="آخرین سند ثبت‌شده؛ در انتظار اصلاح"':''}>${icon('receipt',14)} ${o.storeOrderKind==='PARTIAL'?'چاپ محموله':`چاپ سرویس ${run===1?'اول':'دوم'}`}</button> <button type="button" class="btn btn-secondary btn-sm" data-staff-weight-open data-id="${esc(o.id)}" data-run="${run}" aria-label="ویرایش ${o.storeOrderKind==='PARTIAL'?'محموله':`سرویس ${run===1?'اول':'دوم'}`}" title="ویرایش محصول یا درخواست اصلاح وزن">ویرایش</button></div></td>
    </tr>`;
  };
  // v37.33.0 — محموله‌های ارسالی انبار (هر دو سرویس) در سربرگ «ورودی» فروشگاه‌های فروش نمایش داده می‌شوند (جای قبلی: «در جریان»؛ فروش آن‌ها را در ورودی پیدا نمی‌کرد)
  const requests=all.filter(o=>(o.storeCancellationRequests||[]).some(r=>r.status==='PENDING'));
  const cancellationPanel=requests.length?`<section class="sd-panel"><h3>درخواست‌های لغو فروشگاه</h3><p>درخواست به‌تنهایی سفارش یا اسناد را لغو نمی‌کند و عملیات تحویل را متوقف نمی‌کند؛ وضعیت کالا، تحویل و امور مالی را بررسی و نتیجه را ثبت کنید.</p>${requests.map(o=>{const r=o.storeCancellationRequests.find(x=>x.status==='PENDING');return `<article data-store-cancel-queue="${esc(o.id)}"><b>${esc(o.storeName||'فروشگاه')} — سفارش ${esc(fa(o.orderNo||'—'))}</b><p>${esc(r.reason)}</p><button type="button" class="btn btn-secondary" data-action="store-order-details-v25" data-id="${esc(o.id)}">بررسی درخواست و جزئیات</button></article>`;}).join('')}</section>`:'';
  const additions=all.flatMap(o=>(o.storeAdditionRequests||[]).filter(r=>r.status==='PENDING_SALES').map(r=>({o,r})));
  const additionPanel=additions.length?`<section class="store-addition-queue"><h3>درخواست‌های افزودن کالا به سفارش فروشگاه</h3><p>پس از تأیید فروش، درخواست برای تأیید انبار ارسال می‌شود.</p><div class="bt-table-wrap"><table class="bt-table sd-store-table"><thead><tr><th>فروشگاه</th><th>شماره سفارش</th><th>تاریخ</th><th>وضعیت</th><th>اقلام</th><th>عملیات</th></tr></thead><tbody>${additions.map(({o,r})=>{const identity=o.storeOrderKind!=='PARTIAL'?'سفارش کلی':o.storePurpose==='STOCK'?'تأمین تکمیلی فروشگاه':`مشتری: ${o.customer?.name||'—'}`;return `<tr data-store-addition-sales="${esc(o.id)}" data-request="${esc(r.id)}"><td data-label="فروشگاه"><span class="bt-cell-main">${esc(o.storeName||'فروشگاه')}</span><span class="bt-cell-sub">${o.storeOrderKind==='PARTIAL'?'سفارش جزئی · ':''}${esc(identity)}</span></td><td data-label="شماره سفارش">${esc(fa(o.orderNo||'—'))}</td><td data-label="تاریخ" title="تاریخ ثبت سفارش: ${esc(formatDateTime24(o.createdAt))} · ثبت درخواست: ${esc(formatDateTime24(r.requestedAt))}">${o.scheduledBusinessDay?esc(dateLabel(o.scheduledBusinessDay)):'تعیین نشده'}</td><td data-label="وضعیت"><span class="badge orange">در انتظار تأیید فروش</span></td><td data-label="اقلام">${qty((r.items||[]).length)} قلم افزوده</td><td data-label="عملیات" class="bt-col-actions"><button type="button" class="btn btn-secondary btn-sm" data-action="store-addition-open" data-role="sales" data-id="${esc(o.id)}" data-request="${esc(r.id)}">${icon('eye',14)} جزئیات درخواست</button></td></tr>`;}).join('')}</tbody></table></div></section>`:'';
  const shipmentsPanel=storeWeightSalesPanel(app.salesCache?.weightCorrections||[],app.salesCache?.weightCorrectionsError)+additionPanel+cancellationPanel+renderStoreRunShipmentsPanel(deliveries.storeRunShipments||[]);
  const panel=(id,title,rows,kind,emptyTitle,emptyText,extra='')=>`<section class="sales-store-subpanel-v43" data-store-section="${id}"${(app.salesStoreTab||'incoming')===id?'':' hidden'}><header class="sales-store-subhead-v43"><h2>${title}</h2><span>${qty(rows.length)} ${kind==='approved'?'مورد':'سفارش'}</span></header>${extra}${kind==='history'?`<form id="salesStoreHistorySearch" class="history-search"><label for="salesStoreHistoryQ">جستجو در سوابق فروشگاه</label><div><input id="salesStoreHistoryQ" name="q" type="search" maxlength="80" value="${esc(app.salesStoreHistoryQ||'')}" placeholder="شماره سفارش، نام فروشگاه یا مشتری"><button type="submit" class="btn btn-secondary">جستجو</button></div></form>`:''}<div class="bt-table-wrap"><table class="bt-table sd-store-table"><thead><tr><th>فروشگاه</th><th>شماره سفارش</th><th>تاریخ</th><th>وضعیت</th>${kind==='processing'?'':'<th>اقلام</th>'}<th>عملیات</th></tr></thead><tbody>${rows.map(o=>kind==='approved'?approvedCard(o):card(o,kind)).join('')||`<tr><td colspan="${kind==='processing'?5:6}">${salesEmptyV25('sales',emptyTitle,emptyText)}</td></tr>`}</tbody></table></div></section>`;
  const shipCount=(deliveries.storeRunShipments||[]).length;
  const tabs=[['incoming','ورودی',incoming.length+shipCount+additions.length+(app.salesCache?.weightCorrections||[]).length],['processing','در جریان',processing.length],['approved','تأیید شده',approved.length],['history','سوابق',history.length],['transfers','جابجایی',app.workload?.salesTransferIncoming||0]];
  const active=(tabs.some(t=>t[0]===app.salesStoreTab)?app.salesStoreTab:'incoming');
  return `<section class="sales-pane-v25 sales-store-pane-v40 sales-store-pane-v41 sales-store-pane-v42 sales-store-pane-v43" data-sales-pane="stores" data-sales-store-layout="v43"><nav class="sales-store-tabs-v43" aria-label="بخش‌های سفارش فروشگاه">${tabs.map(([id,label,count])=>`<button type="button" class="sales-store-tab-v43 ${active===id?'active':''}" data-store-subtab="${id}" aria-selected="${active===id}"><span>${label}</span><b ${id==='transfers'?'data-transfer-work-count="sales"':''}>${qty(count)}</b></button>`).join('')}</nav><div class="sales-store-subpanels-v43">${panel('incoming','ورودی',incoming,'incoming',shipCount?'سفارش تازه‌ای در انتظار تأیید نیست':'سفارش ورودی وجود ندارد',shipCount?'محموله‌های وزن‌شدهٔ انبار در بالای همین بخش نمایش داده شده‌اند و برای هرکدام باید راننده تعیین شود.':'سفارش‌های تازهٔ فروشگاه در این بخش نمایش داده می‌شوند.',shipmentsPanel)}${panel('processing','در جریان',processing,'processing','سفارشی در جریان نیست','سفارش‌های در حال بررسی یا آماده‌سازی در این بخش دیده می‌شوند.')}${panel('approved','تأیید شده',approved,'approved','سفارش تأییدشده‌ای نیست','سفارش‌های زمان‌بندی‌شده و سرویس‌های تحویل‌شده به راننده در این بخش نمایش داده می‌شوند؛ وضعیت بررسی فروش هر سرویس جداگانه مشخص است.')}${panel('history','سوابق',history,'history',app.salesStoreHistoryQ?'سابقه‌ای یافت نشد':'سابقه‌ای ثبت نشده است',app.salesStoreHistoryQ?'عبارت جستجو را تغییر دهید.':'سفارش‌های تکمیل‌شده و تأیید دریافت فروشگاه در این بخش نگهداری می‌شوند.')}<section data-store-section="transfers"${active==='transfers'?'':' hidden'}><div data-transfer-panel></div></section></div></section>`;
}
/* ---------- تب ۳: در جریان ---------- */
function pickupSalesActions(o){
 if(o.orderType==='REMOTE'&&o.status==='RETURNED_TO_SALES'&&o.warehouseReturn?.kind==='ALL_UNAVAILABLE'&&!o.pickupCancellation&&o.visit?.status!=='PICKUP_PRESENT')return `<button type="button" class="btn btn-secondary btn-sm" data-action="unavailable-reschedule" data-id="${esc(o.id)}">تغییر تاریخ و ارسال مجدد</button>${!o.visitId?`<button type="button" class="btn btn-secondary btn-sm" data-action="unavailable-cancel" data-id="${esc(o.id)}">تأیید انصراف</button>`:''}`;
 if(!app.features?.pickupStaging||o.orderType!=='REMOTE'||o.deliveryMode!=='PICKUP')return '';
 if(o.pickupCancellation?.status==='PENDING_SALES')return `<button type="button" class="btn btn-primary btn-sm" data-action="pickup-approve" data-id="${esc(o.id)}">تأیید انصراف</button>`;
 if(o.remoteEntryMode!=='IMMEDIATE'&&['SCHEDULED_REMOTE','WAREHOUSE_PENDING','WAREHOUSE_PREPARING','RETURNED_TO_SALES'].includes(o.status)&&!o.pickupCancellation&&!o.pickupHandover&&!o.warehouseCompletedAt&&o.visit?.status!=='PICKUP_PRESENT')return `<button type="button" class="btn btn-secondary btn-sm" data-action="pickup-date" data-id="${esc(o.id)}">تعیین تاریخ تحویل</button>`;
 return '';
}
async function cancelUnavailable(id){
 if(!confirm('انصراف از سفارش ناموجود تأیید شود؟ بیعانه، در صورت وجود، برای استرداد دستی باقی می‌ماند.'))return;
 try{await api('/api/orders/'+encodeURIComponent(id)+'/cancel-remote',{method:'POST',body:JSON.stringify({reason:'انصراف پس از عدم موجودی کامل'})});closeModal();toast('انصراف ثبت شد.');await fetchSalesCache(true);await renderSales(app.sub.sales);await refreshIndicators();}catch(err){toast(err.message);}
}
async function rescheduleUnavailable(id){
 try{openModal('تغییر تاریخ سفارش ناموجود',`<form id="unavailableReschedule">${jalaliInput('تاریخ تحویل جدید','deliveryDate','',true)}<p>تاریخ باید پس از روز کاری جاری باشد؛ سفارش در تاریخ انتخاب‌شده دوباره به انبار ارسال می‌شود.</p><div class="modal-actions"><button type="button" class="btn btn-secondary" data-action="close-modal">بستن</button><button class="btn btn-primary">ثبت تاریخ و زمان‌بندی</button></div></form>`);const form=$('#unavailableReschedule');bindJalaliDates(form);form.onsubmit=async e=>{e.preventDefault();const button=form.querySelector('[type=submit],button.btn-primary');button.disabled=true;try{await api('/api/orders/'+encodeURIComponent(id)+'/reschedule-unavailable',{method:'POST',body:JSON.stringify({deliveryDate:new FormData(form).get('deliveryDate')})});closeModal();toast('سفارش برای تاریخ جدید زمان‌بندی شد.');await fetchSalesCache(true);await renderSales(app.sub.sales);}catch(err){button.disabled=false;toast(err.message);}};}catch(err){toast(err.message);}
}
async function pickupChangeDate(id){
 try{const {order:o}=await api('/api/orders/'+encodeURIComponent(id));openModal('تعیین تاریخ تحویل',`<form id="pickupDateForm">${jalaliInput(o.warehouseEntryByDeliveryDay?'تاریخ تحویل':o.deliveryDatePolicy===2?'تاریخ تحویل (اختیاری)':'تاریخ تحویل','deliveryDate',o.deliveryDate||'',!!o.warehouseEntryByDeliveryDay||o.deliveryDatePolicy!==2)}<p>${o.warehouseEntryByDeliveryDay?'سفارش در شروع روز کاری تاریخ تحویل وارد انبار می‌شود؛ پس از ورود، انتقال به روز دیگر نیازمند بررسی انبار است.':o.deliveryDatePolicy===2?'با تعیین تاریخ تحویل برای سفارش آتی، موعد کاری نیز به همان روز تغییر می‌کند. در صورت حذف تاریخ، موعد کاری ورود به انبار ملاک است.':'برای سفارش‌های قدیمی تاریخ تحویل و موعد کاری طبق مقررات قبلی مستقل‌اند.'}</p><div class="modal-actions"><button type="button" class="btn btn-secondary" data-action="close-modal">بستن</button><button class="btn btn-primary">ثبت تاریخ</button></div></form>`);const form=$('#pickupDateForm');bindJalaliDates(form);form.addEventListener('submit',async e=>{e.preventDefault();const date=new FormData(form).get('deliveryDate');try{await api('/api/pickup/'+encodeURIComponent(id)+'/delivery-date',{method:'PUT',body:JSON.stringify({deliveryDate:date})});closeModal();toast('تاریخ تحویل ثبت شد.');await fetchSalesCache(true);await renderSales(app.sub.sales);}catch(err){toast(err.message);}});}catch(err){toast(err.message);}
}
async function pickupApprove(id,button,options={}){
 if(!confirm('انصراف و عدم تحویل تأیید شود؟ بیعانه برای استرداد دستی در انتظار می‌ماند.'))return;
 button.disabled=true;try{await api('/api/pickup/'+encodeURIComponent(id)+'/cancellation-approval',{method:'POST',body:'{}'});if(options.closeDetails)closeModal();toast('انصراف تأیید شد؛ نگهبانی خروج را ثبت می‌کند.');await fetchSalesCache(true);await renderSales(app.sub.sales);await refreshIndicators();}catch(e){button.disabled=false;toast(e.message);}
}
// Saved warehouse weights are observational only: drafts are not delivery.
function salesDraftSavedWeight(item,draft){
 if(!item||item.itemStatus==='CANCELLED')return '—';
 if(draft?.outOfStock)return 'عدم موجودی (پیش‌نویس)';
 if(draft&&draft.deliveredKg!=null)return qty(draft.deliveredKg)+' کیلوگرم';
 return 'هنوز وزنی ذخیره نشده';
}
// A previously issued warehouse document can retain a service-two weight
// when the current operational projection is missing or differs. Show the
// identified document row, but never silently rewrite the order or totals.
function salesStoreRun2Display(order,item,run){
 const current=Number(run?.r2Kg)||0;
 if(!item?.id||order?.orderType!=='STORE'||order.storeOrderKind==='PARTIAL')return {kg:current,documentOnly:false};
 const corrections=(order.storeDocumentCorrections?.['2']||[]).filter(x=>x.itemId===item.id);
 if(corrections.length>1)return {kg:current,documentOnly:false};
 const correction=corrections[0];
 if(correction&&(correction.outOfStock||correction.deferred||(correction.productId&&correction.productId!==item.productId)))return {kg:current,documentOnly:false};
 // Selection corrections require the stronger request/version check above.
 // Do not infer a published result from an inconsistent correction snapshot.
 if(correction&&!correction.productOnly&&(order.storeWeightCorrections||[]).some(r=>r.selectionVersion===1&&Number(r.run)===2&&['PENDING_RECEIPT','COMPLETED','SUPERSEDED'].includes(r.status)))return {kg:current,documentOnly:false};
 const lines=(order.transportHandovers?.['2']?.document?.lines||[]).filter(x=>x.itemId===item.id);
 let kg=null;
 if(lines.length===1&&(!lines[0].productId||lines[0].productId===item.productId))kg=Number(lines[0].deliveredKg);
 else if(!lines.length){
  const sh=order.storeRunOps?.r2Shipment;
  if(order.storeWarehouseDocumentNos?.['2']&&sh&&(!sh.itemIds?.length||sh.itemIds.includes(item.id))&&Object.hasOwn(sh.weights||{},item.id))kg=Number(sh.weights[item.id]);
 }
 if(kg===null)return {kg:current,documentOnly:false};
 if(correction&&!correction.productOnly)kg=Number(correction.deliveredKg);
 return Number.isFinite(kg)&&kg>0&&Math.abs(kg-current)>1e-7?{kg,documentOnly:true}:{kg:current,documentOnly:false};
}
// The operational weighing remains physical history. A published selection
// correction is shown as the current service document, never written into it.
function salesSelectedCorrectedWeight(order,item,run){
 if(order?.orderType!=='STORE'||!item?.id)return null;
 const lines=(order.storeDocumentCorrections?.[String(run)]||[]).filter(x=>x.itemId===item.id);
 if(lines.length!==1||lines[0].productOnly)return null;
 const line=lines[0],kg=Number(line.deliveredKg);
 if(!Number.isFinite(kg)||kg<0)return null;
 const request=[...(order.storeWeightCorrections||[])].reverse().find(r=>r.selectionVersion===1&&Number(r.run)===run&&['PENDING_RECEIPT','COMPLETED','SUPERSEDED'].includes(r.status)&&r.selectedItemIds?.includes(item.id));
 const corrected=(request?.correctedItems||[]).filter(x=>x.itemId===item.id);
 if(corrected.length!==1||corrected[0].productId!==line.productId||Number(corrected[0].deliveredKg)!==kg)return null;
 return {kg,corrected:true,productName:line.productId!==item.productId?line.productName||'محصول اصلاح‌شده':'',outOfStock:!!line.outOfStock,deferred:!!line.deferred};
}
function salesStoreRunDisplay(order,item,view,run){
 const corrected=salesSelectedCorrectedWeight(order,item,run);if(corrected)return corrected;
 if(run===2)return salesStoreRun2Display(order,item,view);
 return {kg:Number(view?.r1Kg)||0,documentOnly:false};
}
function salesStoreRunDisplayText(value){
 if(value.corrected)return (value.kg>0?qty(value.kg)+' کیلوگرم':value.outOfStock?'عدم موجودی':value.deferred?'موکول‌شده':'۰ کیلوگرم')+' (سند اصلاح‌شده'+(value.productName?'؛ '+value.productName:'')+')';
 return value.kg>0?qty(value.kg)+' کیلوگرم'+(value.documentOnly?' (سند انبار؛ بررسی شود)':''):'—';
}
function salesStoreSavedWeight(item,run){
 if(!item||item.itemStatus==='CANCELLED')return '—';
 if(!run)return '۰ کیلوگرم';
 const total=(Number(run.r1Kg)||0)+(Number(run.r2Kg)||0);
 return qty(total)+' کیلوگرم';
}
function refreshSalesLiveWeightModal(data,failed=false){
 const box=document.querySelector('#modal [data-sales-live-order]');if(!box||app.page!=='sales')return;
 const state=box.querySelector('[data-live-weight-status]');
 if(failed){if(state)state.textContent='دریافت تازه ناموفق بود؛ وزن‌های زیر ممکن است قدیمی باشند.';return;}
 const order=(data?.orders||[]).find(o=>o.id===box.dataset.salesLiveOrder);
 if(!order){if(state)state.textContent='این سفارش دیگر در فهرست جاری نیست؛ برای بررسی وضعیت دوباره باز کنید.';return;}
 const additions=document.querySelector('#modal [data-pending-order-additions]');
 if(additions&&additions.dataset.orderId===order.id){
  const signature=orderPendingAdditionSignature(order);
  if(additions.dataset.pendingSignature!==signature){
   additions.innerHTML=orderPendingAdditionsHtml(order)+'<p class="notice">وضعیت درخواست محصول تغییر کرده است؛ برای مشاهده اقلام نهایی، جزئیات سفارش را دوباره باز کنید. <button type="button" class="btn btn-secondary btn-sm" data-action="order-details" data-id="'+esc(order.id)+'">بازکردن دوباره جزئیات</button></p>';
   additions.dataset.pendingSignature=signature;
  }
 }

 if(box.dataset.salesStoreLive==='true'){
  const runs=new Map((order.storeRun?.items||[]).map(x=>[String(x.itemId),x]));
  const items=new Map((order.items||[]).map(x=>[String(x.id),x]));
  box.querySelectorAll('[data-store-saved-item]').forEach(cell=>{const id=cell.dataset.storeSavedItem;cell.textContent=salesStoreSavedWeight(items.get(id),runs.get(id));});
  box.querySelectorAll('[data-store-run1-item]').forEach(cell=>{const id=cell.dataset.storeRun1Item;cell.textContent=salesStoreRunDisplayText(salesStoreRunDisplay(order,items.get(id),runs.get(id),1));});
  let discrepancy=false;
  box.querySelectorAll('[data-store-run2-item]').forEach(cell=>{const id=cell.dataset.storeRun2Item,v=salesStoreRunDisplay(order,items.get(id),runs.get(id),2);discrepancy ||= !!v.documentOnly;cell.textContent=salesStoreRunDisplayText(v);});
  const warning=box.querySelector('[data-store-run2-discrepancy]');if(warning)warning.hidden=!discrepancy;
 }else{
  const drafts=new Map((order.status==='WAREHOUSE_PREPARING'?order.warehouseWeightDraft?.items||[]:[]).map(x=>[String(x.itemId),x]));
  const items=new Map((order.items||[]).map(x=>[String(x.id),x]));
  box.querySelectorAll('[data-draft-saved-item]').forEach(cell=>{const id=cell.dataset.draftSavedItem;cell.textContent=salesDraftSavedWeight(items.get(id),drafts.get(id));});
 }
 if(state)state.textContent=!['WAREHOUSE_PENDING','WAREHOUSE_PREPARING','RETURNED_TO_SALES'].includes(order.status)?'وضعیت سفارش تغییر کرده است؛ برای مشاهده اطلاعات جدید جزئیات را دوباره باز کنید.':box.dataset.salesStoreLive==='true'?'جمع وزن ذخیره‌شدهٔ سرویس‌ها؛ به معنی تحویل نهایی نیست.':'بر اساس آخرین وزن ذخیره‌شدهٔ انبار؛ پیش‌نویس تحویل نهایی نیست.';
}
function sdFlowCard(o,idx){
 const items=activeItemsOf(o);
 const actions=`<button class="btn btn-secondary btn-sm" data-action="order-details" data-id="${esc(o.id)}">${icon('eye',14)} جزئیات سفارش</button>${pickupSalesActions(o)}${o.orderType==='ONSITE'&&o.visitId?`<button type="button" class="btn btn-secondary btn-sm" data-action="cancel-onsite" data-id="${esc(o.visitId)}">لغو سفارش حضوری</button>`:''}${o.status==='RETURNED_TO_SALES'&&o.pickupCancellation?.status!=='PENDING_SALES'?`<button class="btn btn-secondary btn-sm" data-action="edit-returned-order" data-id="${esc(o.id)}">${icon('edit',14)} اصلاح سفارش</button><button class="btn btn-primary btn-sm" data-action="resubmit-order" data-id="${esc(o.id)}">${icon('send',14)} ارسال مجدد به انبار</button>`:''}`;
 return `<tr class="sd-flow-row ${sdStatusAccent(o.status)}" data-order="${esc(o.id)}">
   <td data-label="نام مشتری"><span class="bt-cell-main"><strong>${esc(storeAwareOrderName(o)||'—')}</strong></span></td>
   <td data-label="شماره سفارش"><bdi>${esc(fa(o.orderNo||'—'))}</bdi></td>
   <td data-label="تاریخ" title="تاریخ ثبت سفارش: ${esc(formatDateTime24(o.createdAt))}">${o.scheduledBusinessDay?esc(dateLabel(o.scheduledBusinessDay)):'تعیین نشده'}</td>
   <td data-label="وضعیت">${badge(o.status)} ${sdTypeBadge(o)} <span>${qty(items.length)} قلم</span></td>
   <td data-label="عملیات" class="bt-col-actions"><div class="bt-actions">${actions}</div></td>
 </tr>`;
}
async function openCustomerAddition(id){
 try{
  const o=(await api('/api/orders/'+encodeURIComponent(id))).order;
  if(!['ONSITE','REMOTE'].includes(o.orderType)||!['WAREHOUSE_PENDING','WAREHOUSE_PREPARING'].includes(o.status))return toast('این سفارش دیگر در مرحله قابل افزودن نیست.');
  if((o.customerAdditionRequests||[]).some(r=>r.status==='PENDING_WAREHOUSE'))return toast('درخواست قبلی منتظر تأیید انبار است.');
  app.storeAdditionDraft=[defaultOrderLine()];
  openModal('افزودن محصول به سفارش '+fa(o.orderNo||''),`<form id="customerAdditionForm"><p>درخواست برای تأیید انبار ارسال می‌شود. کالاهای افزوده ردیف مستقل دارند و وزن هر ردیف جداگانه ثبت می‌شود.</p><div id="store-addition-lines"></div><button type="button" class="btn btn-secondary" id="customerAdditionAdd">افزودن ردیف</button><div class="modal-actions"><button type="button" class="btn btn-secondary" data-action="close-modal">انصراف</button><button class="btn btn-primary" type="submit">ارسال به انبار</button></div></form>`);
  const paint=()=>{const el=$('#store-addition-lines');if(el){el.innerHTML=renderDraftLinesTable(app.storeAdditionDraft.map((x,i)=>renderProductPickerLine(x,i,'storeaddition')));bindOperationLines('storeaddition','storeAdditionDraft')}};paint();
  $('#customerAdditionAdd').onclick=()=>{app.storeAdditionDraft.push(defaultOrderLine());paint();};
  $('#customerAdditionForm').addEventListener('click',e=>{const p=e.target.closest('[data-action=op-pick-product]');if(p){pickOperationProduct(+p.dataset.index,p.dataset.productId,p.dataset.label,p.dataset.quick,'storeaddition','storeAdditionDraft');return;}const x=e.target.closest('[data-action=op-remove-line]');if(x){app.storeAdditionDraft.splice(+x.dataset.index,1);if(!app.storeAdditionDraft.length)app.storeAdditionDraft.push(defaultOrderLine());paint();}});
  $('#customerAdditionForm').addEventListener('submit',async e=>{e.preventDefault();if(!validateOrderDraftRows(app.storeAdditionDraft,'storeaddition',e.target))return;const lines=app.storeAdditionDraft.map(x=>({productId:x.productId,requestedQty:orderDraftQuantity(x.requestedQty),requestedUnit:x.requestedUnit,description:String(x.description||'').trim()}));const btn=e.submitter;if(btn)btn.disabled=true;
   try{await api('/api/sales/customer-orders/'+encodeURIComponent(id)+'/additions',{method:'POST',body:JSON.stringify({items:lines})});}catch(err){if(btn)btn.disabled=false;toast(err.message);return;}
   closeModal();toast('درخواست برای تأیید به انبار ارسال شد.');if(app.page==='sales')await openOrderDetails(id);
   try{const data=await fetchSalesCache(true);if(app.page==='sales')paintSalesPaneV29(app.sub.sales,data);await refreshIndicators();}catch{toast('درخواست ثبت شد؛ تازه‌سازی فهرست ناموفق بود.');}
  });
 }catch(e){toast(e.message);}
}
function salesFlowRowsV27(orders){
 const rows=(orders||[]).map(sdFlowCard).join('');
 return `<div class="bt-table-wrap"><table class="bt-table sd-flow-table"><caption class="bt-caption">سفارش‌های در جریان</caption><thead><tr><th scope="col">نام مشتری</th><th scope="col">شماره سفارش</th><th scope="col">تاریخ</th><th scope="col">وضعیت</th><th scope="col">عملیات</th></tr></thead><tbody>${rows||`<tr><td colspan="5">${sdEmpty('truck','سفارشی در جریان نیست','هر سفارشی که به انبار ارسال شود در این فهرست قرار می‌گیرد.')}</td></tr>`}</tbody></table></div>`;
}
function renderSalesFlowV25(orders){
  return `<section class="sd-pane"><section class="sd-panel">
    <div class="sd-head"><div class="sd-head-main"><span class="sd-head-ico" style="background:var(--blue-bg);color:var(--blue)">${icon('truck',20)}</span><div><h2>سفارش‌های در جریان</h2><p>تمام سفارش‌هایی که به انبار ارسال شده‌اند یا برای اصلاح برگشته‌اند.</p></div></div><div class="sd-count"><strong>${qty(orders.length)}</strong><span>سفارش</span></div></div>
    <div class="sd-flow-toolbar"><span class="sd-live"><i></i> مرتب بر اساس آخرین اقدام</span><span class="sd-legend"><span><i class="orange"></i>در صف انبار</span><span><i class="purple"></i>در حال آماده‌سازی</span><span><i class="gray"></i>برگشت به فروش</span></span></div>
    <div class="v26-flow-list sd-flow-list" style="padding:10px 14px 12px">${salesFlowRowsV27(orders)}</div>
  </section></section>`;
}

/* ---------- تب ۴: تسویه ---------- */
// v37.6.1 — مرز «آماده تسویه» و «فاکتور صادرشده» در گردش پخش:
// فاکتور پخش با ثبت، نه با چاپ، از صف تسویه به گردش پخش منتقل می‌شود.
function salesTransportInvoiceIssued(o){const inv=o&&o.transportInvoice;return o?.transportWorkflow===1&&o.deliveryMode==='DELIVERY'&&!!inv&&['PREPARED','CLOSED'].includes(inv.status);}
function salesNoGoodsLegacy(o){const items=(o?.items||[]).filter(i=>i.itemStatus!=='CANCELLED');return o?.status==='SETTLEMENT_PENDING'&&!o.transportInvoice&&items.length>0&&items.every(i=>i.itemStatus==='OUT_OF_STOCK'&&i.warehouseStatus==='OUT_OF_STOCK'&&i.deliveredKg!=null&&Number(i.deliveredKg)===0);}
function salesSettlementPendingOrders(orders){return (orders||[]).filter(o=>o.status==='SETTLEMENT_PENDING'&&!salesTransportInvoiceIssued(o)&&!salesNoGoodsLegacy(o));}
function salesNoGoodsRows(orders){const rows=(orders||[]).filter(salesNoGoodsLegacy);return rows.length?`<section class="sd-panel"><h3>سفارش‌های قدیمی بدون کالای تحویلی — نیازمند بررسی</h3><p>این سفارش‌ها قابل تسویه نیستند. پس از بررسی کالا و اسناد، آنها را برای تعیین تکلیف به فروش برگردانید.</p><div class="bt-table-wrap"><table class="bt-table"><thead><tr><th>مشتری</th><th>شماره سفارش</th><th>عملیات</th></tr></thead><tbody>${rows.map(o=>`<tr><td>${esc(storeAwareOrderName(o))}</td><td>${esc(fa(o.orderNo||'—'))}</td><td><button type="button" class="btn btn-secondary btn-sm" data-action="recover-no-goods" data-id="${esc(o.id)}">بررسی و بازگشت به فروش</button></td></tr>`).join('')}</tbody></table></div></section>`:'';}
function salesSettlementIssuedOrders(orders){return (orders||[]).filter(o=>['SETTLED','EXITED'].includes(o.status)||((o.payments||[]).length&&!['SETTLEMENT_PENDING','CANCELLED'].includes(o.status)&&!o.payment?.archived)||salesTransportInvoiceIssued(o));}
function renderSalesSettlementV25(orders){
  const pending=salesSettlementPendingOrders(orders);
  const finalized=salesSettlementIssuedOrders(orders),filter=app.salesIssuedFilter||{}; // فاکتور هر سرویس مستقل فیلتر می‌شود
  return `<section class="sd-pane stl-pane">
    <div class="stl-layout stl-layout-table">
      <aside class="sd-panel stl-queue-panel stl-queue-panel-table">
        <div class="stl-block-head"><div><span class="stl-eyebrow">۰۴ / تسویه</span><h2>آماده تسویه</h2></div><span class="sd-count" style="min-width:56px"><strong>${qty(pending.length)}</strong><span>سفارش</span></span></div>
        <div class="v26-settlement-list stl-queue-list">${settlementPendingRowsV27(pending)}</div>
      </aside>
      <section class="stl-main" id="stlMain">${stl.orderId ? '' : stlEmptyHtml()}</section>
    </div>
    <div data-sales-line-cancellations></div>
    <div class="sales-no-goods-list">${salesNoGoodsRows(orders)}</div>
    <section class="sd-panel">
      <div class="sd-head"><div class="sd-head-main"><span class="sd-head-ico" style="background:var(--green-bg);color:var(--green)">${icon('receipt',19)}</span><div><h2>فاکتورهای صادرشده</h2><p>نمایش، چاپ و پیگیری وضعیت تأیید خروج نزد نگهبانی.</p></div></div><div class="sd-count"><strong data-issued-invoice-count>${qty(salesIssuedRecords(finalized,filter).length)}</strong><span>فاکتور</span></div></div>
      <form id="salesIssuedFilter" class="sales-issued-filter" novalidate>
        <label class="sales-issued-query"><span>جستجو در فاکتورها</span><input type="search" name="q" maxlength="100" value="${esc(filter.q||'')}" placeholder="نام، تلفن، شماره سفارش یا فاکتور"></label>
        ${jalaliInput('از تاریخ سفارش','issuedFrom',filter.from||'',false)}${jalaliInput('تا تاریخ سفارش','issuedTo',filter.to||'',false)}
        <div class="sales-issued-actions"><button type="submit" class="btn btn-primary">جستجو</button><button type="button" class="btn btn-secondary" data-issued-clear>پاک کردن فیلتر</button></div>
        <p class="sales-issued-hint">فیلتر بر اساس تاریخ نمایش‌داده‌شده در جدول است؛ موارد بدون تاریخ در بازه نمایش داده نمی‌شوند.</p><p data-issued-error role="alert" hidden></p>
      </form>
      <div class="v26-invoice-list sd-invoice-list">${invoiceRowsV27(finalized,filter)}</div>
    </section>
  </section>`;
}
function settlementPendingRowsV27(rows){
 const body=rows.map(o=>{
  const name=storeAwareOrderName(o),number=fa(o.orderNo||'—');
  const description=`${name}، شماره سفارش ${number}، تاریخ ثبت ${formatDateTime24(o.createdAt)}، تاریخ ${o.scheduledBusinessDay?dateLabel(o.scheduledBusinessDay):'تعیین نشده'}، ${qty(activeItemsOf(o).length)} قلم، آماده تسویه`;
  return `<tr class="stl-queue-row ${stl.orderId===o.id?'active':''}" data-action="select-settlement" data-id="${esc(o.id)}" title="${esc(description)}" aria-label="${esc(description)}">
    <td data-label="نام مشتری"><span class="bt-cell-main">${esc(name)}</span></td>
    <td data-label="شماره سفارش"><bdi>${esc(number)}</bdi></td>
    <td data-label="تاریخ" title="تاریخ ثبت سفارش: ${esc(formatDateTime24(o.createdAt))}">${o.scheduledBusinessDay?esc(dateLabel(o.scheduledBusinessDay)):'تعیین نشده'}</td>
    <td data-label="اقلام">${qty(activeItemsOf(o).length)} قلم</td>
    <td data-label="عملیات" class="bt-col-actions"><button type="button" class="btn btn-primary btn-sm" data-stl="select" data-action="select-settlement" data-id="${esc(o.id)}">تسویه</button></td>
  </tr>`;
 }).join('');
 return `<div class="bt-table-wrap"><table class="bt-table stl-queue-table"><thead><tr><th>نام مشتری</th><th>شماره سفارش</th><th>تاریخ</th><th>اقلام</th><th>عملیات</th></tr></thead><tbody>${body||'<tr><td colspan="5"><div class="stl-q-empty">سفارشی در انتظار تسویه نیست.</div></td></tr>'}</tbody></table></div>`;
}

function salesExitAction(o){
 if(normalizeRole(app.user?.roleCode)!=='sales'||!['ONSITE','REMOTE'].includes(o.orderType))return '';
 const state=o.salesExit||{available:false,reason:'اطلاعات خروج را دوباره دریافت کنید.'};
 const reason=state.available?'':(state.reason||'ابتدا وضعیت سفارش بررسی شود.');
 return `<button type="button" class="btn btn-success btn-sm" data-action="sales-gate-release" data-id="${esc(o.id)}" data-expected-at="${esc(o.updatedAt||'')}" data-visit-id="${esc(state.visitId||'')}" data-visit-unlinked="${state.visitIsUnlinked?'true':'false'}"${orderActionAttributes(reason)}>${icon('check',14)} ثبت خروج</button>`;
}
function transportIssuedInvoiceRow(o){
 const inv=o.transportInvoice||{},departed=!!o.transportDeparture,closed=inv.status==='CLOSED'||o.status==='CLOSED';
 const status=closed?'<span class="badge green">فاکتور بسته شد</span>':departed?'<span class="badge green">در راه</span>':'<span class="badge orange">در انتظار خروج</span>';
 const stamp=inv.closedAt||o.transportDeparture?.at||inv.printedAt||inv.createdAt;
 const edit=(o.documentEdits||[]).slice().reverse().find(e=>e.paymentId==='transport-prepared'),stage=edit?.status;
 const actions=`${salesExitAction(o)}<button class="btn btn-secondary btn-sm" data-action="transport-invoice-open" data-id="${esc(o.id)}">${icon('eye',13)} فاکتور</button><button class="btn btn-primary btn-sm" data-action="transport-invoice-print" data-id="${esc(o.id)}">${icon('receipt',13)} چاپ فاکتور</button><button class="btn btn-primary btn-sm" data-action="transport-shipment-print" data-id="${esc(o.id)}">${icon('receipt',13)} برگهٔ ارسال</button>${stage==='PENDING_WAREHOUSE'?'<span class="badge orange">اصلاح در صف انبار</span>':stage==='PENDING_SALES_REVIEW'?`<button class="btn btn-primary btn-sm" data-action="transport-weight-review" data-id="${esc(o.id)}">بازبینی فاکتور اصلاح‌شده</button>`:`<button class="btn btn-secondary btn-sm" data-action="sales-warehouse-edit-request" data-id="${esc(o.id)}" data-payment-id="transport-prepared">اصلاح وزن</button>`}`;
 return `<tr data-transport-invoice="${esc(o.id)}"><td data-label="نام مشتری">${esc(storeAwareOrderName(o))}</td><td data-label="شماره تماس">${esc(fa(storeAwareOrderPhone(o)))}</td><td data-label="شماره سفارش">${esc(fa(o.orderNo||'—'))}</td><td data-label="شماره فاکتور">${esc(fa(inv.invoiceNumber||'—'))}</td><td data-label="مبلغ / نوع سند">${money(inv.totalAmount||0)}</td><td data-label="وضعیت و تاریخ" title="زمان وضعیت: ${esc(formatDateTime24(stamp||''))} · تاریخ ثبت سفارش: ${esc(formatDateTime24(o.createdAt))}">${status}<small>${o.scheduledBusinessDay?esc(dateLabel(o.scheduledBusinessDay)):'تعیین نشده'}</small></td><td data-label="عملیات"><div class="toolbar">${actions}</div></td></tr>`;
}
function salesIssuedSearchText(value){return historySearchNormalize(value);}
function salesIssuedRecords(rows,filter={}){
 const records=[];
 for(const o of rows||[]){
  if(salesTransportInvoiceIssued(o)&&!((o.payments||[]).length))records.push({o,transport:true,pay:o.transportInvoice});
  for(const pay of (o.payments?.length?o.payments:[o.payment]).filter(Boolean)){
   const edit=(o.documentEdits||[]).slice().reverse().find(row=>row.paymentId===pay.id);
   if(edit?.status!=='PENDING_WAREHOUSE')records.push({o,pay,edit});
  }
 }
 const q=salesIssuedSearchText(filter.q);
 return records.filter(({o,pay})=>{
  const day=o.scheduledBusinessDay||'';
  if((filter.from||filter.to)&&(!day||(filter.from&&day<filter.from)||(filter.to&&day>filter.to)))return false;
  return !q||[storeAwareOrderName(o),storeAwareOrderPhone(o),o.orderNo,pay?.invoiceNumber].some(value=>salesIssuedSearchText(value).includes(q));
 });
}
function invoiceRowsV27(rows,filter={}){
 const records=salesIssuedRecords(rows,filter);
 const transportRows=records.filter(record=>record.transport).map(({o})=>transportIssuedInvoiceRow(o)).join('');
 const body=records.filter(record=>!record.transport).map(({o,pay,edit})=>{
  const run=pay.deliveryRun||null;
  const manualGate=o.gateRelease?.required===true&&o.status==='SETTLED'&&!o.dispatch&&o.deliveryMode!=='DELIVERY';
  const status=manualGate?(o.gateReleaseReady?'<span class="badge green">ارسال‌شده به نگهبانی</span>':o.gateReleaseNeedsSending?'<span class="badge orange">در انتظار ارسال به نگهبانی</span>':'<span class="badge orange">ارسال‌شده؛ در انتظار تکمیل اصلاح</span>'):o.transportWorkflow===1&&o.status==='CLOSED'?'<span class="badge green">فاکتور بسته شد</span>':o.status==='EXITED'?'<span class="badge green">خروج ثبت شد</span>':(run&&o.status==='CLOSED')?'<span class="badge green">نهایی و بسته‌شده</span>':'<span class="badge orange">آماده خروج</span>';
  const review=pay.settlementReviewRequired||edit?.status==='PENDING_SALES_REVIEW';
  const role=normalizeRole(app.user?.roleCode),stamp=Date.parse(pay.verifiedAt||pay.createdAt||o.warehouseCompletedAt||'');
  const salesExpired=!Number.isFinite(stamp)||serverEpoch()>stamp+7*24*60*60*1000;
  const warehouseStamp=Date.parse(o.warehouseCompletedAt||pay.verifiedAt||pay.createdAt||'');
  const warehouseExpired=!Number.isFinite(warehouseStamp)||serverEpoch()>warehouseStamp+7*24*60*60*1000;
  const lineLocked=(o.settledLineCancellations||[]).some(r=>['PENDING_WAREHOUSE','PENDING_SALES','PENDING_FINANCIAL_REVIEW','COMPLETED'].includes(r.status));
  const editLocked=lineLocked||salesExpired&&role!=='admin',warehouseLocked=lineLocked||warehouseExpired&&role!=='admin';
  const editActions=o.orderType==='STORE'?'':`<button class="btn btn-secondary btn-sm" data-action="sales-invoice-edit" data-id="${esc(o.id)}" data-payment-id="${esc(pay.id)}" ${editLocked?'disabled title="ویرایش فاکتور در این وضعیت مجاز نیست؛ سوابق لغو یا مهلت را بررسی کنید"':''}>${icon('edit',13)} ${editLocked?'فقط مدیر':review?'بازبینی':'ویرایش تسویه'}</button>`;
  const warehouseAction=edit?.status==='PENDING_SALES_REVIEW'?'':`<button class="btn btn-ghost btn-sm" data-action="sales-warehouse-edit-request" data-id="${esc(o.id)}" data-payment-id="${esc(pay.id)}" ${warehouseLocked?'disabled title="ارجاع اصلاح در این وضعیت مجاز نیست؛ سوابق لغو یا مهلت را بررسی کنید"':''}>${icon('scale',13)} ${warehouseLocked?'مدیر: اصلاح وزن':'اصلاح وزن'}</button>`;
  const gateAction=salesExitAction(o);
  const actions=`${gateAction}<button class="btn btn-secondary btn-sm" data-action="invoice" data-id="${esc(o.id)}"${run?` data-run="${run}"`:''}>${icon('eye',13)} فاکتور</button><button class="btn btn-primary btn-sm" data-action="print-invoice" data-id="${esc(o.id)}"${run?` data-run="${run}"`:''}>${icon('receipt',13)} چاپ</button>${editActions}${warehouseAction}${(o.settledLineCancellations||[]).length?`<button class="btn btn-secondary btn-sm" data-action="settled-line-cancel-history" data-id="${esc(o.id)}">سوابق لغو قلم</button>`:''}${o.orderType!=='STORE'&&o.deliveryMode!=='DELIVERY'&&['SETTLED','EXITED'].includes(o.status)&&(o.pickupHandover||o.warehouseHandover)?`<button class="btn btn-secondary btn-sm" data-action="settled-line-cancel-start" data-id="${esc(o.id)}"${orderActionAttributes(settledLineCancelReason(o))}>لغو قلم پس از تسویه</button>`:''}`;
  const badges=`${status}${review?'<span class="badge orange">نیازمند بازبینی فروش</span>':''}${lineLocked?'<span class="badge orange">لغو قلم پس از تسویه؛ فاکتور تاریخی محفوظ است</span>':''}`;
  return `<tr><td data-label="نام مشتری">${esc(storeAwareOrderName(o))}</td><td data-label="شماره تماس">${esc(fa(storeAwareOrderPhone(o)))}</td><td data-label="شماره سفارش">${esc(fa(o.orderNo||'—'))}</td><td data-label="شماره فاکتور">${esc(fa(pay.invoiceNumber||'—'))}${run?` · ${o.storeOrderKind==='PARTIAL'?'جزئی':'سرویس '+fa(run)}`:''}</td><td data-label="مبلغ / نوع سند">${o.orderType==='STORE'?'سند وزنی — بدون مبلغ':money(pay.totalAmount||0)}</td><td data-label="وضعیت و تاریخ" title="زمان فاکتور: ${esc(formatDateTime24(pay.verifiedAt||pay.createdAt))} · تاریخ ثبت سفارش: ${esc(formatDateTime24(o.createdAt))}">${badges}<small>${o.scheduledBusinessDay?esc(dateLabel(o.scheduledBusinessDay)):'تعیین نشده'}</small></td><td data-label="عملیات"><div class="toolbar">${actions}</div></td></tr>`;
 }).join('');
 const allRows=transportRows+body;
 return allRows?`<table class="settlement-invoice-table"><thead><tr>${['نام مشتری','شماره تماس','شماره سفارش','شماره فاکتور','مبلغ / نوع سند','وضعیت و تاریخ','عملیات'].map(t=>`<th scope="col">${t}</th>`).join('')}</tr></thead><tbody>${allRows}</tbody></table>`:(filter.q||filter.from||filter.to?sdEmpty('search','نتیجه‌ای برای فیلتر انتخاب‌شده یافت نشد','جستجو یا بازه تاریخ را تغییر دهید.'):sdEmpty('receipt','فاکتور نهایی‌شده‌ای وجود ندارد','پس از تسویه یا چاپ برگهٔ ارسال، فاکتور در این فهرست قرار می‌گیرد.'));
}
const DOCUMENT_EDIT_METHODS=[['CASH','نقدی'],['POS','پوز'],['CARD_TRANSFER','کارت‌به‌کارت'],['CHECK','چک'],['CREDIT','معوق'],['EMPLOYEE_VOUCHER','بن پرسنل'],['GIFT','اهدائی'],['CONSUMPTION','مصرفی']];
function documentEditNumber(value){const raw=en(String(value??'')).trim().replace(/٫/g,'.').replace(/[٬,\s]/g,'');if(!raw)return null;return /^\d+(?:\.\d+)?$/.test(raw)?Number(raw):NaN;}
function documentEditMethodDetails(method,devices,disabled=false){
 const type=method?.type||'CASH',lock=disabled?'disabled':'';
 if(type==='POS'){
  const existing=method?.deviceId&&!devices.some(row=>row.id===method.deviceId)?`<option value="${esc(method.deviceId)}" selected>${esc(method.deviceSnapshot?.bank||'')} ${esc(method.deviceSnapshot?.terminalNumber||'')}</option>`:'';
  return `<label class="document-edit-method-detail"><span>دستگاه پوز</span><select data-doc-device ${lock}><option value="">انتخاب دستگاه</option>${existing}${devices.filter(row=>row.isActive!==false).map(row=>`<option value="${esc(row.id)}" ${row.id===method?.deviceId?'selected':''}>${esc(row.bank||'')} ${esc(row.terminalNumber||'')}</option>`).join('')}</select></label><label class="document-edit-method-detail"><span>شماره پیگیری</span><input data-doc-reference value="${esc(method?.reference||'')}" ${lock}></label>`;
 }
 if(type==='CARD_TRANSFER')return `<label class="document-edit-method-detail"><span>بانک مقصد</span><input data-doc-bank value="${esc(method?.bank||'')}" ${lock}></label><label class="document-edit-method-detail"><span>شناسه پیگیری</span><input data-doc-reference value="${esc(method?.reference||'')}" ${lock}></label>`;
 if(type==='CHECK')return `<label class="document-edit-method-detail"><span>بانک چک</span><input data-doc-bank value="${esc(method?.bank||'')}" ${lock}></label><label class="document-edit-method-detail"><span>شماره چک</span><input data-doc-check value="${esc(method?.checkNumber||'')}" ${lock}></label><label class="document-edit-method-detail"><span>سررسید</span><input type="date" data-doc-due value="${esc(method?.dueDate||'')}" ${lock}></label>`;
 if(type==='CREDIT')return `<label class="document-edit-method-detail document-edit-method-reason"><span>توضیح ماندهٔ معوق</span><input data-doc-reason maxlength="250" value="${esc(method?.reason||'')}" placeholder="ماندهٔ ناشی از بازبینی فاکتور" ${lock}></label>`;
 return '';
}
function documentEditMethodRow(method={},devices=[],review=false){
 const type=DOCUMENT_EDIT_METHODS.some(row=>row[0]===method.type)?method.type:'CASH';
 const protectedReceipt=review&&type!=='CREDIT',typeLock=review?'disabled':'';
 return `<tr data-doc-method-row data-protected-receipt="${protectedReceipt?'1':'0'}"><td data-label="روش تسویه"><label><span class="bt-caption">روش تسویه</span><select data-doc-method-type ${typeLock}>${DOCUMENT_EDIT_METHODS.map(([value,label])=>`<option value="${value}" ${type===value?'selected':''}>${label}${value==='CREDIT'?' — بدون دریافت وجه':''}</option>`).join('')}</select></label></td><td data-label="مبلغ (ریال)"><label><span class="bt-caption">مبلغ (ریال)</span><input data-doc-method-amount inputmode="numeric" value="${method.amount==null?'':esc(new Intl.NumberFormat('fa-IR').format(method.amount))}" ${protectedReceipt?'disabled':''} ${['EMPLOYEE_VOUCHER','GIFT','CONSUMPTION'].includes(type)?'readonly':''}></label></td><td data-label="جزئیات"><div class="document-edit-method-extra" data-doc-method-extra>${documentEditMethodDetails({...method,type},devices,protectedReceipt)}</div></td><td data-label="عملیات" class="bt-col-actions"><button type="button" class="btn btn-ghost btn-sm document-edit-remove" data-doc-remove-method ${protectedReceipt?'disabled title="دریافت واقعی حفظ می‌شود"':''}>حذف</button></td></tr>`;
}
function documentEditInvoiceHtml(data,devices){
 const {order,payment,lines}=data,review=data.edit?.status==='PENDING_SALES_REVIEW'||payment.settlementReviewRequired;
 const methods=Array.isArray(payment.settlementMethods)?payment.settlementMethods:[];
 const methodSum=methods.reduce((sum,row)=>sum+Number(row.amount||0),0);
 const itemRows=lines.map((line,index)=>`<tr data-doc-invoice-line data-item-id="${esc(line.itemId)}" data-kg="${esc(line.deliveredKg)}" data-return-kg="${esc(line.returnKg||0)}"><td data-label="ردیف">${fa(index+1)}</td><td data-label="محصول"><div class="document-edit-line-name"><b>${esc(line.productName||'—')}</b><small>${qty(line.deliveredKg)} کیلوگرم${Number(line.returnKg)>0?` • مرجوعی ${qty(line.returnKg)} کیلوگرم`:''}</small></div></td><td data-label="قیمت هر کیلو (ریال)"><label><span class="bt-caption">قیمت هر کیلو (ریال) برای ${esc(line.productName||'محصول')}</span><input data-doc-unit-price inputmode="numeric" value="${esc(new Intl.NumberFormat('fa-IR').format(line.unitPrice||0))}" required></label></td><td data-label="مبلغ"><strong data-doc-line-total>${money(line.amount||0)}</strong></td></tr>`).join('');
 const methodsHtml=methods.map(row=>documentEditMethodRow(row,devices,review)).join('')||documentEditMethodRow({type:review?'CREDIT':'CASH',amount:''},devices,review);
 const expiry=data.expiresAt?`مهلت ویرایش تا ${esc(formatDateTime24(data.expiresAt))}`:'مهلت ثبت‌شده نیست؛ ویرایش فقط با تأیید مدیر';
 const noEdit=!data.canEdit;
 return `<form id="salesInvoiceEditForm" class="document-edit-form" data-order-id="${esc(order.id)}" data-payment-id="${esc(payment.id)}" data-review="${review?'1':'0'}" data-can-edit="${data.canEdit?'1':'0'}" data-paid="${Number(payment.accountSummary?.paid||0)}" data-pending="${Number(payment.accountSummary?.pending||0)}" >
  <section class="document-edit-notice ${review?'is-review':''}"><div><b>${review?'بازبینی پس از اصلاح انبار':'ویرایش قیمت و روش تسویه'}</b><span>${esc(order.customerName||'—')} • سفارش ${esc(fa(order.orderNo||'—'))} • فاکتور ${esc(fa(payment.invoiceNumber||'—'))}</span></div><small>${expiry}</small><p>${review?`دریافت‌های واقعی قبلی در بازبینی قفل‌اند؛${methods.some(row=>row.type==='EMPLOYEE_VOUCHER')?' بن با تنظیم فعلی مدیر بازحساب می‌شود.':''} اختلاف در حساب مشتری منظور می‌شود و وجهی جابه‌جا نمی‌شود.`:'ویرایش روش و مبلغ، ثبت پرداخت را اصلاح می‌کند. اختلاف فاکتور و پرداخت در حساب مشتری ثبت می‌شود؛ این عملیات وجهی دریافت یا بازپرداخت نمی‌کند.'}</p>${payment.settlementReviewReason?`<p class="document-edit-reason">${esc(payment.settlementReviewReason)}</p>`:''}</section>
  ${data.waitingForWarehouse?'<p class="document-edit-error" role="alert">این فاکتور اکنون در صف اصلاح انبار است و تا بازگشت سند قابل ویرایش نیست.</p>':''}
  <section class="document-edit-section"><header><div><b>اقلام و قیمت قبلی</b><small>وزن نهایی انبار و شناسهٔ قلم تغییر نمی‌کند.</small></div></header><div class="bt-table-wrap"><table class="bt-table document-edit-invoice-table"><caption class="bt-caption">اقلام و قیمت فاکتور</caption><thead><tr><th scope="col">ردیف</th><th scope="col">محصول</th><th scope="col">قیمت هر کیلو (ریال)</th><th scope="col">مبلغ</th></tr></thead><tbody>${itemRows||'<tr><td colspan="4">قلم قیمت‌گذاری‌شده‌ای در این فاکتور نیست.</td></tr>'}</tbody></table></div></section>
  <section class="document-edit-finance"><label><span>تخفیف (ریال)</span><input data-doc-discount inputmode="numeric" value="${esc(new Intl.NumberFormat('fa-IR').format(payment.discountAmount||0))}"></label><label><span>اضافات (ریال)</span><input data-doc-additions inputmode="numeric" value="${esc(new Intl.NumberFormat('fa-IR').format(payment.additionsAmount||0))}"></label></section>
  <section class="document-edit-totals"><div><span>جمع اقلام</span><b data-doc-subtotal>${money(payment.subtotalAmount||0)}</b></div><div><span>کسر مرجوعی</span><b data-doc-returns>${money(payment.returnDeduction||0)}</b></div><div data-doc-writeoff-row hidden><span>کسر اهدائی یا مصرفی</span><b data-doc-writeoff>۰</b></div><div><span>مبلغ نهایی</span><b data-doc-total>${money(payment.totalAmount||0)}</b></div><div><span>بیعانهٔ لحاظ‌شده</span><b data-doc-deposit>${money(payment.depositAmount||0)}</b></div><div class="document-edit-due"><span>مبلغ قابل تطبیق با روش‌های تسویه</span><b data-doc-due>${money(payment.amountDue||0)}</b></div><div><span>جمع روش‌های فعلی</span><b data-doc-method-sum>${money(methodSum)}</b></div><p data-doc-method-message role="status"></p></section>
  <section class="document-edit-section document-edit-settlement"><header><div><b>${review?'روش‌های باقی‌ماندهٔ فاکتور':'روش‌های تسویه'}</b><small>${review?'دریافت‌های واقعی حفظ می‌شوند؛ ماندهٔ معوق قابل تنظیم است.':'روش و مبلغ ثبت‌شده را در صورت اشتباه اصلاح کنید؛ اختلاف خودکار در حساب مشتری منظور می‌شود.'}</small></div></header><div class="bt-table-wrap"><table class="bt-table document-edit-methods-table"><caption class="bt-caption">روش‌های تسویه فاکتور</caption><thead><tr><th scope="col">روش تسویه</th><th scope="col">مبلغ (ریال)</th><th scope="col">جزئیات</th><th scope="col">عملیات</th></tr></thead><tbody id="documentEditMethods">${methodsHtml}</tbody></table></div><p data-doc-voucher-hint hidden>بن با تنظیم فعلی مدیر (${money(data.voucherAmount||0)}) تا سقف ماندهٔ فاکتور محاسبه می‌شود؛ با ذخیره، مقدار قبلی در سوابق ویرایش حفظ می‌شود.</p><div class="document-edit-method-actions">${review?'<button type="button" class="btn btn-secondary btn-sm" data-doc-add-credit>افزودن ماندهٔ معوق</button>':'<button type="button" class="btn btn-secondary btn-sm" data-doc-add-method>افزودن روش تسویه</button>'}</div></section>
  ${noEdit?'<p class="document-edit-error" role="alert">مهلت ۷ روزه پایان یافته یا زمان صدور ثبت نشده است؛ فقط مدیر سیستم مجاز به ویرایش است.</p>':''}
  <div class="modal-actions"><button type="button" class="btn btn-secondary" data-action="close-modal">بستن</button><button type="submit" class="btn btn-primary" ${noEdit?'disabled':''}>${icon('check',15)} ${review?'تأیید بازبینی و ثبت نهایی':'ذخیره ویرایش فاکتور'}</button></div>
 </form>`;
}
function documentEditPaymentMethods(form){
 return [...form.querySelectorAll('[data-doc-method-row]')].map(row=>{
  const value=selector=>row.querySelector(selector)?.value||'';
  const amount=documentEditNumber(value('[data-doc-method-amount]'));
  const type=value('[data-doc-method-type]');
  if((amount===null||amount===0)&&!['GIFT','CONSUMPTION'].includes(type))return null;
  return {type,amount,deviceId:value('[data-doc-device]'),reference:value('[data-doc-reference]'),bank:value('[data-doc-bank]'),checkNumber:value('[data-doc-check]'),dueDate:value('[data-doc-due]'),reason:value('[data-doc-reason]')};
 }).filter(Boolean);
}
function documentEditRecalc(form){
 if(!form)return;
 let subtotal=0,returns=0,invalid=false;
 for(const row of form.querySelectorAll('[data-doc-invoice-line]')){
  const kg=Number(row.dataset.kg),returnKg=Number(row.dataset.returnKg||0),price=documentEditNumber(row.querySelector('[data-doc-unit-price]')?.value);
  if(price===null||!Number.isSafeInteger(price)||price<0||(kg>0&&price<=0)){invalid=true;}
  const unit=Number.isFinite(price)?price:0,amount=Math.round(Math.max(0,kg-returnKg)*unit);
  subtotal+=Math.round(kg*unit);returns+=Math.round(returnKg*unit);
  const total=row.querySelector('[data-doc-line-total]');if(total)total.textContent=money(amount);
 }
 const discount=documentEditNumber(form.querySelector('[data-doc-discount]')?.value),additions=documentEditNumber(form.querySelector('[data-doc-additions]')?.value);
 if(discount===null||additions===null||!Number.isSafeInteger(discount)||!Number.isSafeInteger(additions)||discount<0||additions<0)invalid=true;
 const gross=subtotal-(Number(discount)||0)+(Number(additions)||0),normalTotal=Math.max(0,gross-returns),deposit=Number(form.dataset.deposit||0);
 const rows=[...form.querySelectorAll('[data-doc-method-row]')],special=rows.filter(row=>['GIFT','CONSUMPTION'].includes(row.querySelector('[data-doc-method-type]')?.value)),vouchers=rows.filter(row=>row.querySelector('[data-doc-method-type]')?.value==='EMPLOYEE_VOUCHER');
 const total=special.length?0:normalTotal,due=total-deposit,safeDue=Math.max(0,due),voucherAmount=Number(form.dataset.voucherAmount||0);
 for(const row of rows){const type=row.querySelector('[data-doc-method-type]')?.value,input=row.querySelector('[data-doc-method-amount]');if(!input)continue;input.readOnly=['EMPLOYEE_VOUCHER','GIFT','CONSUMPTION'].includes(type);if(['GIFT','CONSUMPTION'].includes(type))input.value='۰';else if(type==='EMPLOYEE_VOUCHER')input.value=new Intl.NumberFormat('fa-IR').format(Math.min(voucherAmount,safeDue));}
 const methods=documentEditPaymentMethods(form),methodSum=methods.reduce((sum,row)=>sum+Number(row.amount||0),0),gap=due-methodSum;
 if((special.length&&(rows.length!==1||deposit>0))||vouchers.length>1||(vouchers.length&&(!Number.isSafeInteger(voucherAmount)||voucherAmount<=0||safeDue<=0)))invalid=true;
 const accountBase=methods.reduce((sum,row)=>sum+((row.type==='CREDIT'||row.type==='CHECK')?Number(row.amount||0):0),0),net=accountBase+gap-Number(form.dataset.paid||0),pending=Number(form.dataset.pending||0);
 if(methods.some(row=>!Number.isSafeInteger(row.amount)||row.amount<(['GIFT','CONSUMPTION'].includes(row.type)?0:1))||!Number.isSafeInteger(methodSum)||methodSum>1e12)invalid=true;
 const set=(selector,value)=>{const node=form.querySelector(selector);if(node)node.textContent=value;};
 const writeOffRow=form.querySelector('[data-doc-writeoff-row]');if(writeOffRow)writeOffRow.hidden=!special.length;set('[data-doc-writeoff]',money(special.length?normalTotal:0));const voucherHint=form.querySelector('[data-doc-voucher-hint]');if(voucherHint)voucherHint.hidden=!vouchers.length;
 set('[data-doc-subtotal]',money(subtotal));set('[data-doc-returns]',money(returns));set('[data-doc-total]',money(total));set('[data-doc-due]',money(safeDue));set('[data-doc-method-sum]',money(methodSum));
 form.dataset.due=String(safeDue);form.dataset.invalid=invalid?'1':'0';
 const message=form.querySelector('[data-doc-method-message]');
 if(message){message.className=!invalid&&pending<=Math.max(0,net)?'is-balanced':'is-unbalanced';message.textContent=invalid?'قیمت و روش‌ها را بررسی کنید؛ اهدائی یا مصرفی باید تنها روش و بدون بیعانه باشد و بن معتبر تنظیم شده باشد.':pending>Math.max(0,net)?'مانده با چک در انتظار سازگار نیست؛ ابتدا وضعیت چک را بررسی کنید.':net>0?`بدهکار این فاکتور پس از اصلاح: ${money(net)}`:net<0?`بستانکار این فاکتور پس از اصلاح: ${money(-net)}`:'این فاکتور پس از اصلاح مانده ندارد.';}
 const submit=form.querySelector('[type="submit"]');if(submit)submit.disabled=form.dataset.canEdit!=='1'||invalid||pending>Math.max(0,net);

}
function documentEditBindMethodRow(row,devices,review){
 const type=row.querySelector('[data-doc-method-type]');
 type?.addEventListener('change',()=>{const current={type:type.value,amount:row.querySelector('[data-doc-method-amount]')?.value||''};const host=row.querySelector('[data-doc-method-extra]');if(host)host.innerHTML=documentEditMethodDetails(current,devices,false);documentEditRecalc(row.closest('form'));});
 row.querySelector('[data-doc-method-amount]')?.addEventListener('input',()=>documentEditRecalc(row.closest('form')));
}
function documentEditAddMethod(form,devices,review,type='CASH',amount=''){
 const host=form.querySelector('#documentEditMethods');if(!host)return;
 if(host.querySelectorAll('[data-doc-method-row]').length>=20)return toast('حداکثر ۲۰ ردیف تسویه مجاز است.');
 host.insertAdjacentHTML('beforeend',documentEditMethodRow({type,amount,...(type==='CREDIT'&&review?{reason:'ماندهٔ ناشی از بازبینی فاکتور'}:{})},devices,review));
 documentEditBindMethodRow(host.lastElementChild,devices,review);documentEditRecalc(form);
}
function documentEditFillCredit(form,devices){
 const due=Number(form.dataset.due||0),methods=documentEditPaymentMethods(form),sum=methods.reduce((total,row)=>total+Number(row.amount||0),0),gap=due-sum;
 if(!gap)return;
 const host=form.querySelector('#documentEditMethods'),credits=[...host.querySelectorAll('[data-doc-method-row]')].filter(row=>row.querySelector('[data-doc-method-type]')?.value==='CREDIT');
 if(gap>0){
  if(credits.length){const input=credits.at(-1).querySelector('[data-doc-method-amount]'),value=documentEditNumber(input.value)||0;input.value=new Intl.NumberFormat('fa-IR').format(value+gap);}
  else documentEditAddMethod(form,devices,true,'CREDIT',String(gap));
 }else{
  let remove=-gap;
  for(const row of credits.reverse()){
   const input=row.querySelector('[data-doc-method-amount]'),value=documentEditNumber(input.value)||0,take=Math.min(value,remove);input.value=String(value-take);remove-=take;if(remove<=0)break;
  }
  if(remove>0)return toast('دریافت واقعی از مبلغ جدید بیشتر است؛ بازپرداخت دستی را جداگانه تعیین تکلیف کنید.');
 }
 documentEditRecalc(form);
}
function documentEditRefreshSalesPane(data){if(app.page!=='sales')return;const tab=app.sub.sales;if(tab==='settlement'||tab==='stores')paintSalesPaneV29(tab,data);}
async function salesInvoiceEditOpen(orderId,paymentId){
 try{
  const [data,deviceResult]=await Promise.all([api(`/api/sales/orders/${encodeURIComponent(orderId)}/invoices/${encodeURIComponent(paymentId)}/edit`),api('/api/payment-devices').catch(()=>({devices:[]}))]);
  app.documentEditInvoice={data,devices:deviceResult.devices||[]};
  openModal(data.edit?.status==='PENDING_SALES_REVIEW'?'بازبینی فاکتور پس از اصلاح انبار':'ویرایش فاکتور',documentEditInvoiceHtml(data,app.documentEditInvoice.devices));
  $('#modal .modal-card')?.classList.add('document-edit-modal');
  const form=$('#salesInvoiceEditForm');if(!form)return;
  form.dataset.deposit=String(data.payment.depositAmount||0);
  form.dataset.voucherAmount=String(data.voucherAmount||0);
  const review=form.dataset.review==='1';
  form.querySelectorAll('[data-doc-method-row]').forEach(row=>documentEditBindMethodRow(row,app.documentEditInvoice.devices,review));
  form.addEventListener('input',event=>{if(event.target.matches('[data-doc-unit-price],[data-doc-discount],[data-doc-additions],[data-doc-method-amount]')){transportFormatMoneyInput(event.target);documentEditRecalc(form);}});
  form.addEventListener('click',event=>{
   const button=event.target.closest('[data-doc-fill-credit],[data-doc-add-credit],[data-doc-add-method],[data-doc-remove-method]');if(!button)return;
   if(button.matches('[data-doc-fill-credit]')){documentEditFillCredit(form,app.documentEditInvoice.devices);return;}
   if(button.matches('[data-doc-add-credit]')){documentEditAddMethod(form,app.documentEditInvoice.devices,true,'CREDIT','');return;}
   if(button.matches('[data-doc-add-method]')){documentEditAddMethod(form,app.documentEditInvoice.devices,false,'CASH','');return;}
   const row=button.closest('[data-doc-method-row]');if(row&&row.dataset.protectedReceipt!=='1'){row.remove();documentEditRecalc(form);}
  });
  form.addEventListener('submit',async event=>{
   event.preventDefault();if(form.dataset.canEdit!=='1')return;
   documentEditRecalc(form);if(form.dataset.invalid==='1'||form.querySelector('[type=submit]').disabled)return toast('مقادیر مالی یا وضعیت چک را بررسی کنید.');
   const due=Number(form.dataset.due||0),settlementMethods=documentEditPaymentMethods(form);
   if(settlementMethods.some(row=>!Number.isSafeInteger(row.amount)||row.amount<(['GIFT','CONSUMPTION'].includes(row.type)?0:1)))return toast('مبلغ روش تسویه معتبر نیست.');
   const items=[...form.querySelectorAll('[data-doc-invoice-line]')].map(row=>({itemId:row.dataset.itemId,unitPrice:documentEditNumber(row.querySelector('[data-doc-unit-price]')?.value)}));
   if(items.some(row=>row.unitPrice===null||!Number.isSafeInteger(row.unitPrice)))return toast('قیمت همهٔ اقلام باید مبلغ صحیح ریال باشد.');
   const body={items,expectedVoucherAmount:Number(form.dataset.voucherAmount||0),discountAmount:documentEditNumber(form.querySelector('[data-doc-discount]')?.value),additionsAmount:documentEditNumber(form.querySelector('[data-doc-additions]')?.value),settlementMethods};
   const button=form.querySelector('[type="submit"]');button.disabled=true;
   try{
    const result=await api(`/api/sales/orders/${encodeURIComponent(orderId)}/invoices/${encodeURIComponent(paymentId)}`,{method:'PUT',body:JSON.stringify(body)});
    closeModal();toast(review?'بازبینی فروش ثبت شد؛ سوابق قبلی حفظ شدند. هیچ وجهی جابه‌جا نشد.':'ویرایش فاکتور ثبت شد؛ هیچ وجهی جابه‌جا نشد.');
    if(app.page==='sales'&&app.sub.sales==='settlement')await salesSettlementRefresh();else{const refreshed=await fetchSalesCache(true);documentEditRefreshSalesPane(refreshed);}await refreshIndicators();
    return result;
   }catch(error){button.disabled=false;toast(error.message);}
  });
  documentEditRecalc(form);
 }catch(error){toast(error.message);}
}
async function salesWarehouseEditRequestOpen(orderId,paymentId){
 const order=(app.salesSettlementPages?Object.values(app.salesSettlementPages.lists).flatMap(list=>list.records.map(record=>record.order)):[]).find(row=>row.id===orderId)||(app.salesCache?.orders||[]).find(row=>row.id===orderId),payment=[...(order?.payments||[]),...(order?.payment?[order.payment]:[])].find(row=>row?.id===paymentId);
 const orderLabel=order?.orderNo?fa(order.orderNo):'—',invoiceLabel=payment?.invoiceNumber?fa(payment.invoiceNumber):'—';
 openModal('ارجاع اصلاح وزن یا محصول به انبار',`<form id="warehouseDocumentRequestForm" class="document-edit-form document-edit-request-form" data-order-id="${esc(orderId)}" data-payment-id="${esc(paymentId)}">
  <section class="document-edit-notice"><div><b>ارجاع از فروش به انبار</b><span>سفارش ${esc(orderLabel)} • فاکتور ${esc(invoiceLabel)}</span></div><p>این اقدام فقط درخواست اصلاح وزن یا محصول ایجاد می‌کند. تحویل فیزیکی، تسویه، خروج و دریافت‌های واقعی حذف یا دوباره اجرا نمی‌شوند. پس از اصلاح، فاکتور برای بازبینی مانده به فروش برمی‌گردد.</p></section>
  <label class="document-edit-request-reason"><span>دلیل ارجاع (الزامی)</span><textarea name="reason" maxlength="300" required rows="3" placeholder="برای نمونه: وزن ثبت‌شده با وزن تأییدشدهٔ تحویل مغایرت دارد"></textarea></label>
  <div class="modal-actions"><button type="button" class="btn btn-secondary" data-action="close-modal">انصراف</button><button type="submit" class="btn btn-primary">${icon('scale',15)} ارسال به صف اصلاح انبار</button></div>
 </form>`);
 $('#modal .modal-card')?.classList.add('document-edit-modal');
 const form=$('#warehouseDocumentRequestForm');if(!form)return;
 form.addEventListener('submit',async event=>{
  event.preventDefault();const reason=form.elements.reason.value.trim();if(!reason)return toast('دلیل ارجاع را وارد کنید.');
  const button=form.querySelector('[type="submit"]');button.disabled=true;
  try{
   await api(`/api/sales/orders/${encodeURIComponent(orderId)}/invoices/${encodeURIComponent(paymentId)}/warehouse-edit`,{method:'POST',body:JSON.stringify({reason})});
   closeModal();toast('درخواست اصلاح به انبار ارجاع شد؛ سند تا تکمیل اصلاح از فهرست نهایی جدا شده است.');
   if(app.page==='sales'&&app.sub.sales==='settlement')await salesSettlementRefresh();else{const refreshed=await fetchSalesCache(true);documentEditRefreshSalesPane(refreshed);}await refreshIndicators();
  }catch(error){button.disabled=false;toast(error.message);}
 });
}
function warehouseEditLineHtml(line,index,products,weightOnly=false){
 const current=products.find(row=>row.id===line.productId),productOptions=(line.productId?`<option value="${esc(line.productId)}" selected>${esc(current?.name||line.productName||'محصول قبلی')}${current?.quickCode?` — ${esc(current.quickCode)}`:''}${current?'':' — غیرفعال؛ حفظ محصول فعلی'}</option>`:'<option value="" selected disabled>محصول قبلی نامشخص است</option>')+products.filter(row=>row.id!==line.productId).map(product=>`<option value="${esc(product.id)}">${esc(product.name)}${product.quickCode?` — ${esc(product.quickCode)}`:''}</option>`).join('');
 const weight=Number(line.deliveredKg),out=!!line.outOfStock;
 const weights=Array.isArray(line.weighings)&&line.weighings.length?`<details class="document-edit-old-weighings"><summary>سوابق توزین قبلی</summary>${whDocumentTares(line)}</details>`:'';
 return `<tr data-wh-edit-line data-item-id="${esc(line.itemId)}" data-out-of-stock="${out?'1':'0'}"><td data-label="ردیف">${fa(index+1)}</td><td data-label="قلم فعلی"><div class="document-edit-line-name"><b>${esc(line.productName||'—')}</b><small>${out?'ناموجود — وضعیت موجودی قفل است':`${qty(line.deliveredKg)} کیلوگرم`} · درخواست ${esc(line.description||'')}</small>${weights}</div></td><td data-label="محصول"><label><span class="bt-caption">محصول جایگزین برای ${esc(line.productName||'قلم')}</span><select data-wh-edit-product required ${weightOnly?'disabled title="پس از تحویل محصول سند قفل است"':''}>${productOptions}</select></label></td><td data-label="وزن نهایی (کیلوگرم)"><label><span class="bt-caption">وزن نهایی ${esc(line.productName||'قلم')} (کیلوگرم)</span><input data-wh-edit-weight type="number" inputmode="decimal" min="0.001" step="0.001" max="100000" value="${out?'':Number.isFinite(weight)?String(weight):''}" ${out?'disabled':''} ${out?'':'required'}></label> <button type="button" class="btn btn-secondary btn-sm" data-edit-weighing ${out?'disabled':''}>جزئیات وزن‌کشی</button></td></tr>`;
}
async function warehouseDocumentEditOpen(orderId,paymentId){
 try{
  const data=await api(`/api/warehouse/document-edits/${encodeURIComponent(orderId)}/${encodeURIComponent(paymentId)}`);
  const items=Array.isArray(data.edit?.items)?data.edit.items:[],products=Array.isArray(data.products)?data.products:[];
  app.warehouseDocumentEdit={orderId,paymentId,data};
  const run=data.edit?.run?` • سرویس ${data.edit.run===2?'دوم':'اول'}`:'';
  const title=data.orderType==='STORE'?'اصلاح سند وزنی فروشگاه':'اصلاح سند انبار';
  openModal(title,`<form id="warehouseDocumentEditForm" class="document-edit-form warehouse-document-edit-form" data-order-id="${esc(orderId)}" data-payment-id="${esc(paymentId)}" data-order-type="${esc(data.orderType||'')}">
   <section class="document-edit-notice is-review"><div><b>${esc(data.orderType==='STORE'?'سند فروشگاه':'سفارش')} ${esc(fa(data.orderNo||'—'))} • سند ${esc(fa(data.edit?.warehouseDocumentNo||data.invoiceNumber||'—'))}${run}</b><span>ارجاع از فروش: ${esc(data.edit?.reason||'اصلاح وزن یا محصول')}</span></div><p>${data.weightOnly?'پس از تحویل فقط وزن قابل اصلاح است؛ محصول قفل است.':'فقط محصول و وزن قابل اصلاح‌اند.'} وضعیت موجودی، تحویل فیزیکی، تسویه و خروج قفل هستند. ${data.weightOnly&&data.orderType==='STORE'?'پس از ثبت، فروشگاه دریافت سند اصلاح‌شده را جداگانه تأیید می‌کند.':'تغییر وزن، دریافت‌های قبلی را دست‌نخورده نگه می‌دارد و فاکتور را برای بازبینی به فروش برمی‌گرداند.'}</p></section>
   <section class="document-edit-section"><header><div><b>اقلام سند</b><small>وزن با حداکثر سه رقم اعشار ثبت می‌شود؛ وزن صفر برای قلم موجود مجاز نیست.</small></div></header><div class="bt-table-wrap"><table class="bt-table document-edit-warehouse-table"><caption class="bt-caption">اقلام اصلاح سند انبار</caption><thead><tr><th scope="col">ردیف</th><th scope="col">قلم فعلی</th><th scope="col">محصول</th><th scope="col">وزن نهایی (کیلوگرم)</th></tr></thead><tbody>${items.map((line,index)=>warehouseEditLineHtml(line,index,products,data.weightOnly)).join('')||'<tr><td colspan="4">قلمی برای اصلاح وجود ندارد.</td></tr>'}</tbody></table></div></section>
   ${whGeneralPrintControls()}<label class="document-edit-print-merge"><input type="checkbox" data-wh-edit-merge ${data.orderType==='STORE'?'checked':''}> ادغام محصولات هم‌نام در چاپ</label>
   <div class="modal-actions bt-standard-actions"><button type="button" class="btn btn-secondary" data-action="close-modal">انصراف</button><button type="submit" class="btn btn-primary" ${items.length?'':'disabled'}>${icon('check',15)} ثبت اصلاح و چاپ سند</button></div>
  </form>`);
  $('#modal .modal-card')?.classList.add('document-edit-modal');
  const form=$('#warehouseDocumentEditForm');if(!form)return;
  whBindCorrectionWeighings(form,items,[], '[data-wh-edit-weight]', '[data-edit-weighing]');
  form.addEventListener('submit',async event=>{
   event.preventDefault();const corrected=[];
   for(const row of form.querySelectorAll('[data-wh-edit-line]')){
    const itemId=row.dataset.itemId,productId=row.querySelector('[data-wh-edit-product]')?.value||'',outOfStock=row.dataset.outOfStock==='1';
    const raw=row.querySelector('[data-wh-edit-weight]')?.value||'';
    if(!productId)return toast('برای همهٔ اقلام یک محصول فعال انتخاب کنید.');
    let deliveredKg=0;
    if(!outOfStock){deliveredKg=Number(raw);if(!Number.isFinite(deliveredKg)||deliveredKg<0.001||Math.abs(deliveredKg*1000-Math.round(deliveredKg*1000))>1e-7)return toast('وزن هر قلم موجود باید بیشتر از صفر و حداکثر سه رقم اعشار باشد.');}
    const input=row.querySelector('[data-wh-edit-weight]');
    corrected.push({itemId,productId,deliveredKg,outOfStock,...(whWeighingDrafts.has(input)?{weighings:whWeightPayload(input)}:{})});
   }
   const button=form.querySelector('[type="submit"]'),printOptions=whGeneralPrintRead(form),merge=!!form.querySelector('[data-wh-edit-merge]')?.checked;button.disabled=true;
   let result;
   try{result=await api(`/api/warehouse/document-edits/${encodeURIComponent(orderId)}/${encodeURIComponent(paymentId)}`,{method:'PUT',body:JSON.stringify({items:corrected})});}
   catch(error){button.disabled=false;toast(error.message);return;}
   // The mutation has committed: never repeat it just because printing fails.
   const run=data.orderType==='STORE'?Number(data.edit?.run):0;
   let document=result.warehouseDocument;
   openModal('اصلاح سند ثبت شد',`<p>اصلاح سند انبار ثبت شد${data.orderType==='STORE'?'':' و برای بازبینی به فروش ارسال شد'}. این نسخه جایگزین سند و امضای تحویل فیزیکی اولیه نیست.</p><p data-wh-corrected-print-status role="status">سند اصلاح‌شده برای چاپ باز می‌شود.</p><div class="modal-actions bt-standard-actions"><button type="button" class="btn btn-secondary" data-action="close-modal">بستن</button><button type="button" class="btn btn-primary" data-wh-corrected-print>${icon('receipt',15)} چاپ دوباره سند اصلاح‌شده</button></div>`);
   const modal=$('#modal'),status=modal.querySelector('[data-wh-corrected-print-status]');
   const print=async()=>{
    const retry=modal.querySelector('[data-wh-corrected-print]');if(retry)retry.disabled=true;
    try{
     if(data.orderType==='STORE'&&![1,2].includes(run))throw new Error('شماره سرویس سند مشخص نیست.');
     if(!document){const response=await api(run?`/api/warehouse/store-documents/${encodeURIComponent(orderId)}/${run}`:`/api/warehouse/delivered/${encodeURIComponent(orderId)}`);document=run?response.document:response.order;}
     if(!document||!Array.isArray(run?document.lines:document.items))throw new Error('سند اصلاح‌شده در دسترس نیست.');
     const printDocument={...document,...(result.edit?.status==='PENDING_SALES_REVIEW'?{warehouseCorrectionPendingReview:true}:{})};
     whPrintDocument(printDocument,run,merge,printOptions);if(status)status.textContent='سند اصلاح‌شده برای چاپ باز شد.';
    }catch(error){if(status)status.textContent='اصلاح ثبت شد، اما چاپ باز نشد. بدون ثبت دوباره، چاپ را تکرار کنید.';toast(error.message||'باز کردن چاپ ناموفق بود.');}
    finally{if(retry)retry.disabled=false;}
   };
   modal.querySelector('[data-wh-corrected-print]').addEventListener('click',print);void print();
   void refreshIndicators().catch(()=>{});
   if(app.page==='warehouse'){
    if(app.wh38.phase==='document-edits')void whDocumentEditsPaint($('#wh38Body'));
    else if(data.orderType==='STORE')void loadWhStoreDocuments();
    else if(app.wh38.phase==='delivered')void whDeliveredLoad();
    else if(app.wh38.phase==='history')void loadWhStoreHistory();
   }
   return result;
  });
 }catch(error){toast(error.message);}
}
function stlEmptyHtml(){
  return `<div class="stl-empty"><div class="stl-empty-ico">${icon('receipt',26)}</div><b>یک سفارش از فهرست انتخاب کنید</b><span>بعد از انتخاب، قیمت‌گذاری اقلام و ثبت تسویه در همین بخش انجام می‌شود.</span></div>`;
}
function stlRowHtml(o){
  return window.BTSettlementRenderers.row(o);
}
function stlFormHtml(o){
  return window.BTSettlementRenderers.form(o);
}

/* ---------- تب ۵: سفارش‌های روزهای آتی ---------- */

// One edit action per eligible service opens the shared correction request.
function storeProductCorrectionButtons(o){
 return (o.storeOrderKind==='PARTIAL'?[1]:[1,2]).filter(run=>{
  const key=String(run),sh=run===1?o.storeRunOps?.r1Shipment:o.storeRunOps?.r2Shipment,dispatches=[...(o.dispatchRuns||[]),...(o.dispatches||[]),o.dispatch].filter(d=>Number(d?.run)===run),dispatch=dispatches[0];
  return !!((['SCHEDULED_REMOTE','WAREHOUSE_PENDING','WAREHOUSE_PREPARING'].includes(o.status)&&(o.items||[]).some(i=>!['CANCELLED','OUT_OF_STOCK'].includes(i.itemStatus)&&(run===1?!i.movedToR2:!!i.movedToR2)))||(o.storeRun?.items||[]).some(i=>Number(run===1?i.r1Kg:i.r2Kg)>0)||sh?.itemIds?.length||Object.keys(sh?.weights||{}).length||o.transportHandovers?.[key]?.document?.lines?.length||dispatch?.shipmentItemIds?.length||Object.keys(dispatch?.shipmentWeights||{}).length);
 }).map(run=>{const d=[...(o.dispatchRuns||[]),...(o.dispatches||[]),o.dispatch].filter(x=>Number(x?.run)===run),trip=o.transportStoreTrips?.[String(run)],received=o.transportWorkflow===1?(!!trip?.storeReceiptConfirmedAt||trip?.status==='CLOSED'):(!!o.storeReceiptConfirmedAt||d.some(x=>!!x.storeReceiptConfirmedAt));return `<button type="button" class="btn btn-secondary btn-sm" data-store-product-edit="${run}" data-received="${received?'1':'0'}">ویرایش ${o.storeOrderKind==='PARTIAL'?'محموله':`سرویس ${run===1?'اول':'دوم'}`}</button>`;}).join('');
}
async function openStoreProductCorrection(id,run){return openStaffStoreWeightRequest(id,run);}
function futureOrderRowsV25(orders){
 const hasDeliveryDate=(orders||[]).some(showFutureDeliveryDate);
 const rows=(orders||[]).map(o=>`<tr class="fx-table-row" data-order="${esc(o.id)}">
  <td data-label="مشتری"><div class="fx-customer"><span class="bt-cell-main" title="${esc(storeAwareOrderName(o))}">${esc(storeAwareOrderName(o))}</span><small class="bt-cell-sub" dir="ltr">${esc(storeAwareOrderPhone(o)||'—')}</small></div></td>
  <td data-label="شماره سفارش"><span dir="ltr">${esc(fa(o.orderNo||'—'))}</span></td>
  <td data-label="وضعیت"><div class="fx-status">${badge(o.status)} ${sdTypeBadge(o)}${o.futureOverdue?'<span class="badge orange" data-future-overdue>تاریخ‌گذشته · نیازمند بررسی</span>':''}${o.pickupCancellation?.status==='PENDING_SALES'?'<span class="badge orange" data-future-cancellation>انصراف در انتظار تأیید فروش</span>':''}</div></td>
  <td data-label="اقلام">${qty(activeItemsOf(o).length)} قلم</td>
  ${hasDeliveryDate?`<td data-label="تاریخ تحویل">${showFutureDeliveryDate(o)?esc(dateLabel(o.deliveryDate)):'—'}</td>`:''}
  <td data-label="موعد کاری">${o.scheduledBusinessDay?esc(dateLabel(o.scheduledBusinessDay)):'نامشخص'}</td>
  <td data-label="تاریخ ثبت">${esc(formatDateTime24(o.createdAt))}</td>
  <td data-label="مقصد">${esc(o.dispatchPlace||'ثبت نشده')}</td>
  <td data-label="بیعانه">${o.deposit?esc(money(o.deposit.amount)):'—'}</td>
  <td data-label="عملیات" class="bt-col-actions"><button type="button" class="btn btn-secondary btn-sm" data-action="order-details" data-future-order-details data-id="${esc(o.id)}">${icon('eye',13)} جزئیات سفارش</button></td></tr>`).join('');
 const empty=`<tr class="future-empty-row"><td colspan="${hasDeliveryDate?10:9}" class="future-empty-cell">${sdEmpty('calendar','سفارشی برای روزهای آینده برنامه‌ریزی نشده است','سفارش‌های آینده پس از ثبت در این تقویم قرار می‌گیرند.')}</td></tr>`;
 return `<div class="bt-table-wrap"><table class="bt-table future-order-table"><caption class="bt-caption">سفارش‌های آینده</caption><thead><tr><th scope="col">مشتری</th><th scope="col">شماره سفارش</th><th scope="col">وضعیت</th><th scope="col">اقلام</th>${hasDeliveryDate?'<th scope="col">تاریخ تحویل</th>':''}<th scope="col">موعد کاری</th><th scope="col">تاریخ ثبت</th><th scope="col">مقصد</th><th scope="col">بیعانه</th><th scope="col">عملیات</th></tr></thead><tbody>${rows||empty}</tbody></table></div>`;
}

function futureFormV38(orders){
  const future=salesFutureOrders(orders||[]);
  return `<div class="fx-grid fx-future-layout"><section class="fx-form fx-future-form">
    <div class="fx-card">
      <div class="fx-card-head"><span class="fx-ico">${icon('calendar',16)}</span><h3>ثبت سفارش برنامه‌ریزی‌شده</h3><span class="fx-list-count">${qty(future.length)} برنامه فعال</span></div>
      <div class="fx-card-body fx-body-compact"><p class="fx-intro">مشتری، تاریخ تحویل و اقلام را وارد کنید؛ سفارش در شروع روز کاری تحویل خودکار وارد صف انبار می‌شود.</p>
        <form id="futureOrderFormV25" class="fx-form fx-form-compact">
          ${salesCustomerPickerHtml('future')}
          <div class="fx-grid-2 future-contact-grid-v40 fx-top-grid">
            <div class="field future-contact-field-v40 contact-field-v41"><label for="futureCustomerName">نام مشتری</label><div class="input-shell"><span>${icon('user',16)}</span><input id="futureCustomerName" name="name" required placeholder="نام و نام خانوادگی"></div></div>
            <div class="field future-contact-field-v40 contact-field-v41"><label for="futureCustomerPhone">شماره تماس</label><div class="input-shell"><span>${icon('phone',16)}</span><input id="futureCustomerPhone" name="phone" required inputmode="tel" placeholder="۰۹۱۲ ..."></div></div>
            ${jalaliInput('تاریخ تحویل','deliveryDate','',true)}
            ${app.features?.experimentalTransport?deliveryModeInputHtml('future'):''}
            <div class="field fx-addr-field" data-sales-dispatch-place><label for="futureDispatchPlace">محل ارسال</label><div class="input-shell"><span>${icon('truck',16)}</span><input id="futureDispatchPlace" name="dispatchPlace" required placeholder="آدرس یا محل ارسال"></div></div>
          </div>
          <p class="subtle">سفارش از شروع روز کاری تحویل (ساعت ۱۷ روز قبل) وارد کارتابل انبار می‌شود.</p>
          <div class="sd-lines-head fx-lines-head"><h3>اقلام سفارش</h3></div>
          <div id="future-lines" class="sd-lines"></div>
          <div class="fx-lines-add">
            <button type="button" class="btn btn-secondary btn-sm" data-action="future-add-line">${icon('plus',15)} افزودن قلم جدید</button>
            <small>واحدهای مجاز: کیلوگرم، بسته، عدد، کارتن</small>
          </div>
          <div class="field future-note-v40 fx-note"><label for="futureNotes">یادداشت و توضیحات</label><textarea name="notes" maxlength="1000" rows="1" id="futureNotes" placeholder="هماهنگی، بسته‌بندی، محدودیت تحویل یا نکته مهم..."></textarea></div>
          ${depositEntryHtml()}
          <div class="fx-foot fx-foot-compact">
            <button type="submit" class="btn btn-primary">${icon('send',16)} ثبت برنامه ارسال</button>
            <button type="reset" class="btn btn-secondary">${icon('refresh',15)} پاک کردن فرم</button>
          </div>
        </form>
      </div>
    </div>
  </section>
  <section class="fx-card fx-future-registered"><div class="fx-card-head"><span class="fx-ico" style="background:var(--purple-bg);color:var(--purple)">${icon('calendar',16)}</span><h3>سفارش‌های ثبت‌شده</h3><span class="fx-list-count">${qty(future.length)} مورد</span></div>
    <div class="fx-card-body"><div id="futureOrderListV25" class="fx-list-grid">${futureOrderRowsV25(future)}</div></div>
  </section><section class="fx-card deposit-refund-panel"><div class="fx-card-head"><h3>استرداد بیعانه سفارش‌های لغوشده</h3></div><div class="fx-card-body" id="depositRefundList">در حال دریافت…</div></section></div>`;
}
window.renderSalesFutureV25=function(orders){ return futureFormV38(orders); };
function renderSalesStoreDeliveryDetails(o,finalized=false){
 const d=o.dispatch||{}, lines=Array.isArray(d.lines)?d.lines:[];
 const rows=lines.map((l,i)=>`<tr><td data-label="ردیف">${fa(String(i+1))}</td><td data-label="محصول">${esc(l.productName||'قلم')}</td><td data-label="تحویلی">${qty(l.deliveredKg)} کیلوگرم</td><td data-label="مرجوعی">${qty(l.returnKg||0)} کیلوگرم</td><td data-label="کسری">${qty(l.shortageKg||0)} کیلوگرم</td><td data-label="علت">${esc(l.reason||'—')}</td></tr>`).join('');
 const confirmed=d.storeReceiptConfirmedAt||(!d.run&&o.storeReceiptConfirmedAt);
 return `<article class="sales-store-delivery-details"><div class="sales-delivery-card-head"><div><span class="order-code">${esc(fa(o.orderNo||'—'))}</span><h3>${esc(o.storeName||'فروشگاه')}</h3></div><span class="badge blue">${o.storeOrderKind==='PARTIAL'?'سفارش جزئی':d.run?`سرویس ${d.run===2?'دوم':'اول'}`:'محموله'} — بدون مبلغ</span></div><div class="sales-delivery-meta"><span><small>راننده</small><b>${esc(d.driverName||'—')}</b></span><span><small>پلاک</small>${plateViewHtml(d.driverPlate,'—',true)}</span><span><small>زمان تحویل</small><b>${esc(formatDateTime24(d.deliveredAt))}</b></span><span><small>تأیید دریافت فروشگاه</small><b>${confirmed?`دریافت توسط فروشگاه تأیید شد • ${esc(formatDateTime24(confirmed))}`:'در انتظار تأیید'}</b></span></div><div class="bt-table-wrap"><table class="bt-table sales-store-delivery-items-table"><caption class="bt-caption">اقلام تحویل فروشگاه</caption><thead><tr><th scope="col">ردیف</th><th scope="col">محصول</th><th scope="col">تحویلی</th><th scope="col">مرجوعی</th><th scope="col">کسری</th><th scope="col">علت</th></tr></thead><tbody>${rows||'<tr><td colspan="6">اقلام تحویل ثبت نشده است.</td></tr>'}</tbody></table></div>${d.note?`<p class="sales-delivery-note">${esc(d.note)}</p>`:''}<footer class="sales-delivery-actions">${finalized?`<span class="sales-finalized-stamp">ثبت نهایی ${esc(formatDateTime24(d.salesFinalizedAt||d.closedAt))}</span>`:`<button type="button" class="btn btn-primary" data-action="sales-finalize-driver-delivery" data-id="${esc(o.id)}">تأیید نهایی فروش</button>`}</footer></article>`;
}
function renderSalesDeliveryCardV38(o, finalized = false) {
  if(o.orderType==='STORE')return renderSalesStoreDeliveryDetails(o,finalized);
  const d=o.dispatch||{};
  const lines=d.lines||[];
  const sum=(key)=>lines.reduce((n,line)=>n+Number(line[key]||0),0);
  const gross=Number(d.grossAmount??d.approvedTotalAmount??o.payment?.grossAmount??o.payment?.totalAmount??0);
  const returnDeduction=Number(d.returnDeduction??o.payment?.returnDeduction??0);
  const payable=Number(d.amountDue??o.payment?.totalAmount??Math.max(0,gross-returnDeduction));
  const paymentLabels={CASH:'نقدی',POS:'پوز',CARD_TRANSFER:'کارت‌به‌کارت',CHECK:'چک',CREDIT:'معوق'};
  const paymentRows=(d.settlementMethods||o.payment?.settlementMethods||[]).map((m,i)=>{const details=[m.deviceSnapshot?`دستگاه ${m.deviceSnapshot.title} • پایانه ${m.deviceSnapshot.terminalNumber} • ${m.deviceSnapshot.bank}`:'',m.bank?`بانک ${m.bank}`:'',m.reference?`پیگیری ${m.reference}`:'',m.checkNumber?`چک ${m.checkNumber}`:'',m.dueDate?`سررسید ${fa(m.dueDate)}`:'',m.type!=='CREDIT'&&m.reason?`علت: ${m.reason}`:'',m.checkStatus?`وضعیت چک: ${m.checkStatus==='PENDING'?'در انتظار وصول':m.checkStatus}`:''].filter(Boolean).join(' • ');return `<tr><td>${fa(String(i+1))}</td><td><b>${esc(paymentLabels[m.type]||m.type||'—')}</b></td><td>${money(m.amount)}</td><td>${esc(details||'—')}</td></tr>`}).join('');
  const paymentCount=(d.settlementMethods||o.payment?.settlementMethods||[]).length;
  const lineRows=lines.map((line,i)=>`<tr><td data-label="ردیف">${fa(String(i+1))}</td><td data-label="محصول">${esc(line.productName||'قلم')}</td><td data-label="تحویلی">${qty(line.deliveredKg)} کیلو</td><td data-label="فی">${money(line.unitPrice||0)}</td><td data-label="مرجوعی">${qty(line.returnKg)}</td><td data-label="کسری">${qty(line.shortageKg)}</td><td data-label="خالص">${qty(line.netKg)}</td><td data-label="مبلغ">${money(line.grossAmount??Math.round(Number(line.deliveredKg||0)*Number(line.unitPrice||0)))}</td><td data-label="علت">${esc(line.reason||'—')}</td></tr>`).join('');
  return `<article class="sd-panel sales-delivery-card">
    <header class="sales-delivery-card-head"><div><span class="order-code">${esc(fa(o.orderNo||'—'))}</span><h3>${esc(storeAwareOrderName(o))}</h3>${o.orderType==='STORE'?'':`<small>${esc(storeAwareOrderPhone(o))}</small>`}</div><div class="sales-delivery-badges">${d.run?`<span class="badge blue">سرویس ${d.run===2?'دوم':'اول'}</span>`:''}<span class="badge ${finalized?'green':'orange'}">${finalized?(d.status==='CLOSED'?'بسته‌شده؛ سابقه قدیمی':'نهایی‌شده توسط فروش'):'منتظر تأیید فروش'}</span>${o.orderType==='STORE'?`<span class="badge ${(d.storeReceiptConfirmedAt||(!d.run&&o.storeReceiptConfirmedAt))?'green':'orange'}">${(d.storeReceiptConfirmedAt||(!d.run&&o.storeReceiptConfirmedAt))?'دریافت توسط فروشگاه تأیید شد':'منتظر تأیید فروشگاه'}</span>`:''}</div></header>
    <div class="sales-delivery-meta"><span><small>راننده</small><b>${esc(d.driverName||'—')}</b></span><span><small>پلاک</small>${plateViewHtml(d.driverPlate, '—', true)}</span><span><small>زمان تحویل</small><b>${esc(formatDateTime24(d.deliveredAt))}</b></span><span><small>روش‌های ثبت‌شده</small><b>${(d.settlementMethods||o.payment?.settlementMethods||[]).map(x=>paymentLabels[x.type]||x.type).join('، ')|| (d.settlementType==='CASH'?'نقدی':d.settlementType==='CREDIT'?'معوق':'—')}</b></span><span><small>شمارهٔ فاکتور</small><b>${esc(fa(o.payment?.invoiceNumber||'پس از تأیید نهایی فروش'))}</b></span>${o.orderType==='STORE'?`<span><small>تأیید دریافت فروشگاه${d.run?` — محمولهٔ سرویس ${d.run===2?'دوم':'اول'}`:''}</small><b>${(d.storeReceiptConfirmedAt||(!d.run&&o.storeReceiptConfirmedAt))?`تأیید شد • ${esc(formatDateTime24(d.storeReceiptConfirmedAt||o.storeReceiptConfirmedAt))}`:'در انتظار تأیید فروشگاه'}</b></span>`:''}</div>
    <div class="bt-table-wrap"><table class="bt-table sales-delivery-items-table"><caption class="bt-caption">اقلام تحویل مشتری</caption><thead><tr><th scope="col">ردیف</th><th scope="col">محصول</th><th scope="col">تحویلی</th><th scope="col">فی</th><th scope="col">مرجوعی</th><th scope="col">کسری</th><th scope="col">خالص</th><th scope="col">مبلغ</th><th scope="col">علت</th></tr></thead><tbody>${lineRows||'<tr><td colspan="9">جزئیات اقلام تحویل ثبت نشده است.</td></tr>'}</tbody></table></div>
    <div class="sales-delivery-summary"><span><small>${d.fullReturn?'مرجوعی کلی':'مرجوعی'}</small><b>${qty(sum('returnKg'))} کیلو</b></span><span><small>کسری</small><b>${qty(sum('shortageKg'))} کیلو</b></span><span><small>مبلغ اولیه</small><b>${money(gross)}</b></span><span><small>کسر مرجوعی</small><b>${money(returnDeduction)}</b></span><span class="payable"><small>قابل تسویه</small><b>${money(payable)}</b></span></div>
    <details class="sales-delivery-payments"><summary>جزئیات روش‌ها و تراکنش‌های دریافت‌شده${paymentCount?` (${fa(String(paymentCount))} روش)`:''}</summary>${paymentRows?`<div class="table-wrap"><table class="table"><thead><tr><th>#</th><th>روش</th><th>مبلغ</th><th>مشخصات تراکنش</th></tr></thead><tbody>${paymentRows}</tbody></table></div>`:'<div class="empty">جزئیات تراکنش‌ها در این تحویل ثبت نشده است.</div>'}</details>
    ${d.note?`<p class="sales-delivery-note"><b>یادداشت راننده:</b> ${esc(d.note)}</p>`:''}
    <footer class="sales-delivery-actions">${finalized?`<span class="sales-finalized-stamp">ثبت نهایی ${esc(formatDateTime24(d.salesFinalizedAt||d.closedAt))} • ${esc(d.salesFinalizedBy||d.closedBy||'فروش')}</span>`:`<button type="button" class="btn btn-primary btn-lg" data-action="sales-finalize-driver-delivery" data-id="${esc(o.id)}">${icon('check',17)} تأیید نهایی فروش</button>`}</footer>
  </article>`;
}
function renderSalesDeliveryTrackingV18(o) {
  const d=o.dispatch||{};
  const labels={ASSIGNED:'تخصیص‌یافته؛ منتظر اعلام خروج راننده',DRIVER_EXIT_REPORTED:'اعلام خروج راننده؛ منتظر تأیید نگهبانی',IN_TRANSIT:'در مسیر مشتری'};
  return `<article class="sd-panel sales-delivery-card sales-delivery-tracking" data-delivery-order="${esc(o.id)}">
    <header class="sales-delivery-card-head"><div><span class="order-code">${esc(fa(o.orderNo||'—'))}</span><h3>${esc(storeAwareOrderName(o))}</h3>${o.orderType==='STORE'?'':`<small dir="ltr">${esc(storeAwareOrderPhone(o))}</small>`}</div><span class="badge blue">${d.run?`سرویس ${d.run===2?'دوم':'اول'} » `:''}${esc(labels[d.status]||'در حال ارسال')}</span></header>
    <div class="sales-delivery-meta"><span><small>راننده</small><b>${esc(d.driverName||'—')}</b></span><span><small>پلاک</small>${plateViewHtml(d.driverPlate,'—',true)}</span><span><small>زمان تخصیص</small><b>${esc(formatDateTime24(d.assignedAt))}</b></span><span><small>آخرین تغییر</small><b>${esc(formatDateTime24(o.updatedAt||d.assignedAt))}</b></span>${o.orderType==='STORE'?'':`<span><small>مبلغ تأییدشده فروش</small><b>${money(d.approvedTotalAmount||0)}</b></span>`}</div>
    <p class="sales-delivery-note">این سفارش هنوز تحویل مشتری نشده است؛ پس از ثبت تحویل توسط راننده به بخش «منتظر تأیید فروش» منتقل می‌شود.</p>
  </article>`;
}
function renderStoreRunShipmentsPanel(shipments){ // v37.5.0
  const list=Array.isArray(shipments)?shipments:[];
  if(!list.length)return '';
  const chips=list.map(s=>`<tr class="sr-ship-row" data-ship-order="${esc(s.orderId)}"><td data-label="شماره سفارش">${esc(fa(s.orderNo||'—'))}</td><td data-label="فروشگاه"><span class="bt-cell-main">${esc(s.storeName||'فروشگاه')}</span></td><td data-label="سرویس">سرویس ${s.run===2?'دوم':'اول'}</td><td data-label="اقلام">${qty((s.items||[]).length)} قلم</td><td data-label="وزن سرویس">${qty((s.items||[]).reduce((sum,l)=>sum+Number(l.serviceKg??l.deliveredKg??0),0))} کیلوگرم</td><td data-label="تاریخ" title="تاریخ ثبت سفارش: ${esc(formatDateTime24(s.createdAt))} · زمان ارسال انبار: ${esc(formatDateTime24(s.sentAt))}">${s.scheduledBusinessDay?esc(dateLabel(s.scheduledBusinessDay)):'تعیین نشده'}</td><td data-label="عملیات" class="bt-col-actions"><button type="button" class="btn btn-primary btn-sm" data-action="sr-ship-open" data-order="${esc(s.orderId)}" data-run="${s.run}">جزئیات و تعیین راننده</button></td></tr>`).join('');
  return `<section class="sr-ship-panel" data-delivery-section="storeRunShipments"><header><div><span class="sales-delivery-column-index">۰۰</span><h2>اقلام سرویس ارسال‌شده از انبار</h2><p>انبار اقلام وزن‌شدهٔ همان سرویس را فرستاده است؛ برای هر محموله راننده تعیین کنید تا سند تحویل وزنی همان سرویس صادر شود.</p></div><span class="sd-count"><strong>${qty(list.length)}</strong><span>درخواست</span></span></header><div class="bt-table-wrap"><table class="bt-table sr-ship-table"><caption class="bt-caption">سرویس‌های ارسال‌شده از انبار</caption><thead><tr><th scope="col">شماره سفارش</th><th scope="col">فروشگاه</th><th scope="col">سرویس</th><th scope="col">اقلام</th><th scope="col">وزن سرویس</th><th scope="col">تاریخ</th><th scope="col">عملیات</th></tr></thead><tbody>${chips}</tbody></table></div></section>`;
}

function salesDeliverySummaryRow(o){
 const service=o.transportService,d=o.dispatch||{},run=Number(service?.run??d.run??0)||0;
 const state=service?`<span class="badge blue">${esc(service.label||'—')}</span>`:dspBadge(d.status);
 const driver=service?.driverName||d.driverName||'تعیین نشده';
 const lineCount=(service?.lines||d.lines||o.items||[]).length;
 // Every actual order/service uses the same compact structure as the store desk;
 // each field is separate so the divider stays visible even on narrow screens.
 return `<tr class="sales-delivery-summary-row" data-delivery-order="${esc(o.id)}" data-delivery-run="${run}"><td data-label="مشتری / فروشگاه"><strong>${esc(storeAwareOrderName(o))}</strong>${o.orderType==='STORE'&&o.customer?.name?`<small>مشتری: ${esc(o.customer.name)}</small>`:''}</td><td data-label="شماره سفارش">${esc(fa(o.orderNo||'—'))}</td><td data-label="تاریخ" title="تاریخ ثبت سفارش: ${esc(formatDateTime24(o.createdAt))}">${o.scheduledBusinessDay?esc(dateLabel(o.scheduledBusinessDay)):'تعیین نشده'}</td><td data-label="سرویس">${run?(o.storeOrderKind==='PARTIAL'?'جزئی':'سرویس '+(run===2?'دوم':'اول')):'عادی'}</td><td data-label="وضعیت">${state}</td><td data-label="راننده">${esc(driver)}</td><td data-label="تعداد اقلام">${qty(lineCount)}</td><td data-label="عملیات" class="bt-col-actions"><button type="button" class="btn btn-secondary btn-sm" data-action="sales-delivery-details" data-id="${esc(o.id)}" data-run="${run}">جزئیات سفارش</button></td></tr>`;

}
async function openSalesDeliveryDetails(id,run){
 const notices=captureEntityNotices('order',id,Number(run)||null);
 const data=app.salesCache?.dispatchDeliveries||{};const views=[...(data.active||[]),...(data.pending||[]),...(data.finalized||[])];
 const o=views.find(v=>v.id===id&&Number(v.transportService?.run??v.dispatch?.run??0)===Number(run||0));if(!o)return toast('محموله دیگر در فهرست نیست؛ صفحه را تازه کنید.');
 if(o.transportService){openModal('جزئیات فاکتور پخش',transportSalesDetailsHtml(o));finishEntityNotices(notices);return true;}
 const completed=['DELIVERED','SALES_FINALIZED','CLOSED'].includes(o.dispatch?.status);
 openModal('جزئیات تحویل سفارش',salesWarehouseDocumentNoteHtml(o)+(completed?renderSalesDeliveryCardV38(o,o.dispatch.status!=='DELIVERED'):renderSalesDeliveryTrackingV18(o)+`<button type="button" class="btn btn-secondary" data-action="order-details" data-id="${esc(o.id)}">جزئیات اقلام سفارش</button>`));
 finishEntityNotices(notices);return true;
}
function transportSalesDetailsHtml(o){
 const s=o.transportService||{},store=o.orderType==='STORE',lines=Array.isArray(s.lines)?s.lines:[];
 const rows=lines.map((l,i)=>`<tr><td>${fa(String(i+1))}</td><td>${esc(l.productName||'—')}</td><td>${qty(l.deliveredKg)} کیلوگرم</td></tr>`).join('');
 const disabled=app.features?.experimentalTransport===false&&(store||s.section!=='history');
 const action=disabled?'':store?`<button type="button" class="btn btn-primary" data-action="order-details" data-id="${esc(o.id)}">بررسی وضعیت و مدارک سرویس</button>`:o.status==='SETTLEMENT_PENDING'?`<button type="button" class="btn btn-primary" data-action="transport-sales-work" data-id="${esc(o.id)}">${o.transportDeparture?'ثبت پرداختی':'بررسی فاکتور و چاپ برگه ارسال'}</button>`:o.status==='CLOSED'&&o.payment?`<button type="button" class="btn btn-primary" data-action="invoice" data-id="${esc(o.id)}">نمایش فاکتور بسته‌شده</button>`:'';
 return `<article class="sd-panel sales-delivery-card"><header><span class="order-code">${esc(fa(o.orderNo||'—'))}</span><h3>${esc(storeAwareOrderName(o))}</h3><span class="badge blue">${esc(s.label||'—')}</span>${s.run?` <span>سرویس ${s.run===2?'دوم':'اول'} — بدون تسویه مالی</span>`:''}</header><div class="sales-delivery-meta"><span><small>راننده</small><b>${esc(s.driverName||'تعیین نشده')}</b></span><span><small>تماس</small><b>${esc(fa(s.driverPhone||'—'))}</b></span><span><small>خودرو و پلاک</small><b>${esc(s.vehicleType||'—')} ${esc(fa(s.vehiclePlate||''))}</b></span><span><small>سند انبار</small><b>${esc(fa(s.warehouseDocumentNo||'—'))}</b></span>${!store?`<span><small>فاکتور</small><b>${esc(fa(s.invoiceNumber||'ثبت نشده'))}</b></span>`:''}</div>${disabled?'<p role="alert">گردش آزمایشی غیرفعال است؛ اطلاعات فقط برای مشاهده نمایش داده می‌شود.</p>':''}<p>${s.section==='assigned'?'خروج ثبت نشده و هیچ تحویل یا امضای مشتری تأیید نشده است.':s.section==='inTransit'?(store?'خروج ثبت شده؛ در انتظار تأیید دریافت فروشگاه است.':'خروج ثبت شده؛ روش پرداخت و مرجوعی را در کارتابل فروش ثبت کنید.'):s.outcome==='NOT_DELIVERED'?'این سفارش به مشتری تحویل نشده است.':''}</p>${salesWarehouseDocumentNoteHtml(o)}<div class="table-wrap"><table class="table"><thead><tr><th>ردیف</th><th>محصول</th><th>وزن سند انبار</th></tr></thead><tbody>${rows||'<tr><td colspan="3">سند وزن این سرویس هنوز در دسترس نیست.</td></tr>'}</tbody></table></div><div class="modal-actions bt-standard-actions"><button type="button" class="btn btn-secondary" data-action="close-modal">بستن</button>${action}</div></article>`;
}
function renderSalesDeliveryV38(data={}) {
  const active=Array.isArray(data.active)?data.active:[];
  const assigned=Array.isArray(data.assigned)?data.assigned:active.filter(o=>['ASSIGNED','DRIVER_EXIT_REPORTED'].includes(o.dispatch?.status));
  const inTransit=Array.isArray(data.inTransit)?data.inTransit:active.filter(o=>o.dispatch?.status==='IN_TRANSIT');
  const delivered=Array.isArray(data.pending)?data.pending:[];
  const history=Array.isArray(data.finalized)?data.finalized:[];
  const total=Math.max(0,Number(data.finalizedTotal??history.length));
  const offset=Math.max(0,Number(data.finalizedOffset)||0),limit=Math.max(1,Number(data.finalizedLimit)||30);
  const modern=!!app.features?.experimentalTransport||[...assigned,...inTransit,...delivered,...history].some(o=>o.transportService);
  const columns=[
    {id:'assigned',title:'واگذار شده',desc:modern?'ارسال‌های آماده یا منتظر تخصیص و خروج.':'به راننده واگذار شده یا منتظر تأیید خروج نگهبانی است.',rows:assigned,empty:'سفارش واگذارشده‌ای نیست'},
    {id:'inTransit',title:'در حال ارسال',desc:'خروج تأیید شده و سفارش در مسیر است.',rows:inTransit,empty:'سفارشی در مسیر نیست'},
    {id:'delivered',title:modern?'تحویل شده / بازگشت':'تحویل شده',desc:modern?'ثبت پرداختی پخش یا دریافت فروشگاه را پیگیری کنید.':'تحویل راننده را بررسی و در صورت صحت نهایی کنید.',rows:delivered,empty:'موردی منتظر بررسی نیست'},
    {id:'history',title:'سوابق',desc:modern?'ارسال‌های بسته‌شده، شامل موارد تحویل‌نشده.':'تحویل‌های نهایی‌شده و بسته‌شده.',rows:history,empty:'سابقهٔ نهایی‌شده‌ای نیست'},
  ];
  const selected=columns.some(c=>c.id===app.salesDeliveryTab)?app.salesDeliveryTab:'assigned';
  const pages=`<nav class="sales-delivery-pages" aria-label="صفحه‌بندی سوابق تحویل"><button type="button" class="btn btn-secondary btn-sm" data-action="sales-delivery-history-page" data-offset="${Math.max(0,offset-limit)}" ${offset===0?'disabled':''}>صفحه قبل</button><span>${total?`${qty(offset+1)} تا ${qty(Math.min(offset+history.length,total))} از ${qty(total)} محموله`:'۰ محموله'}</span><button type="button" class="btn btn-secondary btn-sm" data-action="sales-delivery-history-page" data-offset="${offset+limit}" ${offset+limit>=total?'disabled':''}>صفحه بعد</button></nav>`;
  return `<section class="sd-pane sales-delivery-pane">${data.error?'<div class="sales-delivery-error" role="alert">دریافت فهرست پخش ناموفق بود. اطلاعات قبلی، در صورت وجود، حفظ شده و ممکن است قدیمی باشد؛ نوسازی خودکار دوباره تلاش می‌کند.</div>':''}
    <nav class="sales-delivery-tabs" role="tablist" aria-label="مراحل پخش">${columns.map(c=>`<button type="button" role="tab" id="delivery-tab-${c.id}" aria-controls="delivery-panel-${c.id}" aria-selected="${c.id===selected}" tabindex="${c.id===selected?'0':'-1'}" class="sales-delivery-tab ${c.id===selected?'active':''}" data-delivery-tab="${c.id}"><span>${c.title}</span>${c.id==='history'?'':`<b>${qty(c.rows.length)}</b>`}</button>`).join('')}</nav>
    ${columns.map(c=>`<section class="sales-delivery-panel" role="tabpanel" id="delivery-panel-${c.id}" aria-labelledby="delivery-tab-${c.id}" data-delivery-section="${c.id}" ${c.id===selected?'':'hidden'}><header class="sales-delivery-panel-head"><div><h2>${c.title}</h2><p>${c.desc}</p></div><span>${qty(c.id==='history'?total:c.rows.length)} محموله</span></header>${c.id==='history'?`<form id="salesDeliveryHistorySearch" class="history-search"><label for="salesDeliveryHistoryQ">جستجو در سوابق پخش</label><div><input id="salesDeliveryHistoryQ" name="q" type="search" maxlength="80" value="${esc(app.salesDeliveryHistoryQ||'')}" placeholder="شماره سفارش، مشتری، فروشگاه یا راننده"><button type="submit" class="btn btn-secondary">جستجو</button></div></form>`:''}<div class="sales-delivery-column-list">${c.rows.length?`<div class="bt-table-wrap"><table class="bt-table sales-distribution-table"><caption class="bt-caption">محموله‌های پخش فروش</caption><thead><tr>${['مشتری / فروشگاه','شماره سفارش','تاریخ','سرویس','وضعیت','راننده','تعداد اقلام','عملیات'].map(h=>`<th scope="col">${h}</th>`).join('')}</tr></thead><tbody>${c.rows.map(salesDeliverySummaryRow).join('')}</tbody></table></div>`:sdEmpty(c.id==='assigned'||c.id==='inTransit'?'truck':'receipt',c.empty,data.error?'دریافت اطلاعات ناموفق بود؛ نوسازی خودکار دوباره تلاش می‌کند.':'')}</div>${c.id==='history'?pages:''}</section>`).join('')}</section>`;
}
async function salesDeliveryHistoryPage(button){
  if(button.disabled)return;
  button.disabled=true;
  const previous=Number(app.salesDeliveryHistoryOffset)||0;
  try{
    if(app.salesFetchPromise)await app.salesFetchPromise;
    app.salesDeliveryHistoryOffset=Number(button.dataset.offset)||0;
    const data=await fetchSalesCache(true);
    if(data.dispatchDeliveries?.error)throw new Error('دریافت سوابق ناموفق بود.');
    app.salesDeliveryHistoryOffset=data.dispatchDeliveries.finalizedOffset||0;
    if(app.page==='sales'&&app.sub.sales==='delivery')paintSalesPaneV29('delivery',data);
  }catch(err){app.salesDeliveryHistoryOffset=previous;button.disabled=false;toast(err.message);}
}

async function salesViewDeliverySignatureV38(id,run=0) {
  try {
    const data=await api(`/api/sales/dispatch-deliveries/${encodeURIComponent(id)}${run?`?run=${encodeURIComponent(run)}`:''}`);
    if(!data.signatureData)return toast('برای این تحویل امضای دیجیتال ثبت نشده است.');
    const d=data.order?.dispatch||{};
    openModal(`امضای مشتری — سفارش ${data.order?.orderNo||''}`,`<div class="sales-delivery-signature"><img src="${esc(data.signatureData)}" alt="امضای ثبت‌شدهٔ مشتری"><small>ثبت‌شده توسط ${esc(d.deliveredBy||'راننده')} • ${esc(formatDateTime24(d.deliveredAt))}</small></div>`);
  } catch(err) { toast(err.message); }
}
document.addEventListener('click',e=>{const el=e.target.closest('#modal [data-action]');if(!el)return;const a=el.dataset.action;if(a==='sales-finalize-driver-delivery')void salesFinalizeDeliveryV38(el.dataset.id,el).then(ok=>{if(ok)closeModal()});else if(a==='sales-view-driver-signature')void salesViewDeliverySignatureV38(el.dataset.id,Number(el.dataset.run)||0);else if(a==='order-details')void openOrderDetails(el.dataset.id);});
async function srSalesOpenShip(orderId, run) { // v37.6.0
  const notices=captureEntityNotices('order',orderId,run);
  try {
    const [det, drv] = await Promise.all([api('/api/orders/'+encodeURIComponent(orderId)), api('/api/dispatch/drivers')]);
    const o = det.order || {};
    const ops = o.storeRunOps || {};
    const sh = run === 2 ? ops.r2Shipment : ops.r1Shipment;
    const label = run === 2 ? 'دوم' : 'اول';
    if (!sh || sh.status !== 'PENDING_SALES') { toast('این درخواست ارسال دیگر در انتظار نیست؛ فهرست نوسازی می‌شود.'); const data = await fetchSalesCache(true); if (app.page === 'sales' && app.sub.sales === 'delivery') paintSalesPaneV29('delivery', data); if (app.page === 'sales' && app.sub.sales === 'stores') paintSalesPaneV29('stores', data); return; }
    const items = (o.items || []).filter((i) => (sh.itemIds || []).includes(i.id));
    // v37.33.0 — مودال فقط وزن همان سرویس را نشان می‌دهد (نه جمع انباشتهٔ دو سرویس در deliveredKg)
    const runKgOf = (i) => { const v = ((o.storeRun && o.storeRun.items) || []).find((x) => x.itemId === i.id); return v ? Number(run === 2 ? v.r2Kg || 0 : v.r1Kg || 0) : Number(i.deliveredKg || 0); };
    // v37.6.0 — فلوی فروشگاه کاملاً بدون قیمت: فقط اقلام/وزن + انتخاب راننده
    openModal(`تعیین رانندهٔ محمولهٔ سرویس ${label}`, `<form id="srShipForm" class="sr-ship-form">
      <div class="sr-ship-modal-order"><span class="order-code">${esc(fa(o.orderNo||'—'))}</span><b>${esc(o.storeName||'فروشگاه')}</b><span class="st-run-chip st-run-r${run===2?2:1}">سرویس ${label}</span></div>
      <p class="sr-ship-hint">این محموله با رانندهٔ همین سرویس به فروشگاه ارسال می‌شود؛ فاکتور سرویس به‌صورت سند تحویل وزنی (بدون مبلغ) صادر می‌گردد.</p>
      <div class="bt-table-wrap"><table class="bt-table sr-ship-items-table"><caption class="bt-caption">اقلام محمولهٔ سرویس ${label}</caption><thead><tr><th scope="col">محصول</th><th scope="col">وزن سرویس</th>${run===2?'<th scope="col">ماندهٔ سرویس دوم</th>':''}</tr></thead><tbody>${items.map((i) => `<tr><td data-label="محصول">${esc(i.product?.name || 'قلم')}</td><td data-label="وزن سرویس">وزن سرویس: <b>${qty(runKgOf(i))} کیلوگرم</b></td>${run===2?`<td data-label="ماندهٔ سرویس دوم">ماندهٔ سرویس دوم: <b>${qty(Math.max(0,Number(i.requestedQty||0)-Number(((o.storeRun?.items||[]).find(x=>x.itemId===i.id)?.r1Kg)||0)))} ${esc(i.requestedUnit||'')}</b></td>`:''}</tr>`).join('')||`<tr><td colspan="${run===2?3:2}">قلمی یافت نشد.</td></tr>`}</tbody></table></div>
      <div class="field"><label>رانندهٔ محمولهٔ سرویس ${label}</label><div class="input-shell"><select id="srShipDriver" required><option value="">— انتخاب راننده —</option>${(drv.drivers || []).map((d) => `<option value="${esc(d.id)}">${esc(d.fullName)} — ${esc(d.plate || 'بدون پلاک')}</option>`).join('')}</select></div><div id="srShipPlate">${plateViewHtml('','—',true)}</div></div>
      <div class="modal-actions"><button type="button" class="btn btn-secondary" data-action="close-modal">انصراف</button><button type="submit" class="btn btn-primary">${icon('send',16)} واگذاری به راننده</button></div>
    </form>`);
    $('#srShipDriver')?.addEventListener('change',e=>{$('#srShipPlate').innerHTML=plateViewHtml((drv.drivers||[]).find(d=>d.id===e.target.value)?.plate,'—',true);});
    $('#srShipForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const driverId = $('#srShipDriver')?.value || '';
      if (!driverId) return toast('رانندهٔ این محموله را انتخاب کنید.');
      if (!confirm(`محمولهٔ سرویس ${label} (${items.length} قلم) به رانندهٔ انتخاب‌شده واگذار می‌شود. ادامه می‌دهید؟`)) return;
      try {
        await api('/api/orders/' + encodeURIComponent(orderId) + '/send-dispatch', { method: 'POST', body: JSON.stringify({ driverId, run }) });
        closeModal(); toast(`محمولهٔ سرویس ${label} به راننده واگذار شد.`);
        const data = await fetchSalesCache(true); if (app.page === 'sales' && app.sub.sales === 'delivery') paintSalesPaneV29('delivery', data); if (app.page === 'sales' && app.sub.sales === 'stores') paintSalesPaneV29('stores', data); await refreshIndicators();
      } catch (err) { toast(err.message); }
    });
    finishEntityNotices(notices);return true;
  } catch (err) { toast(err.message);return false; }
}
async function salesFinalizeDeliveryV38(id,button) {
  if(button?.disabled)return false;
  if(button)button.disabled=true;
  try {
    await api(`/api/sales/dispatch-deliveries/${encodeURIComponent(id)}/finalize`,{method:'POST',body:'{}'});
  } catch(err) {
    toast(err.message);
    if(button)button.disabled=false;
    return false;
  }
  toast('تحویل بازبینی و ثبت نهایی شد؛ به نگهبانی ارجاعی ارسال نشد.');
  try {
    const data=await fetchSalesCache(true);
    if(app.page==='sales'&&app.sub.sales==='delivery')paintSalesPaneV29('delivery',data);
    if(app.page==='sales'&&app.sub.sales==='stores')paintSalesPaneV29('stores',data);
    await refreshIndicators();
  } catch(err) { toast('تحویل ثبت شد، اما تازه‌سازی صفحه ناموفق بود: '+err.message); }
  return true;
}
window.salesV29RenderPane=function(tab,data){
  if(tab==='onsite') return renderSalesOnsiteV25((data.visits||[]).filter(v=>v.status==='WAITING_SALES'));
  if(tab==='remote') return renderSalesRemoteV32(data.orders||[]);
  if(tab==='stores') return renderSalesStoresV41(data.orders||[], data.dispatchDeliveries||{});
  if(tab==='flow') return renderSalesFlowV25(salesFlowOrders(data.orders||[]));
  if(tab==='settlement') return renderSalesSettlementV25(salesAllInSettlement(data.orders||[]));
  if(tab==='delivery') return renderSalesDeliveryV38(data.dispatchDeliveries||{});
  if(tab==='future') return futureFormV38(data.orders||[]);
  return renderSalesOnsiteV25((data.visits||[]).filter(v=>v.status==='WAITING_SALES'));
};

/* ---------- به‌روزرسانی زنده (اصولِ یکسان با رندر اولیه) ---------- */
function paintSalesPaneV29(tab,data,refreshTransfers=true){
  const pane=app.salesV29.panes?.[tab]; if(!pane)return;
  if(SALES_PAGED_QUEUES.includes(tab)&&app.salesQueuePage?.tab===tab){salesQueuePaint();return;}
  if(tab==='settlement'&&app.salesSettlementPages){if(data)clearIssuedTransportSettlement(data);salesSettlementPaint();return;}
  if(pane.dataset.renderedV29!=='1'){
    pane.innerHTML=salesV29RenderPane(tab,data);
    pane.dataset.renderedV29='1';
    bindSalesPaneV29(tab);
    if(tab==='stores'&&app.salesStoreTab==='transfers')ensureSalesTransferPanel(pane.querySelector('[data-transfer-panel]'),refreshTransfers);
    if(tab==='settlement' && stl.orderId) void stlOpen(stl.orderId);
    return;
  }
  if(tab==='onsite'){
    const list=pane.querySelector('#salesOnsiteListV25'); if(list)list.innerHTML=salesOnsiteRowsV25((data.visits||[]).filter(v=>v.status==='WAITING_SALES'));
  }else if(tab==='remote'){
    const live=remotePhoneQueueRowsV40(data.orders||[]);
    const host=pane.querySelector('.phone-queue-list-v40'); if(host)host.innerHTML=live.html;
    const count=pane.querySelector('.phone-queue-panel-v40 .sales-section-count strong'); if(count)count.textContent=qty(live.queue.length);
  }else if(tab==='stores'){
    refreshSalesStorePane(pane,data,refreshTransfers);
  }else if(tab==='flow'){
    const list=pane.querySelector('.v26-flow-list'); if(list)list.innerHTML=salesFlowRowsV27(salesFlowOrders(data.orders||[]))||sdEmpty('truck','سفارشی در جریان نیست','هر سفارشی که به انبار ارسال شود در این فهرست قرار می‌گیرد.');
  }else if(tab==='settlement'){
    clearIssuedTransportSettlement(data);
    const all=salesAllInSettlement(data.orders||[]);
    const p=pane.querySelector('.v26-settlement-list'); if(p)p.innerHTML=settlementPendingRowsV27(salesSettlementPendingOrders(all));
    const noGoods=pane.querySelector('.sales-no-goods-list'); if(noGoods)noGoods.innerHTML=salesNoGoodsRows(all);
    const issued=salesSettlementIssuedOrders(all),filter=app.salesIssuedFilter||{};const i=pane.querySelector('.v26-invoice-list'); if(i)i.innerHTML=invoiceRowsV27(issued,filter);const count=pane.querySelector('[data-issued-invoice-count]');if(count)count.textContent=qty(salesIssuedRecords(issued,filter).length);
  }else if(tab==='delivery'){
    if(document.activeElement?.closest?.('#salesDeliveryHistorySearch'))return;
    pane.innerHTML=renderSalesDeliveryV38(data.dispatchDeliveries||{});
  }else if(tab==='future'){
    const list=pane.querySelector('#futureOrderListV25'); if(list)list.innerHTML=futureOrderRowsV25(salesFutureOrders(data.orders||[]));
    void refreshDepositRefunds();
  }
}

/* ================================================================
   قدم ۲ — بازطراحی کارتابل نگهبانی (v38)
   قراردادها حفظ شده‌اند: #gateForm, #noVehicle, #plateBox,
   #plateSuggest, #exitEditor, [data-exit-item], data-sub="gate:*"
   + رفع باگ قدیمی: اتصال کلیک پیشنهادهای پلاک (pick-customer)
   ================================================================ */

/* جلوگیری از تداخل هندلر فروش با دکمه‌های نگهبانی */
(function(){
  const _salesClick = salesV29ClickHandler;
  window.salesV29ClickHandler = function(e){ if(app.page==='gate') return; return _salesClick(e); };
  const _refresh = refreshIndicators;
  window.refreshIndicators = async function(){ await _refresh(); $$('.sd-tab-count[data-badge-key]').forEach(el=>el.classList.toggle('show',!!String(el.textContent).trim())); };
})();

function gtQueueRow(v){
 return `<tr data-visit="${esc(v.id)}"><td data-label="مشتری">${esc(v.customer?.name||'—')}${v.customer?.code?` <span class="sd-chip cust-code-chip">${esc(v.customer.code)}</span>`:''}</td><td data-label="پلاک">${plateViewHtml(v.customer?.plate,'بدون پلاک',true)}</td><td data-label="شماره تماس">${esc(v.customer?.phone||'—')}</td><td data-label="وضعیت">${badge(v.status)}</td></tr>`;
}
function gtWaitingTable(rows){
 if(!rows.length)return '';
 return `<div class="bt-table-wrap"><table class="bt-table gt-waiting-table"><caption class="bt-caption">مراجعه‌های در انتظار اقدام فروش</caption><thead><tr><th scope="col">مشتری</th><th scope="col">پلاک</th><th scope="col">شماره تماس</th><th scope="col">وضعیت</th></tr></thead><tbody>${rows.map(gtQueueRow).join('')}</tbody></table></div>`;
}

function gateDispatchTableRow(o){
  const d=o.dispatch||{};
  const cell=(field,label,value)=>`<td class="gate-dispatch-cell gate-dispatch-cell-${field}" data-field="${field}" data-label="${label}">${value}</td>`;
  const type=o.gateTransportShipment?'پخش':o.orderType==='STORE'?'فروشگاه':o.orderType==='ONSITE'?'حضوری':o.orderType==='REMOTE'?'غیرحضوری':'—';
  const typeHtml=`<span class="gate-dispatch-order-type">${type}</span>${o.orderType==='STORE'?'<small class="gate-dispatch-table-note">بدون مبلغ</small>':''}`;
  const service=o.gateStoreService?(o.storeOrderKind==='PARTIAL'?'سفارش جزئی':`سرویس ${d.run===2?'دوم':'اول'}`):d.run?`سرویس ${d.run===2?'دوم':'اول'}`:'—';
  const statusHtml=o.gateTransportShipment?'<span class="badge orange">آماده ثبت خروج نگهبان</span>':o.gateStoreService?'<span class="badge purple">منتظر تأیید خروج نگهبانی</span>':dspBadge(d.status);
  const itemCount=o.gateStoreService?(d.lines||[]).length:dspScopedItems(o).length;
  const actions=o.gateTransportShipment
    ?`<button type="button" class="btn btn-secondary btn-sm" data-gate="details" data-id="${esc(o.id)}">جزئیات اقلام</button><button type="button" class="btn btn-primary btn-sm" data-gate="transport-exit" data-id="${esc(o.id)}">ثبت خروج پخش</button>`
    :o.gateStoreService
      ?`<button type="button" class="btn btn-secondary btn-sm" data-gate="store-details" data-id="${esc(o.id)}" data-run="${d.run}">جزئیات محموله</button><button type="button" class="btn btn-primary btn-sm" data-gate="store-exit" data-id="${esc(o.id)}" data-run="${d.run}">تأیید خروج سرویس</button>`
      :`<button type="button" class="btn btn-secondary btn-sm" data-gate="details" data-id="${esc(o.id)}" data-run="${Number(d.run)||0}">جزئیات محموله</button><button type="button" class="btn btn-primary btn-sm" data-gate="exit" data-id="${esc(o.id)}">تأیید خروج راننده</button>`;
  return `<tr class="gate-dispatch-table-row" data-order="${esc(o.id)}">${cell('customer','مشتری / فروشگاه',`<strong>${esc(dspCustomer(o)||'—')}</strong>`)}${cell('order','شماره سفارش',`<bdi>${esc(fa(o.orderNo||'—'))}</bdi>`)}${cell('date','تاریخ',`<span title="تاریخ ثبت سفارش: ${esc(formatDateTime24(o.createdAt))}">${o.scheduledBusinessDay?esc(dateLabel(o.scheduledBusinessDay)):'تعیین نشده'}</span>`)}${cell('type','نوع سفارش',typeHtml)}${cell('service','سرویس',`<span>${esc(service)}</span>`)}${cell('driver','راننده',`<span>${esc(d.driverName||'—')}</span>`)}${cell('plate','پلاک',`<div class="gate-dispatch-table-plate">${plateViewHtml(d.driverPlate,'—',true)}</div>`)}${cell('status','وضعیت',statusHtml)}${cell('items','اقلام',`<span>${qty(itemCount)} قلم</span>`)}${cell('actions','عملیات',`${gateSealHtml(o.sealNumbers)}<div class="gate-dispatch-table-actions">${actions}</div>`)}</tr>`;
}
function gateDispatchTableMarkup(rows){
  const empty='<tr class="gate-dispatch-table-empty"><td colspan="10">'+sdEmpty('truck','سفارشی در انتظار تأیید خروج نیست','پس از ثبت خروج راننده یا تأیید سرویس فروشگاه توسط فروش، محموله برای کنترل در این بخش نمایش داده می‌شود.')+'</td></tr>';
  return `<div class="bt-table-wrap gate-dispatch-table-wrap"><table class="bt-table gate-dispatch-table" aria-label="فهرست پخش در انتظار تأیید خروج"><thead><tr><th scope="col">مشتری / فروشگاه</th><th scope="col">شماره سفارش</th><th scope="col">تاریخ</th><th scope="col">نوع سفارش</th><th scope="col">سرویس</th><th scope="col">راننده</th><th scope="col">پلاک</th><th scope="col">وضعیت</th><th scope="col">اقلام</th><th scope="col">عملیات</th></tr></thead><tbody>${rows.map(gateDispatchTableRow).join('')||empty}</tbody></table></div>`;
}
// Stored seal identifiers are shown as identifiers, never parsed as numbers.
function gateSealHtml(numbers){
 const valid=Array.isArray(numbers)?numbers.filter(n=>typeof n==='string'&&n.trim()):[];
 return `<div class="gate-seal-check" data-gate-seals><b>شماره پلمپ سند:</b> ${valid.length?valid.map(n=>`<bdi dir="ltr">${esc(fa(n))}</bdi>`).join('، '):'<span>پلمپی در سند ثبت نشده است.</span>'}${valid.length?'<small>با پلمپ بار تطبیق دهید.</small>':''}</div>`;
}
function gateDispatchFocusMarkup(data){
  const rows=data.leaving||[];
  return `<section class="sd-panel gate-dispatch-focus" aria-label="در انتظار تأیید خروج"><div class="gate-tab-context"><p>خروج پخش و سرویس‌های تأییدشده فروش را پس از کنترل تأیید کنید.</p><span class="sd-count"><strong>${qty(rows.length)}</strong><span>سفارش</span></span></div>${gateDispatchTableMarkup(rows)}</section>`;
}
function gateDispatchTabsHtml(data,active,error=''){
  const nav=`<div class="gate-dispatch-tabs" role="tablist" aria-label="مراحل پخش"><button type="button" role="tab" aria-selected="true" class="active" data-gate-dispatch-tab="leaving">در انتظار تأیید خروج <b class="gate-dispatch-count" data-gate-dispatch-count="leaving">${qty((data.leaving||[]).length)}</b></button></div>`;
  const panel=error?`<div class="gate-dispatch-load-error" role="alert">صف خروج پخش بارگذاری نشد: ${esc(error)}</div>`:gateDispatchFocusMarkup(data);
  return nav+`<div id="gateDispatchPanel" role="tabpanel" aria-label="در انتظار تأیید خروج">${panel}</div>`;
}

async function renderGate(tab){
  if(app.timer){clearInterval(app.timer);app.timer=null;}
  app.sub.gate=tab;
  app.gateRenderSeq=(Number(app.gateRenderSeq)||0)+1;
  const renderSeq=app.gateRenderSeq;
  if(tab==='history')return renderVisitHistoryPage('gate');
  if(tab==='incoming-orders')return renderGateIncomingOrders();
  if(tab==='waiting')return renderGateWaitingPaged();
  if(tab==='exit')return renderGateExitPaged();
  const visits=[]; // History and waiting have their own paged renderers above.
  let dispatchData={awaitingDriver:[],leaving:[],inTransit:[]};
  let dispatchError='';
  try{dispatchData=await api('/api/gate/dispatch');}
  catch(err){dispatchError=err.message||'صف خروج ارسالی بارگذاری نشد.';}
  const exitOrders=tab==='exit'?(await fetchPagedList('/api/orders?status=SETTLED','orders')).orders:[];
  const cancelledVisits=tab==='exit'?(await fetchPagedList('/api/visits?status=CANCELLED_EXIT_PENDING','visits')).visits:[];
  const pickupExits=tab==='exit'&&app.features?.pickupStaging?(await fetchPagedList('/api/pickup/active','orders')).orders:[];
  if(app.page!=='gate'||app.sub.gate!==tab||app.gateRenderSeq!==renderSeq)return;
  let html='<span class="gate-ui-build" data-ui-build="37.3.18" hidden></span><div class="gate-workspace-content">';
  if(tab==='entry')html+=renderGateEntry();
  else if(tab==='waiting')html+=renderGateWaiting(visits.filter(v=>v.status==='WAITING_SALES'));
  else if(tab==='exit'){app.gateExitPickups=pickupExits;html+=renderGateExit(exitOrders,pickupExits,cancelledVisits);}
  else if(tab==='dispatch'){app.gateDispatchTab='leaving';html+=gateDispatchTabsHtml(dispatchData,app.gateDispatchTab,dispatchError);}
  html+='</div>';
  $('#content').innerHTML=html; bindGate(tab); if(tab==='entry')bindPlate();
  dsp.sigs.gate=JSON.stringify(dispatchData);
  const sync=document.createElement('div');sync.id='gateSyncState';sync.className='bt-sync-state';sync.setAttribute('role','status');sync.textContent='آخرین به‌روزرسانی: '+(typeof serverNow==='function'?serverNow():new Date()).toLocaleTimeString('fa-IR');$('#content').append(sync);
  startGateDispatchLive();
}

function renderGateEntry(){
  return `<section class="sd-panel gt-entry-panel">
    <div class="sd-head"><div class="sd-head-main"><span class="sd-head-ico">${icon('gate',20)}</span><div><h2 data-gate-entry-title>ثبت ورود مشتری</h2><p data-gate-entry-help>مشتری را با شماره تماس جستجو و اطلاعات وسیله را جداگانه ثبت کنید.</p></div></div><span class="badge blue" data-gate-entry-badge>ورود مستقیم به صف فروش</span></div>

    <form id="gateForm" autocomplete="on">
      <section class="gt-search-panel" aria-labelledby="gateSearchTitle">
        <h3 id="gateSearchTitle">جست‌وجوی مشتری و سفارش</h3>
        <div class="gt-search-grid">
          ${app.features?.pickupStaging?`<div class="gt-order-search" data-pickup-search><label for="pickupOrderSearch">جست‌وجوی سفارش غیرحضوری برای تحویل در انبار</label><div class="cust-code-row"><input id="pickupOrderSearch" type="search" maxlength="80" placeholder="شماره سفارش، نام یا شماره تماس صاحب سفارش"><button type="button" class="btn btn-secondary" data-pickup-list>لیست سفارش</button><button type="button" class="btn btn-secondary" data-pickup-clear hidden>بازگشت به ورود عادی</button></div><div data-pickup-results aria-live="polite"></div><div data-pickup-selected></div></div>`:''}
          <div class="cust-code-entry"><div class="field"><label for="gateCustCode">جستجوی مشتری <small>(کد، نام، تماس یا پلاک)</small></label><div class="cust-code-row"><div class="input-shell"><span>${icon('search',16)}</span><input id="gateCustCode" name="customerSearch" autocomplete="off" placeholder="کد، نام، تماس یا پلاک" aria-controls="gateCustomerResults" aria-autocomplete="list" aria-expanded="false" role="combobox"></div><button type="button" class="btn btn-secondary" data-action="gate-code-lookup">جستجو</button></div></div><input type="hidden" name="customerId" id="gateCustId"><input type="hidden" name="customerCode" id="gateCustomerCodeValue"><div id="gateCustomerResults" class="gate-customer-results" aria-live="polite"></div><div id="gateCustChip"></div></div>
        </div>
      </section>
      <div class="sd-pad gt-entry-pad">
        <div class="gt-fieldset">
          <div class="gt-fieldset-title" data-gate-person-title>${icon('user',16)} مشخصات مشتری</div>
          <div class="gt-entry-cust">

            <div class="field"><label for="gateCustomerName">نام و نام خانوادگی</label><div class="input-shell"><span>${icon('user',16)}</span><input id="gateCustomerName" name="name" required placeholder="نام مشتری"></div></div>
            <div class="field"><label for="gateCustomerPhone">شماره تماس</label><div class="input-shell"><span>${icon('phone',16)}</span><input id="gateCustomerPhone" name="phone" required inputmode="tel" placeholder="۰۹۱۲ ..."></div></div>
          </div>
        </div>
        <div class="gt-fieldset">
          <div class="gt-fieldset-title">${icon('truck',16)} وسیله نقلیه <small>پلاک با قالب استاندارد ایران</small><label class="gt-switch"><input type="checkbox" id="noVehicle"> بدون وسیله</label></div>
          <div class="gt-entry-vehicle">
            <div class="gt-plate-col"><div id="plateBox"></div><div id="plateSuggest" class="gt-suggest"></div></div>
            <div class="gt-entry-vehicle-fields">
              <div class="field" id="gateVehicleTypeField"><label for="gateVehicleType">نوع وسیله</label><div class="input-shell"><select id="gateVehicleType" name="vehicleType"><option>خودرو</option><option>موتورسیکلت</option></select></div></div>
              <div class="field" id="gateCarTypeField"><label for="gateCarType">نوع خودرو</label><div class="input-shell"><input id="gateCarType" name="carType" maxlength="80" required placeholder="مثلاً پژو یا وانت"></div></div>
              <div class="field"><label for="gatePurpose">هدف مراجعه</label><div class="input-shell"><input id="gatePurpose" name="purpose" placeholder="خرید، دریافت سفارش یا توضیح کوتاه"></div></div>
            </div>
          </div>
        </div>
      </div>
      <div class="sd-submit-bar"><small data-gate-entry-submit-help>پس از ثبت، اعلان فوری برای کارتابل فروش ارسال می‌شود.</small><button class="btn btn-primary btn-lg" type="submit">${icon('send',16)} ثبت ورود و ارسال به فروش</button></div>
      <div id="gateMsg" class="form-error" style="padding:0 22px 12px"></div>
    </form>
  </section>${app.features?.pickupStaging?`<section class="sd-panel gt-pickup-list-page" data-pickup-list-page hidden aria-labelledby="pickupListTitle">
    <div class="sd-head"><div class="sd-head-main"><span class="sd-head-ico">${icon('receipt',20)}</span><div><h2 id="pickupListTitle" tabindex="-1">فهرست سفارش‌های قابل تحویل امروز</h2><p>سفارش‌های غیرحضوری تحویل در انبار در بازهٔ مجاز ورود، بدون مراجعهٔ باز، نمایش داده می‌شوند.</p></div></div><button type="button" class="btn btn-secondary" data-pickup-list-back>بازگشت به ثبت ورود</button></div>
    <div class="gt-pickup-list-body"><label for="pickupListSearch">جستجو در سفارش‌های تحویل در انبار</label><input id="pickupListSearch" type="search" maxlength="80" autocomplete="off" placeholder="شماره سفارش، نام یا شماره تماس"><div data-pickup-list-results aria-live="polite"></div><section class="gt-pickup-review"><h3>سایر سفارش‌های تحویل در انبار</h3><p>این سفارش‌ها فعلاً قابل انتخاب نیستند. برای تغییر موعد یا تاریخ تحویل با فروش هماهنگ کنید؛ سند قدیمی نیازمند بررسی است.</p><div data-pickup-review-results aria-live="polite"></div></section></div>
  </section>`:''}`;
}

/* v37.15.0 — «در انتظار اقدام فروش» منوی مستقل کارتابل نگهبانی است (قبلاً ستون کنار فرم ثبت ورود بود) */
function renderGateWaiting(queue){
  return `<section class="sd-panel" id="gateWaitingPanel">
    <div class="sd-head"><div class="sd-head-main"><span class="sd-head-ico" style="background:var(--orange-bg);color:var(--orange)">${icon('bell',19)}</span><div><h2>در انتظار اقدام فروش</h2><p>ورودی‌هایی که نگهبانی ثبت کرده و فروش هنوز برایشان سفارش ثبت نکرده است.</p></div></div><div class="sd-count"><strong>${qty(queue.length)}</strong><span>در صف</span></div></div>
    <div class="sd-queue gt-waiting-list" id="gateWaitingRows">${gtWaitingTable(queue)||sdEmpty('user','صف فعالی وجود ندارد','با ثبت ورود مشتری، وضعیت مراجعه در این فهرست دیده می‌شود.')}</div>
    <div style="padding:0 20px 18px"><div class="sd-live-note"><i></i> پس از ثبت سفارش توسط فروش، مورد از این فهرست خارج می‌شود؛ این نما به‌صورت خودکار به‌روز می‌شود.</div></div>
  </section>`;
}

function renderGateHistory(visits,hideHeading=false,detailsAction='gate-order-history'){
  return `<section class="sd-panel gate-customer-history">
    ${hideHeading?'':`<div class="sd-head"><div class="sd-head-main"><span class="sd-head-ico" style="background:var(--blue-bg);color:var(--blue)">${icon('reports',19)}</span><div><h2>سوابق مراجعه</h2><p>مشتری، پلاک و سفارش‌های مرتبط با مراجعه.</p></div></div><div class="sd-count"><strong>${qty(visits.length)}</strong><span>مراجعه</span></div></div>`}
    <div class="gt-table-pad"><div class="bt-table-wrap"><table class="bt-table gt-customer-history-table"><caption class="bt-caption">سوابق مراجعه</caption><thead><tr><th>مشتری</th><th>پلاک</th><th>شماره سفارش</th><th>جزئیات سفارش</th></tr></thead><tbody>${visits.map(v=>{const order=v.order||null,orderId=order?.id,canOpen=!!orderId&&(detailsAction==='warehouse-visit-order-details'||!!order.gateExitAvailable);return `<tr data-gate-visit="${esc(v.id)}"><td data-label="مشتری"><div class="gt-cust-cell"><span class="sd-avatar">${esc(initials(v.customer?.name||''))}</span><div><strong>${esc(v.customer?.name||'—')}</strong><small>${esc(v.customer?.phone||'')}</small></div></div></td><td data-label="پلاک">${plateViewHtml(v.plate ?? v.customer?.plate, 'بدون پلاک', true)}</td><td data-label="شماره سفارش">${order?esc(fa(order.orderNo||'—')):'—'}</td><td data-label="جزئیات سفارش"><button type="button" class="btn btn-secondary btn-sm" data-action="${esc(detailsAction)}"${orderId?` data-id="${esc(orderId)}"`: ''} ${canOpen?'':(detailsAction==='warehouse-visit-order-details'?'disabled title="سفارشی به این مراجعه مرتبط نیست"':'disabled title="جزئیات پس از تسویه یا ثبت خروج سفارش در دسترس است"')}>${icon('eye',14)} ${detailsAction==='warehouse-visit-order-details'?'نمایش سفارش':'جزئیات سفارش'}</button></td></tr>`;}).join('')||'<tr><td colspan="4" class="empty">سابقه‌ای ثبت نشده است.</td></tr>'}</tbody></table></div></div>
  </section>`;
}

function gateExitRow(o){
 const phone=storeAwareOrderPhone(o),name=storeAwareOrderName(o);
 return `<tr data-order="${esc(o.id)}"><td data-label="مشتری">${esc(name)}</td><td data-label="شماره و تاریخ">${esc(fa(o.orderNo||'—'))} • <span title="تاریخ ثبت سفارش: ${esc(formatDateTime24(o.createdAt))}">${o.scheduledBusinessDay?esc(dateLabel(o.scheduledBusinessDay)):'تعیین نشده'}</span></td><td data-label="پلاک">${plateViewHtml(o.customer?.plate,'بدون پلاک',true)}</td><td data-label="شماره تماس">${esc(fa(phone))}</td><td data-label="تعداد اقلام">${qty(activeItemsOf(o).length)} قلم</td><td data-label="عملیات" class="bt-col-actions"><button type="button" class="btn btn-success btn-sm" data-action="open-exit" data-id="${esc(o.id)}">${icon('check',14)} ثبت خروج</button></td></tr>`;
}
function gatePickupExitRow(o){
 const recipient=o.recipient||{},cancelled=o.cancellation?.status==='EXIT_APPROVED';
 return `<tr data-order="${esc(o.id)}" data-pickup-exit="${esc(o.id)}"><td data-label="مشتری">${esc(o.customerName||'—')}<small class="gt-pickup-recipient">تحویل‌گیرنده: ${esc(recipient.name||'—')}</small></td><td data-label="شماره و تاریخ">${esc(fa(o.orderNo||'—'))} • <span title="تاریخ ثبت سفارش: ${esc(formatDateTime24(o.createdAt))}">${o.scheduledBusinessDay?esc(dateLabel(o.scheduledBusinessDay)):'تعیین نشده'}</span></td><td data-label="پلاک">${plateViewHtml(recipient.plate,'بدون پلاک',true)}</td><td data-label="شماره تماس">${esc(fa(recipient.phone||o.customerPhone||'—'))}</td><td data-label="تعداد اقلام">${cancelled?'خروج بدون کالا':qty((o.items||[]).length)+' قلم'}</td><td data-label="عملیات" class="bt-col-actions"><button type="button" class="btn btn-success btn-sm" data-action="open-pickup-exit" data-id="${esc(o.id)}">${icon('check',14)} ثبت خروج</button></td></tr>`;
}
function gateCancelledVisitRow(v){
 return `<tr data-cancelled-visit="${esc(v.id)}"><td data-label="مشتری">${esc(v.customer?.name||'—')}</td><td data-label="شماره و تاریخ">${esc(fa(v.order?.orderNo||'بدون سفارش'))} • <span title="تاریخ ثبت سفارش: ${esc(formatDateTime24(v.order?.createdAt))}">${v.order?.scheduledBusinessDay?esc(dateLabel(v.order.scheduledBusinessDay)):'تعیین نشده'}</span></td><td data-label="پلاک">${plateViewHtml(v.plate||v.customer?.plate,'بدون پلاک',true)}</td><td data-label="شماره تماس">${esc(fa(v.customer?.phone||'—'))}</td><td data-label="تعداد اقلام">لغو؛ خروج بدون کالا</td><td data-label="عملیات" class="bt-col-actions"><button type="button" class="btn btn-success btn-sm" data-action="cancelled-onsite-exit" data-id="${esc(v.id)}">کنترل و ثبت خروج</button></td></tr>`;
}
function gateCustomerExitRow(o){
 return `<tr data-customer-exit="${esc(o.id)}"><td data-label="مشتری">${esc(o.customerName||'—')}</td><td data-label="شماره و تاریخ">${esc(fa(o.orderNo||'—'))}</td><td data-label="پلاک">${plateViewHtml(o.plate,'بدون پلاک',true)}</td><td data-label="شماره تماس">${esc(fa(o.phone||'—'))}</td><td data-label="تعداد اقلام">خروج مراجعه‌کننده؛ پخش جداگانه</td><td data-label="عملیات" class="bt-col-actions"><button type="button" class="btn btn-success btn-sm" data-action="confirm-customer-exit" data-id="${esc(o.id)}">کنترل و ثبت خروج</button></td></tr>`;
}
function gateExitTable(rows,pickups=[],cancelled=[],customers=[]){
 if(!rows.length&&!pickups.length&&!cancelled.length&&!customers.length)return '';
 return `<div class="bt-table-wrap"><table class="bt-table gt-exit-table"><caption class="bt-caption">سفارش‌های آماده خروج</caption><thead><tr><th scope="col">مشتری</th><th scope="col">شماره و تاریخ</th><th scope="col">پلاک</th><th scope="col">شماره تماس</th><th scope="col">تعداد اقلام</th><th scope="col">عملیات</th></tr></thead><tbody>${rows.map(gateExitRow).join('')}${pickups.map(gatePickupExitRow).join('')}${cancelled.map(gateCancelledVisitRow).join('')}${customers.map(gateCustomerExitRow).join('')}</tbody></table></div>`;
}
function renderGateExit(orders,pickups=[],cancelled=[]){
 const activeIds=new Set(pickups.map(o=>o.id));
 const regular=orders.filter(o=>!activeIds.has(o.id));
 const ready=pickups.filter(o=>o.cancellation?.status==='EXIT_APPROVED'||(o.status==='SETTLED'&&o.handover));
 return `<section class="sd-panel gt-exit-panel"><div class="sd-head"><div class="sd-head-main"><span class="sd-head-ico" style="background:var(--green-bg);color:var(--green)">${icon('check',19)}</span><div><h2>سفارش‌های آماده خروج</h2><p>اقلام و وزن سفارش‌های مجاز به خروج را با بار واقعی تطبیق دهید.</p></div></div><div class="sd-count"><strong>${qty(regular.length+ready.length+cancelled.length)}</strong><span>آماده</span></div></div><div class="gt-exit-list" id="gateExitRows">${gateExitTable(regular,ready,cancelled)||sdEmpty('check','سفارشی آماده خروج نیست','پس از ثبت خروج توسط فروش یا تأیید انصراف، مورد برای کنترل نگهبانی اینجا قرار می‌گیرد.')}</div><div id="gateExitNotification"></div><div id="exitEditor" style="padding:0 20px 20px"></div></section>`;
}
async function openPickupExit(id,btn){
 const host=$('#exitEditor');if(!host)return;const seq=app.gateExitEditorSeq=(Number(app.gateExitEditorSeq)||0)+1;
 host.innerHTML='<section class="sd-panel gt-exit-editor"><div class="gt-exit-loading" role="status">در حال دریافت جزئیات سفارش…</div></section>';
 if(btn){btn.disabled=true;btn.setAttribute('aria-busy','true');}
 try{
  const rows=(await api('/api/pickup/active?id='+encodeURIComponent(id))).orders||[];
  const o=rows.find(x=>x.id===id&&(x.cancellation?.status==='EXIT_APPROVED'||(x.status==='SETTLED'&&x.handover)));
  if(!o)throw Error('این سفارش دیگر آماده خروج نیست؛ فهرست را به‌روزرسانی کنید.');
  if(!document.contains(host)||app.gateExitEditorSeq!==seq)return;
  const cancelled=o.cancellation?.status==='EXIT_APPROVED',person=o.recipient||{};
  const items=(o.items||[]).map(i=>`<tr><td data-label="تطبیق"><label class="gt-check"><input type="checkbox" data-pickup-check="${esc(i.itemId)}"><span>تطبیق ${esc(i.productName||'قلم')}</span></label></td><td data-label="محصول">${esc(i.productName||'—')}</td><td data-label="وزن تحویلی">${qty(i.deliveredKg)} کیلوگرم</td></tr>`).join('');
  host.innerHTML=`<section class="sd-panel gt-exit-editor" data-pickup-exit-editor="${esc(o.id)}"><div class="sd-head"><div><h2>کنترل خروج سفارش ${esc(fa(o.orderNo||'—'))}</h2><p>مشخصات مراجعه‌کننده و اقلام را پیش از خروج کنترل کنید.</p></div></div><div class="sd-pad gate-detail">${gateDetailSection('مشخصات سفارش و تحویل‌گیرنده',gateDetailFact('صاحب سفارش',esc(o.customerName||'—'))+gateDetailFact('تماس صاحب سفارش',`<bdi dir="ltr">${esc(fa(o.customerPhone||'—'))}</bdi>`)+gateDetailFact('تاریخ',o.scheduledBusinessDay?esc(dateLabel(o.scheduledBusinessDay)):'تعیین نشده')+gateDetailFact('تاریخ ثبت سفارش',esc(formatDateTime24(o.createdAt)))+gateDetailFact('تحویل‌گیرنده',esc(person.name||'—'))+gateDetailFact('تماس تحویل‌گیرنده',`<bdi dir="ltr">${esc(fa(person.phone||'—'))}</bdi>`)+gateDetailFact('وسیله و پلاک',esc([person.vehicleType,person.carType,person.plate].filter(Boolean).join(' — ')||'بدون وسیله')))}${cancelled?'':gateSealHtml(o.sealNumbers)}${cancelled?`<p>خروج بدون کالا؛ انصراف توسط انبار و فروش تأیید شده است.</p>${o.cancellation.returnedGoods?'<label class="gt-check"><input type="checkbox" data-pickup-no-goods><span>کنترل کردم مراجعه‌کننده هیچ کالایی همراه ندارد.</span></label>':''}`:`<div class="bt-table-wrap"><table class="bt-table gt-exit-items-table"><caption class="bt-caption">کنترل اقلام خروج</caption><thead><tr><th>تطبیق</th><th>محصول</th><th>وزن تحویلی</th></tr></thead><tbody>${items||'<tr><td colspan="3">قلمی برای کنترل نیست.</td></tr>'}</tbody></table></div>`}</div><p id="exitMsg" class="form-error gt-exit-msg" role="alert" hidden></p><div class="sd-submit-bar"><small>${cancelled?'خروج بدون کالا ثبت می‌شود.':'همه اقلام را با بار واقعی تطبیق دهید.'}</small><button type="button" class="btn btn-success btn-lg" data-action="${cancelled?'pickup-cancellation-exit':'pickup-goods-exit'}" data-id="${esc(o.id)}">ثبت خروج نهایی${cancelled?' بدون کالا':''}</button></div></section>`;
  host.scrollIntoView({behavior:'smooth',block:'nearest'});
 }catch(e){if(document.contains(host)&&app.gateExitEditorSeq===seq){host.innerHTML=`<section class="sd-panel gt-exit-editor"><p class="form-error" role="alert">${esc(e.message||'دریافت اطلاعات ناموفق بود.')}</p></section>`;toast(e.message);}}
 finally{if(btn&&document.contains(btn)){btn.disabled=false;btn.removeAttribute('aria-busy');}}
}
async function confirmPickupExit(button){
 const editor=button.closest('[data-pickup-exit-editor]');if(!editor||button.disabled)return;
 const checks=[...editor.querySelectorAll('[data-pickup-check]')],missing=checks.filter(x=>!x.checked),msg=editor.querySelector('#exitMsg');
 checks.forEach(x=>x.closest('.gt-check')?.classList.toggle('gt-check-missing',!x.checked));
 if(editor.querySelector('[data-pickup-no-goods]')&&!editor.querySelector('[data-pickup-no-goods]').checked){msg.textContent='ابتدا خروج بدون کالا را کنترل و تأیید کنید.';msg.hidden=false;return;}
 if(missing.length){msg.textContent='ابتدا همهٔ اقلام بار را کنترل و تیک بزنید.';msg.hidden=false;missing[0].scrollIntoView({behavior:'smooth',block:'center'});return;}
 const action=button.dataset.action==='pickup-goods-exit'?'goods-exit':'cancellation-exit';button.disabled=true;button.setAttribute('aria-busy','true');
 try{await api('/api/pickup/'+encodeURIComponent(button.dataset.id)+'/'+action,{method:'POST',body:JSON.stringify({checkedItems:checks.filter(x=>x.checked).map(x=>x.dataset.pickupCheck),...(action==='cancellation-exit'?{confirmedNoGoods:true}:{})})});toast('خروج نهایی ثبت شد.');await renderGate('exit');await refreshIndicators();}
 catch(e){button.disabled=false;button.removeAttribute('aria-busy');msg.hidden=false;msg.textContent=e.message||'ثبت خروج انجام نشد؛ دوباره تلاش کنید.';toast(msg.textContent);}
}
function bindGate(tab){
  const c=$('#content');
  c.onclick=async e=>{
    const dispatchTab=e.target.closest('[data-gate-dispatch-tab]');
    if(dispatchTab){app.gateDispatchTab='leaving';return;}
    const b=e.target.closest('[data-sub]');
    if(b){const [k,v]=b.dataset.sub.split(':'); if(k==='gate'){app.sub.gate=v; return renderGate(v);} return;}
    const gateAction=e.target.closest('[data-gate]');
    if(gateAction&&c.contains(gateAction))return handleGateDispatchAction(gateAction);
    const el=e.target.closest('[data-action]'); if(!el||!c.contains(el))return;
    const a=el.dataset.action;
    if(a==='pickup-goods-exit'||a==='pickup-cancellation-exit')return confirmPickupExit(el);
    if(a==='open-pickup-exit')return openPickupExit(el.dataset.id,el);
    if(a==='gate-order-history')return gateOrderHistory(el.dataset.id);
    if(a==='cancelled-onsite-exit')return confirmCancelledOnsiteExit(el);
    if(a==='confirm-customer-exit')return confirmCustomerExit(el);
    if(a==='open-exit')return openExit(el.dataset.id,el);
    if(a==='confirm-exit')return confirmExit(el.dataset.id);
    if(a==='pick-customer')return pickCustomer(Number(el.dataset.index));
  };
  const f=$('#gateForm'); if(f)f.addEventListener('submit',submitGate);
  if(app.features?.pickupStaging)bindPickupGateEntry();
  const nv=$('#noVehicle'); if(nv)nv.addEventListener('change',()=>{const box=$('#plateBox');if(box)box.hidden=nv.checked;if(nv.checked&&$('#plateSuggest'))$('#plateSuggest').innerHTML='';syncGateVehicleFields();});
  f?.elements.vehicleType?.addEventListener('change',syncGateVehicleFields);syncGateVehicleFields();
  if($('#plateBox'))$('#plateBox').innerHTML=plateEditorHtml('',f?.elements.vehicleType?.value||'');
}

function bindWarehouseVisitHistory(content=$('#content')){
  if(!content)return;
  content.onclick=async e=>{
    const button=e.target.closest('[data-action="warehouse-visit-order-details"]');
    if(!button||!content.contains(button))return;
    return warehouseVisitOrderHistory(button.dataset.id);
  };
}

// The unified queue keeps the previous regular / pickup / cancellation order,
// without downloading every record or disturbing the open exit editor.
function renderGateExitPaged(){
 const root=$('#content');root.innerHTML=renderGateExit([],[],[]);bindGate('exit');
 const host=root.querySelector('#gateExitRows');host.innerHTML='<div role="status">در حال دریافت اطلاعات…</div>';
 host.insertAdjacentHTML('afterend','<div id="gateExitPages" class="wh-delivered-pages" aria-live="polite"></div>');
 const pager=storePagerCreate({root,host,pages:root.querySelector('#gateExitPages'),current:()=>app.page==='gate'&&app.sub.gate==='exit',unit:'اقدام',refreshLimit:100,rowsFrom:d=>d.rows||[],rowKey:r=>r.kind+':'+r.value.id,
  url:(offset,revision,limit=10)=>`/api/gate/exit-page?limit=${limit}&offset=${offset}${revision?'&revision='+encodeURIComponent(revision):''}`,
  renderRows:rows=>gateExitTable(rows.filter(r=>r.kind==='regular').map(r=>r.value),rows.filter(r=>r.kind==='pickup').map(r=>r.value),rows.filter(r=>r.kind==='cancelled').map(r=>r.value),rows.filter(r=>r.kind==='customer').map(r=>r.value)),
  empty:()=>sdEmpty('check','سفارشی آماده خروج نیست','پس از ثبت خروج توسط فروش یا تأیید انصراف، مورد برای کنترل نگهبانی اینجا قرار می‌گیرد.'),
  onPage:d=>{const count=root.querySelector('.gt-exit-panel .sd-count strong');if(count)count.textContent=qty(d.total);}});
 if(app.timer)clearInterval(app.timer);app.timer=setInterval(()=>void pager.refresh(),3500);
}

async function gateExitReveal(id,kind){
 const host=$('#gateExitNotification');if(!host)return null;
 const data=await api('/api/gate/exit-page?limit=100&id='+encodeURIComponent(id));
 if(!host.isConnected||app.page!=='gate'||app.sub.gate!=='exit')return null;
 const row=(data.rows||[]).find(r=>r.kind===kind&&r.value.id===id);if(!row)return null;
 host.innerHTML=`<section class="sd-panel"><h3>مورد انتخاب‌شده از اعلان</h3>${gateExitTable(kind==='regular'?[row.value]:[],kind==='pickup'?[row.value]:[],kind==='cancelled'?[row.value]:[],kind==='customer'?[row.value]:[])}</section>`;
 return host.querySelector(kind==='cancelled'?'[data-cancelled-visit]':kind==='pickup'?'[data-pickup-exit]':kind==='customer'?'[data-customer-exit]':'[data-action="open-exit"]');
}

async function confirmCustomerExit(button){
 if(button.disabled)return;
 if(!confirm('مراجعه‌کننده را کنترل کرده‌اید و خروج فیزیکی او ثبت شود؟ خروج محموله پخش به‌صورت جداگانه ثبت می‌شود.'))return;
 button.disabled=true;
 try{await api('/api/orders/'+encodeURIComponent(button.dataset.id)+'/customer-exit',{method:'POST',body:JSON.stringify({confirmedVisitor:true})});toast('خروج مراجعه‌کننده ثبت شد.');await renderGate('exit');await refreshIndicators();}
 catch(e){button.disabled=false;toast(e.message||'ثبت خروج انجام نشد.');}
}

// The waiting desk contains only unfinished visits, including earlier days.
// Fetch each page from the server instead of reading and hiding the whole queue.
function renderGateWaitingPaged(){
 const root=$('#content');root.innerHTML=renderGateWaiting([]);
 const host=root.querySelector('#gateWaitingRows');host.innerHTML='<div role="status">در حال دریافت اطلاعات…</div>';
 host.insertAdjacentHTML('afterend','<div id="gateWaitingPages" class="sd-pad" aria-live="polite"></div>');
 const pager=storePagerCreate({root,host,pages:root.querySelector('#gateWaitingPages'),current:()=>app.page==='gate'&&app.sub.gate==='waiting',unit:'مراجعه',refreshLimit:100,rowsFrom:d=>d.visits||[],
  url:(offset,revision,limit=10)=>`/api/visits?view=daily&status=WAITING_SALES&limit=${limit}&offset=${offset}${revision?'&revision='+encodeURIComponent(revision):''}`,
  renderRows:gtWaitingTable,empty:()=>sdEmpty('user','صف فعالی وجود ندارد','با ثبت ورود مشتری، وضعیت مراجعه در این فهرست دیده می‌شود.'),
  onPage:d=>{const count=root.querySelector('#gateWaitingPanel .sd-count strong');if(count)count.textContent=qty(d.total);}});
 if(app.timer)clearInterval(app.timer);app.timer=setInterval(()=>void pager.refresh(),3500);
}

// Both roles share the same scoped API, but retain their own history filters.
function renderVisitHistoryPage(role){
 const root=$('#content'),filter=(app.visitHistoryFilters||={})[role]||((app.visitHistoryFilters[role])={q:'',from:'',to:'',all:false});
 const date=(name,label)=>`<div class="field"><label for="visit-history-${name}">${label}</label><input id="visit-history-${name}" class="jalali-date-input" data-target="${name}" value="${esc(isoToJalali(filter[name]||''))}" placeholder="۱۴۰۵/۰۷/۱۴" inputmode="numeric"><input type="hidden" name="${name}" value="${esc(filter[name]||'')}"></div>`;
 root.innerHTML=`<section class="sd-panel sd-pad"><form id="visitHistoryForm" class="history-search"><label for="gateHistorySearch">جستجوی سوابق مراجعه</label><div><input id="gateHistorySearch" name="q" type="search" maxlength="80" autocomplete="off" value="${esc(filter.q)}" placeholder="نام، شماره تماس، پلاک، کد یا شماره سفارش"><button type="submit" class="btn btn-secondary">جستجو</button></div><div class="gt-grid2">${date('from','از روز کاری')}${date('to','تا روز کاری')}</div><p>مراجعه‌های باز و مراجعه‌های تکمیل‌شدهٔ روز کاری جاری نمایش داده می‌شوند. برای سوابق قدیمی جستجو یا تاریخ را انتخاب کنید.</p><button type="button" class="btn btn-secondary btn-sm" data-visit-history-all>همه سوابق</button> <button type="button" class="btn btn-secondary btn-sm" data-visit-history-today>روز کاری جاری</button></form><div id="gateHistoryLive" aria-live="polite"><div role="status">در حال دریافت اطلاعات…</div></div><div id="visitHistoryPages"></div></section>`;
 bindJalaliDates(root);
 let pendingInput=false;const pageCurrent=()=>app.page===role&&app.sub[role]==='history';
 const current=()=>pageCurrent()&&!pendingInput;
 const pager=storePagerCreate({root,host:root.querySelector('#gateHistoryLive'),pages:root.querySelector('#visitHistoryPages'),current,unit:'مراجعه',refreshLimit:100,rowsFrom:d=>d.visits||[],
  url:(offset,revision,limit=10)=>{const p=new URLSearchParams({view:'daily',limit:String(limit),offset:String(offset)});if(filter.q)p.set('q',filter.q);if(filter.from)p.set('from',filter.from);if(filter.to)p.set('to',filter.to);if(filter.all)p.set('all','1');if(revision)p.set('revision',revision);return '/api/visits?'+p;},
  renderRows:rows=>renderGateHistory(rows,true,role==='warehouse'?'warehouse-visit-order-details':'gate-order-history'),empty:()=>renderGateHistory([],true,role==='warehouse'?'warehouse-visit-order-details':'gate-order-history')});
 const form=root.querySelector('#visitHistoryForm'),input=form.elements.q;let searchTimer;
 const apply=()=>{clearTimeout(searchTimer);if(!pageCurrent())return;pendingInput=false;if(!form.reportValidity())return;const from=form.elements.from.value,to=form.elements.to.value;if(from&&to&&from>to){toast('بازه تاریخ معتبر نیست.');return;}Object.assign(filter,{q:input.value.trim(),from,to,all:false});pager.reset();};
 form.onsubmit=e=>{e.preventDefault();apply();};input.addEventListener('input',()=>{clearTimeout(searchTimer);pendingInput=true;const state=app.storePager;if(state){state.generation++;state.loading=false;state.refreshing=false;}searchTimer=setTimeout(apply,200);});
 root.onclick=e=>{if(e.target.closest('[data-visit-history-all],[data-visit-history-today]')){clearTimeout(searchTimer);const all=!!e.target.closest('[data-visit-history-all]');Object.assign(filter,{q:'',from:'',to:'',all});return renderVisitHistoryPage(role);}const el=e.target.closest('[data-action]');if(!el)return;if(el.dataset.action==='gate-order-history')return gateOrderHistory(el.dataset.id);if(el.dataset.action==='warehouse-visit-order-details')return warehouseVisitOrderHistory(el.dataset.id);};
 if(app.timer)clearInterval(app.timer);app.timer=setInterval(()=>void pager.refresh(),3500);
}

// This queue is for viewing only; entry and exit remain separate actions.
function gateIncomingTable(orders){
 const rows=orders.map(o=>`<tr data-store-order-id="${esc(o.id)}"><td data-label="شماره سفارش">${esc(fa(o.orderNo||'—'))}</td><td data-label="مشتری"><b>${esc(o.customerName||'—')}</b><br><span dir="ltr">${esc(fa(o.customerPhone||'—'))}</span></td><td data-label="تاریخ تحویل">${o.deliveryDate?esc(dateLabel(o.deliveryDate)):(o.shipmentBusinessDay?esc(dateLabel(o.shipmentBusinessDay)):'تعیین نشده')}</td><td data-label="وضعیت">${badge(o.status)}${o.hasOpenVisit?'<br><small>مراجعه‌کننده وارد شده است</small>':''}</td><td data-label="اقلام">${qty(o.items.length)} قلم</td><td data-label="عملیات" class="bt-col-actions"><button type="button" class="btn btn-secondary btn-sm" data-action="gate-incoming-details" data-id="${esc(o.id)}">جزئیات و توضیحات</button></td></tr>`).join('');
 return `<div class="bt-table-wrap"><table class="bt-table gt-pickup-search-table"><caption class="bt-caption">سفارش‌های غیرحضوری تحویل در انبار</caption><thead><tr><th>شماره سفارش</th><th>مشتری و تماس</th><th>روز تحویل</th><th>وضعیت</th><th>اقلام</th><th>عملیات</th></tr></thead><tbody>${rows}</tbody></table></div>`;
}
// Values are supplied as already-escaped HTML so status badges and formatted numbers remain intact.
function gateDetailFact(label,value){return `<div class="gate-detail-fact"><dt>${esc(label)}</dt><dd>${value||'—'}</dd></div>`;}
function gateDetailSection(title,content){return `<section class="gate-detail-section"><h3>${esc(title)}</h3><dl class="gate-detail-grid">${content}</dl></section>`;}
async function openGateIncomingOrder(id){
 const notices=captureEntityNotices('order',id),account=app.user?.id,renderSeq=app.gateRenderSeq,detailSeq=app.gateIncomingDetailSeq=(Number(app.gateIncomingDetailSeq)||0)+1;
 const current=()=>app.user?.id===account&&app.page==='gate'&&app.sub.gate==='incoming-orders'&&app.gateRenderSeq===renderSeq&&app.gateIncomingDetailSeq===detailSeq;
 try{
  const data=await api('/api/gate/incoming-pickups?id='+encodeURIComponent(id));
  if(!current())return false;
  const o=(data.orders||[]).find(row=>row.id===id);
  if(!o){toast('این سفارش دیگر در فهرست سفارش‌های ورودی نیست.');return false;}
  const text=value=>`<div style="white-space:pre-wrap;overflow-wrap:anywhere">${esc(String(value||'').trim()?value:'—')}</div>`;
  const person=o.recipient;
  const items=(o.items||[]).map((i,k)=>`<tr><td data-label="ردیف">${fa(String(k+1))}</td><td data-label="محصول">${esc(i.productName||'—')}</td><td data-label="مقدار درخواستی">${qty(i.requestedQty??0)} ${esc(i.requestedUnit||'')}</td><td data-label="وزن تحویلی">${i.deliveredKg==null?'ثبت نشده':qty(i.deliveredKg)+' کیلوگرم'}</td><td data-label="وضعیت">${badge(i.itemStatus)}</td><td data-label="توضیحات سفارش">${text(i.description)}</td><td data-label="توضیحات انبار">${text(i.warehouseNote)}</td></tr>`).join('');
  const fact=gateDetailFact;
  openModal('جزئیات سفارش ورودی',`<div class="gate-pickup-search-detail gate-detail" data-gate-incoming-detail>
   ${gateDetailSection('مشخصات سفارش',fact('شماره سفارش',esc(fa(o.orderNo||'—')))+fact('وضعیت',badge(o.status))+fact('روش دریافت','تحویل در انبار')+fact('زمان ثبت',esc(formatDateTime24(o.createdAt)))+fact('ثبت‌کننده',esc(o.createdByName||'—'))+fact('تاریخ تحویل',o.deliveryDate?esc(dateLabel(o.deliveryDate)):'تعیین نشده')+fact('موعد کاری',o.shipmentBusinessDay?esc(dateLabel(o.shipmentBusinessDay)):'تعیین نشده'))}
   ${gateDetailSection('مشتری و ورود',fact('مشتری',esc(o.customerName||'—'))+fact('تماس',`<bdi dir="ltr">${esc(fa(o.customerPhone||'—'))}</bdi>`)+fact('ورود مراجعه‌کننده',o.hasOpenVisit?'ثبت شده در '+esc(formatDateTime24(o.enteredAt)):'ثبت نشده')+(person?fact('تحویل‌گیرنده',esc(person.name||'—'))+fact('تماس تحویل‌گیرنده',`<bdi dir="ltr">${esc(fa(person.phone||'—'))}</bdi>`)+fact('وسیله و پلاک',esc([person.vehicleType,person.carType,person.plate].filter(Boolean).join(' — ')||'بدون وسیله')):''))}
   ${gateDetailSection('سند انبار',fact('شماره سند انبار',esc(fa(o.warehouseDocumentNo||'—')))+(o.warehouseCompletedAt?fact('زمان ثبت سند',esc(formatDateTime24(o.warehouseCompletedAt))):''))}
   <section class="gate-detail-section"><h3>توضیحات</h3><div class="gate-detail-notes"><div><b>توضیحات کلی سفارش</b>${text(o.notes)}</div><div><b>توضیحات کلی انبار</b>${text(o.warehouseDocumentNote)}</div>${o.cancellation?`<div><b>توضیحات درخواست انصراف</b>${text(o.cancellation.reason)}</div>`:''}</div></section>
   <section class="gate-detail-section"><h3>اقلام و توضیحات سفارش</h3><div class="bt-table-wrap"><table class="bt-table gt-pickup-search-table"><caption class="bt-caption">اقلام و توضیحات سفارش</caption><thead><tr><th>ردیف</th><th>محصول</th><th>مقدار درخواستی</th><th>وزن تحویلی</th><th>وضعیت</th><th>توضیحات سفارش</th><th>توضیحات انبار</th></tr></thead><tbody>${items||'<tr><td colspan="7">قلمی ثبت نشده است.</td></tr>'}</tbody></table></div></section><div class="modal-actions"><button type="button" class="btn btn-secondary" data-action="close-modal">بستن</button></div></div>`);
  finishEntityNotices(notices);return true;
 }catch(e){if(current())toast(e.message||'دریافت جزئیات سفارش ناموفق بود.');return false;}
}
function renderGateIncomingOrders(){
 const root=$('#content');
 if(!app.features?.pickupStaging){root.innerHTML='<section class="sd-panel sd-pad"><h2>سفارش ورودی</h2><p>گردش تحویل در انبار فعال نیست.</p></section>';return;}
 root.innerHTML=`<section class="sd-panel sd-pad"><h2>سفارش ورودی</h2><p>سفارش‌های غیرحضوری با تحویل در انبار، از ثبت تا خروج نهایی، همراه سفارش‌های آتی نمایش داده می‌شوند.</p><form data-gate-incoming-search><label>جست‌وجو با شماره سفارش، نام یا شماره تماس <input type="search" name="q" maxlength="80" autocomplete="off"></label> <button class="btn btn-secondary btn-sm" type="submit">جست‌وجو</button></form><div data-gate-incoming-list role="region" aria-label="سفارش‌های ورودی"><div role="status">در حال دریافت اطلاعات…</div></div><div data-gate-incoming-pages aria-live="polite"></div></section>`;
 const host=root.querySelector('[data-gate-incoming-list]'),form=root.querySelector('[data-gate-incoming-search]');let query='',timer;
 const pager=storePagerCreate({root,host,pages:root.querySelector('[data-gate-incoming-pages]'),current:()=>app.page==='gate'&&app.sub.gate==='incoming-orders',unit:'سفارش',refreshLimit:100,
  url:(offset,revision,limit=10)=>`/api/gate/incoming-pickups?offset=${offset}&limit=${limit}${query?'&q='+encodeURIComponent(query):''}${revision?'&revision='+encodeURIComponent(revision):''}`,
  renderRows:gateIncomingTable,empty:()=>sdEmpty('clipboard','سفارشی یافت نشد','سفارش‌های فعال تحویل در انبار در این بخش نمایش داده می‌شوند.')});
 const search=()=>{clearTimeout(timer);if(app.page!=='gate'||app.sub.gate!=='incoming-orders'||!root.contains(form))return;query=form.elements.q.value.trim();pager.reset();};
 form.onsubmit=e=>{e.preventDefault();search();};form.elements.q.addEventListener('input',()=>{clearTimeout(timer);const state=app.storePager;if(state){state.generation++;state.loading=false;state.refreshing=false;}timer=setTimeout(search,250);});
 root.onclick=e=>{const b=e.target.closest('[data-action="gate-incoming-details"]');if(b)void openGateIncomingOrder(b.dataset.id);};
 if(app.timer)clearInterval(app.timer);app.timer=setInterval(()=>void pager.refresh(),3500);
}

function openGatePickupDetails(o){
 const lines=(o.items||[]).map(i=>`<tr><td data-label="محصول">${esc(i.productName||'—')}</td><td data-label="مقدار درخواستی">${qty(i.requestedQty)} ${esc(i.requestedUnit||'')}</td></tr>`).join('');
 const fact=gateDetailFact;
 openModal('جزئیات سفارش غیرحضوری',`<div class="gate-pickup-search-detail gate-detail">
  ${gateDetailSection('مشخصات سفارش',fact('شماره سفارش',esc(fa(o.orderNo||'—')))+fact('وضعیت',badge(o.status))+fact('تاریخ',o.scheduledBusinessDay?esc(dateLabel(o.scheduledBusinessDay)):'تعیین نشده')+fact('تاریخ ثبت سفارش',esc(formatDateTime24(o.createdAt)))+(showFutureDeliveryDate(o)?fact('تاریخ تحویل',esc(dateLabel(o.deliveryDate))):''))}
  ${gateDetailSection('مشخصات مشتری',fact('مشتری',esc(o.customerName||'—'))+fact('شماره تماس',`<bdi dir="ltr">${esc(fa(o.customerPhone||'—'))}</bdi>`))}
  <section class="gate-detail-section"><h3>اقلام سفارش</h3><div class="bt-table-wrap"><table class="bt-table"><caption class="bt-caption">اقلام سفارش</caption><thead><tr><th>محصول</th><th>مقدار درخواستی</th></tr></thead><tbody>${lines||'<tr><td colspan="2">قلمی ثبت نشده است.</td></tr>'}</tbody></table></div></section><div class="modal-actions"><button type="button" class="btn btn-secondary" data-action="close-modal">بستن</button></div></div>`);
}

function bindPickupGateEntry(){
 const input=$('#pickupOrderSearch'),results=document.querySelector('[data-pickup-results]'),selected=document.querySelector('[data-pickup-selected]'),clear=document.querySelector('[data-pickup-clear]');
 if(!input||!results||!selected||!clear)return;
 let timer=0,seq=0;app.pickupSelected=null;
 const listButton=document.querySelector('[data-pickup-list]'),entryPanel=document.querySelector('.gt-entry-panel'),listPanel=document.querySelector('[data-pickup-list-page]'),listResults=document.querySelector('[data-pickup-list-results]'),reviewResults=document.querySelector('[data-pickup-review-results]'),listSearch=$('#pickupListSearch');
 const resultRows=new Map();
 function renderPickupResults(host,data,list=false,review=false){
  const rows=data.orders||[];resultRows.set(host,rows);
  host.innerHTML=`<div class="bt-table-wrap"><table class="bt-table gt-pickup-search-table"><caption class="bt-caption">${review?'سفارش‌های نیازمند بررسی':list?'سفارش‌های امروز در انتظار ثبت ورود':'نتایج جستجوی سفارش'}</caption><thead><tr><th scope="col">شماره سفارش</th><th scope="col">مشتری</th><th scope="col">شماره تماس</th><th scope="col">تاریخ</th><th scope="col">عملیات</th></tr></thead><tbody>${rows.map((o,i)=>`<tr><td data-label="شماره سفارش">${esc(fa(o.orderNo||'—'))}</td><td data-label="مشتری">${esc(o.customerName||'—')}</td><td data-label="شماره تماس">${esc(fa(o.customerPhone||''))}</td><td data-label="تاریخ" title="تاریخ ثبت سفارش: ${esc(formatDateTime24(o.createdAt))}">${o.scheduledBusinessDay?esc(dateLabel(o.scheduledBusinessDay)):'تعیین نشده'}${showFutureDeliveryDate(o)?`<br><small>تاریخ تحویل: ${esc(dateLabel(o.deliveryDate))}</small>`:''}<br><small>ثبت: ${esc(formatDateTime24(o.createdAt))}</small></td><td data-label="عملیات" class="bt-col-actions"><div class="bt-actions"><button type="button" class="btn btn-secondary btn-sm" data-pickup-details="${i}">جزئیات سفارش</button><button type="button" class="btn btn-secondary btn-sm" data-pickup-choose="${i}" ${o.hasOpenVisit||o.entryBlockedByLegacy||o.entryAllowedNow===false?'disabled':''}>${o.hasOpenVisit?'مراجعه باز دارد':o.entryBlockedByLegacy?'سند قدیمی نیازمند بررسی':o.entryAllowedNow===false?(o.entryDateBasis==='CALENDAR_DAY'&&!o.deliveryDate?'تاریخ تحویل تعیین نشده':'خارج از بازهٔ ورود'):'انتخاب سفارش'}</button></div></td></tr>`).join('')||'<tr><td colspan="5">سفارشی یافت نشد.</td></tr>'}</tbody></table></div>`;
  if(list){const offset=data.offset||0,limit=data.limit||50,total=data.total||0;host.insertAdjacentHTML('beforeend',`<nav class="gt-pickup-list-pages" aria-label="صفحات سفارش‌ها"><span>${total?qty(offset+1)+' تا '+qty(Math.min(offset+rows.length,total))+' از '+qty(total):'۰ سفارش'}</span> <button type="button" class="btn btn-secondary btn-sm" ${review?'data-pickup-review-page':'data-pickup-page'}="${Math.max(0,offset-limit)}" ${offset===0?'disabled':''}>صفحه قبل</button> <button type="button" class="btn btn-secondary btn-sm" ${review?'data-pickup-review-page':'data-pickup-page'}="${offset+limit}" ${offset+limit>=total?'disabled':''}>صفحه بعد</button></nav>`);}
 }
 async function loadPickupResults(host,url,list,id,review=false){
  resultRows.delete(host);host.textContent='در حال دریافت سفارش‌ها…';
  try{const data=await api(url);if(seq!==id||!host.isConnected)return;renderPickupResults(host,data,list,review);}
  catch(e){if(seq===id&&host.isConnected){host.textContent='خطا در دریافت سفارش‌ها: '+e.message;if(list)host.insertAdjacentHTML('beforeend',review?' <button type="button" class="btn btn-secondary btn-sm" data-pickup-review-retry>تلاش مجدد</button>':' <button type="button" class="btn btn-secondary btn-sm" data-pickup-retry>تلاش مجدد</button>');}}
 }
 function loadList(offset=0,reviewOffset=0){const q=listSearch.value.trim(),id=++seq;loadPickupResults(listResults,'/api/pickup/orders?view=entry&offset='+encodeURIComponent(offset)+'&q='+encodeURIComponent(q),true,id);loadPickupResults(reviewResults,'/api/pickup/orders?view=review&offset='+encodeURIComponent(reviewOffset)+'&q='+encodeURIComponent(q),true,id,true);}
 function showEntry(){++seq;clearTimeout(timer);listPanel.hidden=true;entryPanel.hidden=false;listButton?.focus();}
 input.addEventListener('input',()=>{clearTimeout(timer);const search=input.value.trim(),id=++seq;if(search.length<2){results.innerHTML='';return;}timer=setTimeout(()=>loadPickupResults(results,'/api/pickup/orders?q='+encodeURIComponent(search),false,id),250);});
 listButton?.addEventListener('click',()=>{clearTimeout(timer);++seq;results.innerHTML='';entryPanel.hidden=true;listPanel.hidden=false;listSearch.value='';$('#pickupListTitle').focus();loadList();});
 listPanel?.querySelector('[data-pickup-list-back]').addEventListener('click',showEntry);
 listSearch?.addEventListener('input',()=>{clearTimeout(timer);++seq;timer=setTimeout(()=>loadList(),250);});
 const name=$('#gateCustomerName'),phone=$('#gateCustomerPhone');
 let otherDraft={name:'',phone:''};
 function resetPickupVehicle(){
  const form=$('#gateForm');form.elements.vehicleType.value='خودرو';form.elements.carType.value='';form.elements.purpose.value='';$('#noVehicle').checked=false;$('#plateBox').hidden=false;
  app.plate={a:'',letter:'ب',c:'',province:''};$('#plateBox').innerHTML=plateEditorHtml('','خودرو');$('#plateSuggest').innerHTML='';app.customerMatches=[];bindPlate();syncGateVehicleFields();
 }
 function setRecipientMode(other){
  if(!app.pickupSelected)return;
  name.readOnly=!other;phone.readOnly=!other;
  name.value=other?otherDraft.name:app.pickupSelected.customerName||'';
  phone.value=other?otherDraft.phone:app.pickupSelected.customerPhone||'';
  document.querySelector('label[for=gateCustomerName]').textContent=other?'نام تحویل‌گیرنده':'نام صاحب سفارش';
  document.querySelector('label[for=gateCustomerPhone]').textContent=other?'شماره تماس تحویل‌گیرنده':'شماره تماس صاحب سفارش';
  document.querySelector('[data-gate-person-title]').textContent=other?'مشخصات تحویل‌گیرنده':'مشخصات صاحب سفارش';
  $('#gateCustId').value='';$('#gateCustomerCodeValue').value='';$('#gateCustCode').value='';$('#gateCustomerResults').innerHTML='';$('#gateCustChip').innerHTML='';$('#gateCustCode').disabled=!other;document.querySelector('.cust-code-entry').style.display=other?'':'none';
  const form=$('#gateForm'),vehicle=other?'':app.pickupSelected.customerVehicleType,plate=other?'':app.pickupSelected.customerPlate;
  form.elements.vehicleType.value=vehicle==='موتورسیکلت'||(vehicle==='بدون وسیله'&&/^\d{3}-?\d{5}$/.test(en(plate||'').replace(/\s/g,'')))?'موتورسیکلت':'خودرو';form.elements.carType.value=other?'':(app.pickupSelected.customerCarType||'');$('#noVehicle').checked=vehicle==='بدون وسیله'&&!plate;$('#plateBox').hidden=$('#noVehicle').checked;$('#plateBox').innerHTML=plateEditorHtml(plate||'',form.elements.vehicleType.value);bindPlate();syncGateVehicleFields();
  document.querySelector('[data-pickup-mode-help]').textContent=other?'مشخصات شخصی که واقعاً برای تحویل مراجعه کرده است را وارد کنید.':'خود صاحب سفارش برای تحویل مراجعه کرده است.';
 }
 selected.addEventListener('change',e=>{
  if(!e.target.matches('[data-pickup-other]'))return;
  if(!e.target.checked)otherDraft={name:name.value,phone:phone.value};
  setRecipientMode(e.target.checked);if(e.target.checked)name.focus();
 });
 function handlePickupResultClick(e,host){
  const reviewPage=e.target.closest('[data-pickup-review-page]');if(reviewPage&&!reviewPage.disabled){clearTimeout(timer);loadList(0,Number(reviewPage.dataset.pickupReviewPage)||0);return;}
  if(e.target.closest('[data-pickup-review-retry]')){loadList();return;}
  const page=e.target.closest('[data-pickup-page]');if(page&&!page.disabled){clearTimeout(timer);loadList(Number(page.dataset.pickupPage)||0);return;}
  if(e.target.closest('[data-pickup-retry]')){loadList();return;}
  const rows=resultRows.get(host)||[];
  const details=e.target.closest('[data-pickup-details]');
  if(details){const o=rows[Number(details.dataset.pickupDetails)];if(o)openGatePickupDetails(o);return;}
  const button=e.target.closest('[data-pickup-choose]');if(!button)return;
  const o=rows[Number(button.dataset.pickupChoose)];if(!o)return;
  if(host===listResults)showEntry();
  ++seq;clearTimeout(timer);app.pickupSelected=o;otherDraft={name:'',phone:''};resetPickupVehicle();
  selected.innerHTML=`<p>سفارش ${esc(fa(o.orderNo||'—'))} • صاحب سفارش: ${esc(o.customerName||'—')} • ${esc(fa(o.customerPhone||''))}</p><label class="gt-switch"><input type="checkbox" data-pickup-other> ثبت تحویل‌گیرنده</label> <span data-pickup-mode-help></span>`;
  results.innerHTML='';input.disabled=true;if(listButton)listButton.disabled=true;clear.hidden=false;
  $('#gateCustCode').value='';$('#gateCustCode').disabled=true;document.querySelector('.cust-code-entry').style.display='none';
  $('#gateCustId').value='';$('#gateCustomerCodeValue').value='';$('#gateCustomerResults').innerHTML='';$('#gateCustChip').innerHTML='';$('#plateSuggest').innerHTML='';app.customerMatches=[];
  document.querySelector('[data-gate-entry-title]').textContent='ثبت ورود برای تحویل سفارش';
  document.querySelector('[data-gate-entry-help]').textContent='اگر شخص دیگری برای تحویل مراجعه کرده، گزینه ثبت تحویل‌گیرنده را فعال کنید.';
  document.querySelector('[data-gate-entry-badge]').textContent='مراجعه برای تحویل در انبار';
  document.querySelector('[data-gate-entry-submit-help]').textContent='پس از ثبت، به انبار اطلاع داده می‌شود؛ سفارش تازه‌ای ساخته نمی‌شود.';
  $('#gateForm button[type=submit]').textContent='ثبت ورود برای تحویل';setRecipientMode(false);
 }
 results.addEventListener('click',e=>handlePickupResultClick(e,results));
 listResults?.addEventListener('click',e=>handlePickupResultClick(e,listResults));
 reviewResults?.addEventListener('click',e=>handlePickupResultClick(e,reviewResults));
 clear.addEventListener('click',()=>{
  ++seq;clearTimeout(timer);app.pickupSelected=null;otherDraft={name:'',phone:''};selected.innerHTML='';results.innerHTML='';input.disabled=false;if(listButton)listButton.disabled=false;input.value='';clear.hidden=true;
  name.readOnly=false;phone.readOnly=false;name.value='';phone.value='';resetPickupVehicle();
  document.querySelector('label[for=gateCustomerName]').textContent='نام و نام خانوادگی';document.querySelector('label[for=gateCustomerPhone]').textContent='شماره تماس';
  $('#gateCustCode').disabled=false;document.querySelector('.cust-code-entry').style.display='';
  document.querySelector('[data-gate-entry-title]').textContent='ثبت ورود مشتری';document.querySelector('[data-gate-entry-help]').textContent='مشتری را با شماره تماس جستجو و اطلاعات وسیله را جداگانه ثبت کنید.';
  document.querySelector('[data-gate-entry-badge]').textContent='ورود مستقیم به صف فروش';document.querySelector('[data-gate-person-title]').textContent='مشخصات مشتری';
  document.querySelector('[data-gate-entry-submit-help]').textContent='پس از ثبت، اعلان فوری برای کارتابل فروش ارسال می‌شود.';$('#gateForm button[type=submit]').textContent='ثبت ورود و ارسال به فروش';
 });
}

function syncGateVehicleFields(){
 const f=$('#gateForm'),field=$('#gateCarTypeField'),input=$('#gateCarType');if(!f||!field||!input)return;
 const none=!!$('#noVehicle')?.checked,vehicleField=$('#gateVehicleTypeField'),plateCol=f.querySelector('.gt-plate-col'),grid=f.querySelector('.gt-entry-vehicle');
 if(vehicleField)vehicleField.hidden=none;if(plateCol)plateCol.hidden=none;if(grid)grid.classList.toggle('is-no-vehicle',none);f.elements.vehicleType.disabled=none;
 const show=!none&&f.elements.vehicleType.value==='خودرو';field.hidden=!show;input.disabled=!show;input.required=show;
}
/* پلاک ایران — ظاهر جدید، همان کلاس‌ها */
function plateMarkup(p){
  const letters=['الف','ب','پ','ت','ث','ج','چ','ح','خ','د','ذ','ر','ز','ژ','س','ش','ص','ض','ط','ظ','ع','غ','ف','ق','ک','گ','ل','م','ن','و','ه','ی'];
  return `<div class="iran-plate"><div class="blue-strip"><span>IR<br>ایران</span></div><div class="plate-part"><input class="plate-a" maxlength="2" inputmode="numeric" value="${esc(p.a||'')}" placeholder="۱۲" aria-label="دو رقم اول"></div><div class="plate-part"><select class="plate-letter" aria-label="حرف پلاک">${letters.map(l=>`<option ${l===(p.letter||'ب')?'selected':''}>${l}</option>`).join('')}</select></div><div class="plate-part"><input class="plate-c" maxlength="3" inputmode="numeric" value="${esc(p.c||'')}" placeholder="۳۴۵" aria-label="سه رقم"></div><div class="plate-part plate-code"><input class="plate-province" maxlength="2" inputmode="numeric" value="${esc(p.province||'')}" placeholder="۶۷" aria-label="کد استان"></div></div><div class="plate-preview">${formatPlate(p)||'نمونه: ۱۲ ب ۴۵ - ۷'}</div>`;
}

/* کنترل خروج — برگه بررسی مدرن */
async function openExit(id,btn){
  const notices=captureEntityNotices('order',id);
  const host=$('#exitEditor');if(!host)return;
  const seq=app.gateExitEditorSeq=(Number(app.gateExitEditorSeq)||0)+1;
  // v37.34.0 — بازخورد فوری: کلیک «کنترل خروج» هرگز بی‌واکنش به نظر نمی‌رسد؛
  // برگه بلافاصله با وضعیت بارگذاری باز می‌شود و دکمه تا پایان دریافت اطلاعات قفل است.
  if(host){host.innerHTML=`<section class="sd-panel gt-exit-editor"><div class="gt-exit-loading" role="status">در حال دریافت اطلاعات فاکتور…</div></section>`;host.scrollIntoView({behavior:'smooth',block:'nearest'});}
  if(btn){btn.disabled=true;btn.setAttribute('aria-busy','true');}
  try{
    const d=await api('/api/orders/'+id); const o=d.order;
    if(!document.contains(host)||app.gateExitEditorSeq!==seq)return;
    host.innerHTML=`<section class="sd-panel gt-exit-editor">
      <div class="sd-head"><div class="sd-head-main"><span class="sd-head-ico" style="background:var(--green-bg);color:var(--green)">${icon('truck',19)}</span><div><h2>کنترل خروج — ${esc(fa(o.payment?.invoiceNumber||o.orderNo||'—'))}</h2><div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-top:4px"><span>${esc(storeAwareOrderName(o))}</span>${plateViewHtml(o.customer?.plate, 'بدون پلاک', true)}</div></div></div></div>
      <div class="sd-pad">
        ${gateSealHtml(o.sealNumbers)}
        <div class="bt-table-wrap"><table class="bt-table gt-exit-items-table"><caption class="bt-caption">کنترل اقلام خروج</caption><thead><tr><th scope="col">تطبیق</th><th scope="col">محصول</th><th scope="col">وزن تحویلی</th><th scope="col">وضعیت</th></tr></thead><tbody>${o.items.filter(i=>i.itemStatus!=='CANCELLED').map(i=>`<tr><td data-label="تطبیق"><label class="gt-check"><input type="checkbox" data-exit-item="${esc(i.id)}" checked><span>تطبیق ${esc(i.product?.name||'قلم')}</span></label></td><td data-label="محصول">${esc(i.product?.name||'—')}</td><td data-label="وزن تحویلی">${qty(i.deliveredKg)} کیلوگرم</td><td data-label="وضعیت">${badge(i.itemStatus)}</td></tr>`).join('')||'<tr><td colspan="4">قلمی برای کنترل نیست.</td></tr>'}</tbody></table></div>
      </div>
      <p id="exitMsg" class="form-error gt-exit-msg" role="alert" hidden></p>
      <div class="sd-submit-bar"><small>همه اقلام فاکتور را با بار واقعی تطبیق دهید.</small><button class="btn btn-success btn-lg" data-action="confirm-exit" data-id="${id}">${icon('check',16)} ثبت خروج نهایی</button></div>
    </section>`;
    host.scrollIntoView({behavior:'smooth',block:'nearest'});
    finishEntityNotices(notices);return true;
  }catch(e){
    // v37.34.0 — خطا هم داخل خود برگه دیده می‌شود، نه فقط پیام گذرا
    if(document.contains(host)&&app.gateExitEditorSeq===seq){host.innerHTML=`<section class="sd-panel gt-exit-editor"><p class="form-error gt-exit-msg" role="alert">دریافت اطلاعات فاکتور انجام نشد: ${esc(e.message||'خطای نامشخص')} — دوباره روی «کنترل خروج» بزنید.</p></section>`;toast(e.message);}
  }finally{
    if(btn&&document.contains(btn)){btn.disabled=false;btn.removeAttribute('aria-busy');}
  }
}

/* ================================================================
   قدم ۳ — بازطراحی انبار (دومرحله‌ای) + کارتابل فروشگاه (v38)
   ================================================================ */

/* ---------------- انبار ---------------- */
app.wh38 = app.wh38 || { phase:'incoming', timer:null, storeTab:'incoming' };
if(!['incoming','preparing','history'].includes(app.wh38.storeTab)) app.wh38.storeTab='incoming'; // v37.36.0 — سربرگ «سوابق و گزارشات» هم مجاز است


/* v37.50.0 — «جزئیات سفارش» کارتابل انبار: پروندهٔ کامل سفارش به‌جای فهرست دوستونی اقلام.
   نوع سفارش، اطلاعات کامل مشتری، ثبت سفارش و کاربر ثبت‌کننده، سند و وزن‌کشی هر قلم
   با نام کاربر، مراحل و همهٔ رویدادهای مرتبط نمایش داده می‌شود.
   ردیف‌های اقلام ورودی (records) پشتیبانِ پاسخ‌های قدیمی/نگهبانی است. */
const WH_VISIT_EVENT_LABELS={CREATE_VISIT:'ثبت مراجعهٔ اولیه',CREATE_ORDER:'ثبت سفارش حضوری',CREATE_REMOTE_ORDER:'ثبت سفارش غیرحضوری',CREATE_STORE_ORDER:'ثبت سفارش فروشگاه',STORE_ORDER_RETURNED_TO_STORE:'ارجاع سفارش جزئی به فروشگاه',STORE_ORDER_RETURNED_TO_SALES:'ارسال اصلاحات فروشگاه به فروش',UPDATE_STORE_ORDER:'ویرایش سفارش فروشگاه',SALES_EDIT_BEFORE_WAREHOUSE:'ویرایش پیش از تأیید انبار',SALES_EDIT_STORE_ORDER:'اصلاح سفارش فروشگاه',APPROVE_STORE_ORDER:'تأیید سفارش توسط فروش',QUICK_SEND_STORE_ORDER:'ارسال سریع به انبار',ACTIVATE_REMOTE_ORDER:'فعال‌سازی سفارش زمان‌بندی‌شده',WAREHOUSE_ACCEPT_ORDER:'دریافت سفارش در انبار',WAREHOUSE_START_PREPARING:'شروع آماده‌سازی',ORDER_ITEM_CANCELLED_BEFORE_DOCUMENT:'لغو ردیف پیش از سند',WAREHOUSE_DRAFT_SAVED:'ذخیرهٔ پیش‌نویس وزن',WAREHOUSE_FINALIZE:'ثبت وزن نهایی انبار',WAREHOUSE_DOCUMENT_EDITED:'اصلاح سند انبار',WAREHOUSE_DOCUMENT_EDIT_REQUESTED:'درخواست اصلاح سند',REOPEN_WAREHOUSE_PREPARING:'بازگشایی آماده‌سازی',RETURN_TO_SALES:'ارجاع به فروش',RESUBMIT_TO_WAREHOUSE:'ارسال مجدد به انبار',WAREHOUSE_PHYSICAL_HANDOVER:'تحویل فیزیکی از انبار',TRANSPORT_WAREHOUSE_HANDOVER:'تحویل کالا به راننده',TRANSPORT_PLAN_ASSIGNED:'تخصیص راننده و خودرو',PICKUP_ENTRY:'ثبت ورود تحویل‌گیرنده',PICKUP_PHYSICAL_HANDOVER:'تحویل فیزیکی سفارش',PICKUP_GOODS_EXIT:'ثبت خروج کالا',STORE_ORDER_OUT_OF_STOCK:'ثبت ناموجودی',STORE_PARTIAL_OUT_OF_STOCK:'ثبت ناموجودی سفارش جزئی'};
function whVisitActor(user){return esc(user?.name||user?.username||'ثبت‌کنندهٔ نامشخص')}
function whVisitTypeLabel(order){return ({ONSITE:'حضوری',REMOTE:'غیرحضوری',STORE:'فروشگاهی'})[order?.orderType]||order?.orderType||'—'}
function openVisitOrderDetailsModal(order,records){
 const o=order||{},customer=o.customer||{},visit=o.visit||{},items=o.items||[],stages=o.stages||[],events=o.events||[];
 const cell=(label,value)=>`<div class="whh-detail-cell"><small>${esc(label)}</small><b>${value==null||value===''?'—':value}</b></div>`;
 const customerFields=[['کد مشتری',esc(fa(customer.code||''))],['نام و نام خانوادگی',esc(customer.name||'')],['شماره تماس',esc(fa(customer.phone||''))],['شماره تماس دوم',esc(fa(customer.phone2||''))],['کد ملی',esc(fa(customer.nationalId||''))],['شرکت / واحد',esc(customer.company||'')],['پلاک',esc(fa(customer.plate||''))],['نوع وسیله',esc(customer.vehicleType||'')],['نوع خودرو',esc(customer.carType||'')],['نشانی',esc(customer.address||'')],['یادداشت مشتری',esc(customer.notes||'')]];
 const orderFields=[['نوع سفارش',esc(whVisitTypeLabel(o))],['وضعیت فعلی',badge(o.status)],['شماره سفارش',esc(fa(o.orderNo||'—'))],['شماره سند انبار',esc(fa(o.warehouseDocumentNo||''))],['فروشگاه',esc(o.storeName||'')],['تاریخ و ساعت ثبت سفارش',esc(formatDateTime24(o.createdAt))],['ثبت‌کنندهٔ سفارش',whVisitActor(o.createdBy)],['آخرین تغییر',esc(formatDateTime24(o.updatedAt))],[o.warehouseEntryByDeliveryDay?'روز کاری ورود به انبار':'زمان برنامه‌ریزی‌شده',o.warehouseEntryByDeliveryDay?esc(dateLabel(o.deliveryDate)):esc(formatDateTime24(o.scheduledAt||o.scheduledDate))],...(showFutureDeliveryDate(o)?[['تاریخ تحویل',esc(dateLabel(o.deliveryDate))]]:[]),['محل ارسال',esc(o.dispatchPlace||'')],['یادداشت سفارش',esc(o.notes||'')],['دریافت در انبار',esc(formatDateTime24(o.warehouseAcceptedAt))],['ثبت‌کنندهٔ دریافت انبار',whVisitActor(o.warehouseAcceptedBy)],['شروع آماده‌سازی',esc(formatDateTime24(o.warehousePreparationStartedAt))],['شروع‌کنندهٔ آماده‌سازی',whVisitActor(o.warehousePreparationStartedBy)],['ثبت وزن نهایی',esc(formatDateTime24(o.warehouseCompletedAt))],['ثبت‌کنندهٔ وزن نهایی',whVisitActor(o.warehouseCompletedBy)]];
 const profileCell=(label,value)=>`<div class="whh-detail-cell"><small>${esc(label)}</small><b>${value||'—'}</b></div>`;
 const customerHtml=customerFields.some(([,value])=>value&&value!=='—')?`<section><h3>اطلاعات کامل مشتری</h3><div class="whh-detail-grid">${customerFields.map(([label,value])=>profileCell(label,value)).join('')}</div></section>`:'';
 const visitHtml=visit.id?`<section><h3>مراجعهٔ مرتبط</h3><div class="whh-detail-grid">${cell('هدف مراجعه',esc(visit.purpose||''))}${cell('زمان مراجعه',esc(formatDateTime24(visit.createdAt)))}${cell('ثبت‌کنندهٔ مراجعه',whVisitActor(visit.createdBy))}${cell('پلاک ثبت‌شده',esc(fa(visit.plate||'')))}${cell('نوع وسیله',esc(visit.vehicleType||''))}${cell('نوع خودرو',esc(visit.carType||''))}</div></section>`:'';
 const weighLog=(rows,label)=>(rows||[]).map(row=>`<div class="whh-weight-log"><b>${label}${row.note?` — ${esc(row.note)}`:''}</b><span>${qty(row.kg)} کیلوگرم${row.tareCount?` · ${qty(row.tareCount)} توزین`:''}</span><small>${esc(formatDateTime24(row.at))} · ثبت‌کننده: ${esc(row.user?.name||row.user?.username||row.byName||'نامشخص')}</small></div>`).join('');
 const itemRows=items.length?items.map((item,index)=>{
  const weights=[weighLog(item.runR1,'وزن سرویس اول'),weighLog(item.runR2,'وزن سرویس دوم')].join('');
  return `<tr><td data-label="ردیف">${fa(String(index+1))}</td><td data-label="کالا"><b>${esc(item.productName||item.product?.name||'—')}</b>${item.description?`<small class="whh-item-description">${esc(item.description)}</small>`:''}</td><td data-label="مقدار درخواستی">${qty(item.requestedQty)} ${esc(item.requestedUnit||'')}</td><td data-label="وزن نهایی">${item.outOfStock?'ناموجود':item.deliveredKg==null?'ثبت نشده':`${qty(item.deliveredKg)} کیلوگرم`}</td><td data-label="وضعیت و ثبت‌کننده">${badge(item.status||item.itemStatus||'—')}${weights?`<details class="whh-event-details"><summary>سوابق وزن‌کشی و کاربر ثبت‌کننده</summary>${weights}</details>`:''}</td></tr>`;
 }).join(''):'';
 const legacyItems=(records||[]).flatMap(record=>(record.items||[]).filter(item=>item.itemStatus!=='CANCELLED').map(item=>({serviceRun:record.serviceRun||record.dispatch?.run||null,...item})));
 const legacyRows=!items.length&&legacyItems.length?legacyItems.map(item=>`<tr><td data-label="ردیف">${item.serviceRun?`سرویس ${fa(item.serviceRun)}`:'—'}</td><td data-label="کالا"><b>${esc(item.product?.name||'—')}</b></td><td data-label="مقدار درخواستی">—</td><td data-label="وزن نهایی">${qty(item.deliveredKg)} کیلوگرم</td><td data-label="وضعیت و ثبت‌کننده">${badge(item.itemStatus||'—')}</td></tr>`).join(''):'';
 const itemsHtml=`<section><h3>اقلام سفارش و وزن‌کشی</h3><div class="bt-table-wrap"><table class="bt-table whh-order-items"><caption class="bt-caption">اقلام سفارش و وزن‌کشی</caption><thead><tr><th>#</th><th>کالا</th><th>مقدار درخواستی</th><th>وزن نهایی</th><th>وضعیت و ثبت‌کننده</th></tr></thead><tbody>${items.length?itemRows:legacyRows||'<tr><td colspan="5">قلمی در سفارش ثبت نشده است.</td></tr>'}</tbody></table></div></section>`;
 const stagesHtml=stages.length?`<section><h3>مراحل سفارش</h3><ol class="whh-order-timeline">${stages.map(stage=>`<li><b>${esc(stage.label)}</b><small>${esc(formatDateTime24(stage.at))} · ثبت‌کننده: ${whVisitActor(stage.user)}</small></li>`).join('')}</ol></section>`:'';
 const actorNames=events.filter(event=>event.user).map(event=>`${event.user.name||event.user.username||''}`).filter(Boolean);
 const distinctActors=[...new Set(actorNames)];
 const eventsHtml=`<section><h3>همهٔ رویدادهای ثبت‌شده</h3>${distinctActors.length?`<p class="whh-detail-actor"><b>کاربران دخیل در این سفارش:</b> ${esc(distinctActors.join('، '))}</p>`:''}<ol class="whh-order-events">${events.map(event=>`<li><div class="whh-event-head"><b>${esc(event.action?BTAuditFa.label(event.action):(event.label||'اقدام ثبت‌شده'))}</b><small>${esc(formatDateTime24(event.createdAt))} · ثبت‌کننده: ${whVisitActor(event.user)}</small></div></li>`).join('')||'<li>رویداد ثبت‌شده‌ای برای این سفارش موجود نیست.</li>'}</ol></section>`;
 openModal(`جزئیات سفارش ${fa(o.orderNo||'—')}`,`<div class="whh-order-detail">
   <section><h3>مشخصات سفارش</h3><div class="whh-detail-grid">${orderFields.map(([label,value])=>cell(label,value)).join('')}</div>${o.warehouseReturn?.reason?`<p class="whh-detail-actor"><b>ارجاع به فروش:</b> ${esc(o.warehouseReturn.reason)}</p>`:''}</section>
   ${customerHtml}${visitHtml}${itemsHtml}${stagesHtml}${eventsHtml}
   <div class="modal-actions"><button type="button" class="btn btn-secondary" data-action="close-modal">بستن</button></div>
 </div>`);
}
async function gateOrderHistory(id){
 try{
  const exitRows=(await api('/api/gate/exit-history?id='+encodeURIComponent(id))).orders||[];
  const exited=exitRows.filter(row=>row.id===id||String(row.id||'').startsWith(id+':'));
  let order=exited[0]||null;
  if(!order)order=(await api('/api/orders/'+encodeURIComponent(id))).order;
  if(!order)throw Error('جزئیات سفارش در دسترس نیست.');
  openVisitOrderDetailsModal(order,exited.length?exited:[order]);
 }catch(e){toast(e.message);}
}
async function warehouseVisitOrderHistory(id){
 try{
  const result=await api('/api/warehouse/visit-order-details/'+encodeURIComponent(id));
  if(!result.order)throw Error('جزئیات سفارش در دسترس نیست.');
  openVisitOrderDetailsModal({...result.order,customer:result.customer||result.order.customer,visit:result.visit,items:result.items,stages:result.stages,events:result.events},result.records||[]);
 }catch(e){toast(e.message);}
}

async function confirmCancelledOnsiteExit(button){
 if(!confirm('آیا مشتری و وسیله را کنترل کرده‌اید و خروج بدون کالا را تأیید می‌کنید؟'))return;
 if(button.disabled)return;button.disabled=true;
 try{await api('/api/visits/'+encodeURIComponent(button.dataset.id)+'/cancelled-exit',{method:'POST',body:JSON.stringify({confirmedNoGoods:true})});toast('خروج بدون کالا ثبت شد.');await renderGate('exit');}
 catch(e){toast(e.message);}finally{button.disabled=false;}
}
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
function sr38Chips(o){ const sr=o&&o.storeRun; if(!sr||!sr.enabled)return ''; if(o.storeOrderKind==='PARTIAL')return `<div class="st-run-chips"><span class="st-run-chip">سفارش جزئی</span><span class="st-run-chip">${esc(sr.r1StageLabel||'در حال پیگیری')}</span></div>`; const c=sr.counts||{total:0,completed:0,remaining:0,short:0};
  return `<div class="st-run-chips"><span class="st-run-chip st-run-overall">${esc(sr.overallLabel||'')}</span><span class="st-run-chip st-run-r1 st-run-${esc(sr.r1Status||'PENDING')}">سرویس اول: ${esc(sr.r1StatusLabel||'')}</span><span class="st-run-chip st-run-r2 st-run-${esc(sr.r2Status||'NOT_NEEDED')}">سرویس دوم: ${esc(sr.r2StatusLabel||'')}</span><span class="st-run-chip">اقلام ${qty(c.completed)}/${qty(c.total)} تکمیل${c.short?` · ${qty(c.short)} بسته با کسری`:''}</span>${sr.r1StageLabel?`<span class="st-run-chip st-run-stage">سرویس اول ← فروش: ${esc(sr.r1StageLabel)}</span>`:''}${sr.r2StageLabel?`<span class="st-run-chip st-run-stage">سرویس دوم ← فروش: ${esc(sr.r2StageLabel)}</span>`:''}</div>`; }

/* ---------- v37.5.0 — ارسال هر سرویس وزن‌شده به فروش (تعیین راننده و تحویل فیزیکی) ---------- */
function sr38SendBtn(o,run,view){ const ops=o.storeRunOps||{}; const sh=run===2?ops.r2Shipment:ops.r1Shipment;
  const items=view||[]; const label=run===2?'دوم':'اول';
  const missingDriver=o.transportWorkflow===1&&!o.transportAssignments?.[String(run)]?.driverId;
  if(missingDriver&&(!sh||sh.status==='PENDING_SALES'))return `<button type="button" class="btn btn-secondary btn-lg" disabled title="ابتدا رانندهٔ همین سرویس را در ترابری تعیین کنید">ارسال سرویس ${label} — منتظر تعیین راننده</button>`;
  if(sh){ // v37.33.0 — اگر پس از ارسال، قلم تازه‌ای برای همین سرویس وزن شده باشد، «ارسال قلم‌های جدید» به همان محموله فعال می‌شود
    const fresh=items.filter(v=>Number(run===2?v.r2Kg||0:v.r1Kg||0)>0&&!(run===2?v.sentInR2:v.sentInR1));
    if(sh.status==='PENDING_SALES'&&fresh.length){ return `<span class="st-run-chip st-run-stage" title="اقلام این سرویس به فروش ارسال شده‌اند">${icon('check',13)} سرویس ${label} به فروش ارسال شد</span><button type="button" class="btn btn-primary btn-lg" data-action="sr38-send-run" data-id="${o.id}" data-run="${run}" title="این قلم‌های تازه به همان محمولهٔ نزد فروش افزوده می‌شوند">${icon('send',16)} ارسال ${qty(fresh.length)} قلم جدید سرویس ${label} به فروش</button>`; }
    return `<span class="st-run-chip st-run-stage" title="اقلام این سرویس به فروش ارسال شده‌اند">${icon('check',13)} سرویس ${label} به فروش ارسال شد</span>`; }
  const ready=run===1?items.some(v=>Number(v.r1Kg||0)>0&&!v.sentInR1):items.some(v=>Number(v.r2Kg||0)>0&&!v.sentInR2);
  // v37.33.0 — سرویس دوم پیش از ارسال سرویس اول واقعاً غیرفعال است (قبلاً کلیک فقط خطای سرور می‌داد)
  // و عنوان راهنما همیشه با وضعیت واقعی دکمه یکی است.
  const blocked=run===2&&!ops.r1Shipment;
  const off=blocked||!ready;
  const why=blocked?'نخست اقلام سرویس اول را به فروش ارسال کنید':(!ready?'پس از ثبت وزن این سرویس فعال می‌شود':'');
  return `<button type="button" class="btn btn-secondary btn-lg" data-action="sr38-send-run" data-id="${o.id}" data-run="${run}" ${off?'disabled':''} ${why?`title="${esc(why)}"`:''}>${icon('send',16)} ارسال سرویس ${label} به فروش</button>`; }
function sr38Hist(it){ const rows=[...((it.runR1)||[]).map(e=>({run:1,e})),...((it.runR2)||[]).map(e=>({run:2,e})),...(it.voidedRunWeighings||[]).flatMap(v=>[...(v.runR1||[]).map(e=>({run:1,e,voided:true})),...(v.runR2||[]).map(e=>({run:2,e,voided:true}))])].sort((a,b)=>String(a.e.at).localeCompare(String(b.e.at)));
  if(!rows.length)return '<div class="st-run-hist-empty">هنوز وزنی ثبت نشده است.</div>';
  return `<ul class="sr38-hist">${rows.map(({run,e,voided})=>`<li><b>${voided?'ابطال‌شده:': '+'} ${qty(e.kg)} کیلوگرم</b><span>سرویس ${fa(String(run))}${e.returnedFromRun===2?' (بازگشت از سرویس دوم)':''}</span><span>${esc((e.at||'').slice(11,16)||'')}</span><span>${esc(e.byName||'')}</span>${e.note?`<small>${esc(e.note)}</small>`:''}</li>`).join('')}</ul>`; }
function sr38NoteInput(o,it,run){
 const draft=o.storeNoteDrafts?.[String(run)]||{},locked=(run===1?o.storeRunOps?.r1Shipment:o.storeRunOps?.r2Shipment)?.itemIds?.includes(it.id);
 const note=String(draft.items?.[it.id]||'');
 return `<textarea data-sr-note-item="${esc(it.id)}" data-run="${run}" data-saved="${esc(note)}" maxlength="300" rows="2" dir="auto" placeholder="توضیح انبار" aria-label="توضیح انبار برای ${esc(it.product?.name||'محصول')}" ${locked?'disabled title="قلم ارسال شده است"':''}>${esc(note)}</textarea>`;
}
function sr38NoteControl(o,run){
 const draft=o.storeNoteDrafts?.[String(run)]||{},locked=!!(run===1?o.storeRunOps?.r1Shipment:o.storeRunOps?.r2Shipment);
 return `<section class="wh-document-note-control" data-sr-notes="${run}"><label><input type="checkbox" data-sr-note-enabled data-saved="${draft.enabled?'1':'0'}" ${draft.enabled?'checked':''} ${locked?'disabled':''}> افزودن توضیح کلی انبار به سند سرویس ${run===1?'اول':'دوم'}</label><div data-sr-note-body ${draft.enabled?'':'hidden'}><textarea data-sr-note-general data-saved="${esc(draft.note||'')}" rows="2" maxlength="1000" dir="auto" placeholder="توضیح کلی" ${locked?'disabled':''}>${esc(draft.note||'')}</textarea></div><button type="button" class="btn btn-secondary btn-sm" data-action="sr38-notes-save" data-run="${run}" data-id="${esc(o.id)}">ذخیره توضیحات سرویس ${run===1?'اول':'دوم'}</button><small>توضیحات ذخیره‌شده هنگام ارسال در سند ثبت می‌شوند.</small></section>`;
}
function sr38NotesDirty(){return $$('#wh38Body [data-sr-note-item],#wh38Body [data-sr-note-general],#wh38Body [data-sr-note-enabled]').some(el=>el.type==='checkbox'?(el.checked?'1':'0')!==el.dataset.saved:el.value!==el.dataset.saved);}
function sr38BindNotes(){const body=$('#wh38Body');body.querySelectorAll('[data-sr-note-item],[data-sr-note-general],[data-sr-note-enabled]').forEach(el=>{el.dataset.saved=el.type==='checkbox'?(el.checked?'1':'0'):el.value;const event=el.type==='checkbox'?'change':'input';el.addEventListener(event,()=>{if(el.type==='checkbox')el.closest('[data-sr-notes]').querySelector('[data-sr-note-body]').hidden=!el.checked;body.dataset.dirty='1';});});}
async function sr38SaveNotes(id,run){
 const body=$('#wh38Body'),section=body.querySelector(`[data-sr-notes="${run}"]`),draft=app.wh38.sheetOrder?.storeNoteDrafts?.[String(run)]||{revision:0},enabled=section.querySelector('[data-sr-note-enabled]'),note=section.querySelector('[data-sr-note-general]');
 const inputs=[...body.querySelectorAll(`[data-sr-note-item][data-run="${run}"]`)],payload={run,revision:draft.revision||0,enabled:enabled.checked,note:note.value,items:inputs.map(el=>({itemId:el.dataset.srNoteItem,note:el.value}))};
 try{const result=await api('/api/orders/'+encodeURIComponent(id)+'/store-run/notes',{method:'POST',body:JSON.stringify(payload)});app.wh38.sheetOrder.storeNoteDrafts=result.order.storeNoteDrafts;
  enabled.dataset.saved=payload.enabled?'1':'0';note.dataset.saved=payload.note;inputs.forEach((el,i)=>el.dataset.saved=payload.items[i].note);body.dataset.dirty=sr38NotesDirty()||whSealIsDirty(app.wh38.sheetOrder)?'1':'0';toast(sr38NotesDirty()?'توضیحات ذخیره شد؛ تغییرات جدید هنوز ذخیره نشده است.':'توضیحات ذخیره شد.');
 }catch(e){toast(e.message);}
}
// Shared table for active and completed store preparation lines.
function sr318Table(rows,empty='قلمی در این بخش نیست.'){
 return `<div class="bt-table-wrap sr318-table-wrap"><table class="bt-table sr318-table"><caption class="bt-caption">اقلام آماده‌سازی فروشگاه</caption><thead><tr><th scope="col">ردیف</th><th scope="col">محصول</th><th scope="col">توضیحات سفارش</th><th scope="col">وضعیت</th><th scope="col">درخواست</th><th scope="col">وزن و سوابق</th><th scope="col">توضیحات انبار</th><th scope="col">عملیات</th></tr></thead><tbody>${rows||`<tr><td colspan="8">${empty}</td></tr>`}</tbody></table></div>`;
}
// A display/print preference only: it is never sent to or saved with weights.
// Keep it through row refreshes for the same order, but not across orders.
function sr38PrintMergeControl(o){
 const state=app.wh38.storePrintMerge;
 if(!state||state.orderId!==o.id)app.wh38.storePrintMerge={orderId:o.id,checked:false};
 return whGeneralPrintControls(app.wh38.storePrintMerge.printOptions)+`<label class="sr38-print-merge"><input type="checkbox" data-sr38-merge ${app.wh38.storePrintMerge.checked?'checked':''}> ادغام محصولات هم‌نام در سند چاپی (وزن هر ردیف جدا ثبت می‌شود)</label>`;
}
function sr38BindPrintMerge(){
 const input=$('#wh38Body [data-sr38-merge]');
 if(input)input.addEventListener('change',()=>{if(app.wh38.storePrintMerge)app.wh38.storePrintMerge.checked=input.checked;});
 document.querySelectorAll('#wh38Body [data-wh-print-order],#wh38Body [data-wh-print-warehouse],#wh38Body [data-wh-print-row-order],#wh38Body [data-wh-print-row-warehouse]').forEach(el=>el.addEventListener('change',()=>{if(app.wh38.storePrintMerge)app.wh38.storePrintMerge.printOptions=whGeneralPrintRead($('#wh38Body'));}));
}
function sr38ProductCorrectionLabels(o,it){
 return [1,2].map(run=>{const line=(o.storeDocumentCorrections?.[String(run)]||[]).find(x=>x.itemId===it.id);return line&&line.productId!==it.productId?`<small class="notice">محصول اصلاح‌شده سرویس ${run===1?'اول':'دوم'}: ${esc(line.productName||'—')}</small>`:'';}).join('');
}
// Partial store orders are a single independent shipment, not the two daily services.
function srPartialSheet(o){
 const body=$('#wh38Body');if(!body)return;body.dataset.sheet='1';body.dataset.dirty='0';app.wh38.sheetOrder=o;
 const items=activeItemsOf(o),view=new Map((o.storeRun?.items||[]).map(v=>[v.itemId,v]));
 const pendingAddition=(o.storeAdditionRequests||[]).some(r=>['PENDING_SALES','PENDING_WAREHOUSE'].includes(r.status));
 const ready=items.every(i=>i.runCompleted||i.shortageClosed),hasWeight=items.some(i=>Number(view.get(i.id)?.totalKg)>0);
 const rows=items.map((it,k)=>{const v=view.get(it.id)||{},closed=!!(it.runCompleted||it.shortageClosed),weight=Number(v.totalKg||0);
  const history=(it.voidedRunWeighings||[]).length?`<button type="button" class="btn btn-secondary btn-sm" data-action="sr38-history" data-item="${esc(it.id)}">سوابق وزن</button>`:'';
  const operations=closed?`${it.runCompleted&&!v.reopenRun?'<span>بازگشت از صفر ممکن نیست؛ وزن ارسال شده یا سرویس بسته است.</span>':''}${it.runCompleted&&v.reopenRun?`<button type="button" class="btn btn-secondary btn-sm" data-action="sr38-reopen" data-id="${esc(o.id)}" data-item="${esc(it.id)}">بازگشت به وزن‌کشی</button>`:''}${it.shortageClosed&&v.canRestoreShortage?`<button type="button" class="btn btn-secondary btn-sm" data-action="sr38-restore-shortage" data-id="${esc(o.id)}" data-item="${esc(it.id)}" data-expected-at="${esc(it.shortageClosed.at||'legacy')}">بازگشت ناموجودی به وزن‌کشی</button>`:''}`:`<div class="sr-table-ops"><div class="sr-table-weight"><input type="text" inputmode="decimal" autocomplete="off" placeholder="۰٫۰۰۰" aria-label="وزن خالص ${esc(it.product?.name||'محصول')}" data-sr38-weight="${esc(it.id)}"><b>کیلوگرم</b></div><button type="button" class="btn btn-secondary btn-sm" data-action="wh-weight-details">ناخالصی</button><button type="button" class="btn btn-primary btn-sm" data-action="sr38-weight" data-id="${esc(o.id)}" data-item="${esc(it.id)}" data-run="1">ذخیره وزن</button><button type="button" class="btn btn-secondary btn-sm" data-action="sr38-oos" data-id="${esc(o.id)}" data-item="${esc(it.id)}">عدم موجودی / کسری</button></div>`;
  return `<tr class="sr318-table-row" ${closed?'':'data-sr318-row="1"'}><td data-label="ردیف">${fa(k+1)}</td><td data-label="محصول"><strong class="sr318-product">${esc(it.product?.name||'—')}</strong>${sr38ProductCorrectionLabels(o,it)}</td><td data-label="توضیحات سفارش"><span class="sr318-order-description${String(it.description||'').trim()?' has-order-description':''}" dir="auto">${it.description?esc(it.description):'—'}</span></td><td data-label="وضعیت">${closed?(it.runCompleted?'تکمیل‌شده':'عدم موجودی / کسری'):'در حال آماده‌سازی'}</td><td data-label="درخواست">${qty(it.requestedQty)} ${esc(it.requestedUnit||'')}</td><td data-label="وزن و سوابق">وزن ثبت‌شده: ${qty(weight)} کیلوگرم ${history}</td><td data-label="توضیحات انبار">${sr38NoteInput(o,it,1)}</td><td data-label="عملیات" class="bt-col-actions">${operations}</td></tr>`;
 }).join('');
 body.innerHTML=`<section class="wh38-sheet st-run-sheet"><div class="wh38-sheet-head wh38-sheet-head-compact wh38-store-sheet-head">${wh38StoreHeader(o,true)}</div>${whOrderNotes(o.notes)}<h3>آماده‌سازی سفارش جزئی</h3>${pendingAddition?'<p class="notice">درخواست افزودن کالا در انتظار تأیید است؛ صدور سند تا تعیین تکلیف متوقف است. برای بررسی به فهرست سفارش‌ها بازگردید.</p>':''}<p>هر محصول پس از ثبت وزن تعیین تکلیف می‌شود؛ ثبت وزن یا عدم موجودی، کار همان ردیف را تمام می‌کند. ذخیره وزن به معنی تحویل به راننده نیست.</p>${sr318Table(rows)}${sr38NoteControl(o,1)}${sr38PrintMergeControl(o)}${whSealControl(1,o.storeRunOps?.r1Shipment?.sealNumbers||o.storeSealDrafts?.['1']?.sealNumbers||[],!!o.storeRunOps?.r1Shipment,true)}<div class="wh38-sheet-foot"><div>پس از تعیین تکلیف همه اقلام، محموله را آماده ارسال کنید.</div><div class="toolbar"><button type="button" class="btn btn-secondary" data-action="sr38-refresh" data-id="${esc(o.id)}">به‌روزرسانی اقلام</button><button type="button" class="btn btn-secondary" data-action="sr38-back" data-id="${esc(o.id)}">بازگشت</button><button type="button" class="btn btn-secondary" data-action="wh38-return" data-id="${esc(o.id)}">ارجاع به فروش</button><button type="button" class="btn btn-primary" data-action="sr38-send-run" data-id="${esc(o.id)}" data-run="1" ${!pendingAddition&&ready&&hasWeight&&(o.transportWorkflow!==1||o.transportAssignments?.['1']?.driverId)?'':'disabled'}>آماده ارسال محموله</button>${sr38WarehouseDocuments(o)}</div></div></section>`;
 sr38BindPrintMerge();sr38BindNotes();
}
// Expose the actual per-service handover document from the preparation sheet.
function sr38WarehouseDocuments(o){
 if(o.transportWorkflow!==1)return storeServicePrintButtons(o.id,storeAvailableRuns(o),o.storeOrderKind);
 return `<div class="store-service-print">${(o.storeOrderKind==='PARTIAL'?[1]:[1,2]).map(run=>{
  const sh=run===1?o.storeRunOps?.r1Shipment:o.storeRunOps?.r2Shipment,assigned=o.transportAssignments?.[String(run)]?.driverId,hand=o.transportHandovers?.[String(run)];
  const label=o.storeOrderKind==='PARTIAL'?'محموله':`سرویس ${run===1?'اول':'دوم'}`;
  return `<button type="button" class="btn btn-secondary btn-sm" data-action="sr38-handover-document" data-id="${esc(o.id)}" data-run="${run}" ${!sh?'disabled title="ابتدا سرویس را ارسال کنید"':(!assigned?'title="پس از تعیین راننده می‌توانید سند را باز کنید"':'')}>${hand?'مشاهده و چاپ سند':'تحویل به راننده و چاپ سند'} ${label}</button>`;
 }).join('')}</div>`;
}
function sr38Operations(o,it,run,draft=false){
 const v=(o.storeRun?.items||[]).find(x=>x.itemId===it.id)||{};
 if(draft)it={...it,movedToR2:null};
 const ops=`<div class="sr-table-ops"><div class="sr-table-weight"><input type="text" inputmode="decimal" autocomplete="off" placeholder="۰٫۰۰۰" aria-label="وزن خالص ${esc(it.product?.name||'محصول')} به کیلوگرم" data-sr38-weight="${esc(it.id)}"><b>کیلوگرم</b></div><button type="button" class="btn btn-secondary btn-sm wh-weight-open" data-action="wh-weight-details">ناخالصی</button><button type="button" class="btn btn-primary btn-sm" data-action="sr38-weight" data-id="${esc(o.id)}" data-item="${esc(it.id)}" data-run="${run}">${icon('scale',13)} ذخیره وزن</button>${!it.movedToR2?`<button type="button" class="btn btn-secondary btn-sm" data-action="sr38-move" data-id="${esc(o.id)}" data-item="${esc(it.id)}">${icon('arrow',13)} سرویس دوم</button>`:v.canReturnToFirst?`<button type="button" class="btn btn-secondary btn-sm" data-action="sr38-return-first" data-id="${esc(o.id)}" data-item="${esc(it.id)}" data-expected-at="${esc(it.movedToR2.at||'legacy')}" data-expected-weight-count="${Array.isArray(it.runR2)?it.runR2.length:0}">بازگشت به سرویس اول</button>`:''}<button type="button" class="btn btn-secondary btn-sm" data-action="sr38-complete" data-id="${esc(o.id)}" data-item="${esc(it.id)}">${icon('check',13)} تکمیل محصول</button><button type="button" class="btn btn-ghost btn-sm danger-text" data-action="sr38-oos" data-id="${esc(o.id)}" data-item="${esc(it.id)}">${icon('trash',13)} عدم موجودی</button></div>`;
 if(!draft)return ops;
 return ops.replaceAll('data-action="wh-weight-details"','data-draft-action="details"')
  .replaceAll('data-action="sr38-weight"','data-draft-action="weight"')
  .replaceAll('data-action="sr38-move"','data-draft-action="move"')
  .replaceAll('data-action="sr38-complete"','data-draft-action="complete"')
  .replaceAll('data-action="sr38-oos"','data-draft-action="oos"')
  .replace(/<button[^>]*data-action="sr38-return-first"[^>]*>[\s\S]*?<\/button>/g,'');
}
function sr38Sheet(o,draft=null){
  if(!draft&&o.storeOrderKind==='PARTIAL')return srPartialSheet(o);
  const body=draft?.body||$('#wh38Body'); if(!body)return;
  if(!draft){body.dataset.sheet='1';body.dataset.dirty='0';app.wh38.sheetOrder=o;}
  const sr=o.storeRun||{};
  const items=activeItemsOf(o);
  const viewById={};(sr.items||[]).forEach(v=>{viewById[v.itemId]=v});
  const unresolved=(sr.items||[]).filter(v=>v.runStatus!=='COMPLETED'&&v.runStatus!=='CLOSED_SHORT');
  const totalSent=items.reduce((sum,it)=>{const v=viewById[it.id]||{};return sum+Number(v.totalKg||0)},0);
  const closedRows=[],groups={1:[],2:[]};
  items.forEach((it,k)=>{
    const v=viewById[it.id]||{}; const closed=!!(it.runCompleted||it.shortageClosed); const run=it.movedToR2?2:1;
    const hist=(it.runR1||[]).length+(it.runR2||[]).length+(it.voidedRunWeighings||[]).reduce((n,v)=>n+(v.runR1||[]).length+(v.runR2||[]).length,0);
    const wts=`<span class="sr318-weights" aria-label="وزن و سوابق"><span class="sr318-wts">س۱ <b>${qty(v.r1Kg||0)}</b> • س۲ <b>${qty(v.r2Kg||0)}</b> • جمع <b>${qty(v.totalKg||0)} کیلوگرم</b></span>${Number(v.fulfilledKg??v.totalKg??0)!==Number(v.totalKg||0)?`<span class="notice">وزن منظورشده برای سفارش: ${qty(v.fulfilledKg)} کیلوگرم</span>`:''}${hist?`<button type="button" class="btn btn-secondary btn-sm sr318-history-button" data-action="sr38-history" data-item="${esc(it.id)}">سوابق (${qty(hist)})</button>`:''}</span>`;
    const head=`<td data-label="ردیف">${fa(String(k+1))}</td><td data-label="محصول"><strong class="sr318-product" title="${esc(it.product?.name||'—')}">${esc(it.product?.name||'—')}</strong>${sr38ProductCorrectionLabels(o,it)}</td><td data-label="توضیحات سفارش"><span class="sr318-order-description${String(it.description||'').trim()?' has-order-description':''}" dir="auto">${it.description?esc(it.description):'—'}</span></td><td data-label="وضعیت"><span class="st-run-chip st-run-${esc(v.runStatus||'AWAITING_R1')}">${esc(SR38_STATUS_LABEL[v.runStatus]||'')}</span></td><td data-label="درخواست">${qty(it.requestedQty)} ${esc(it.requestedUnit||'')}</td><td data-label="وزن و سوابق">${wts}</td><td data-label="توضیحات انبار">${sr38NoteInput(o,it,run)}</td>`;
    if(closed&&!draft){ closedRows.push(`<tr class="sr318-table-row sr318-closed ${v.runStatus==='COMPLETED'?'sr38-done':''}${v.runStatus==='CLOSED_SHORT'?'sr38-short':''}">${head}<td data-label="عملیات" class="bt-col-actions"><span class="sr318-final">${it.runCompleted?`تکمیل‌شده — وزن ذخیره‌شده ${qty(v.totalKg||0)} کیلوگرم`:`بسته با کسری — وزن ذخیره‌شده ${qty(v.totalKg||0)} کیلوگرم${it.shortageClosed.note?` · ${esc(it.shortageClosed.note)}`:''}`}</span>${it.runCompleted&&!v.reopenRun?'<span>بازگشت از صفر ممکن نیست؛ وزن ارسال شده یا سرویس بسته است.</span>':''}${it.runCompleted&&v.reopenRun?`<button type="button" class="btn btn-secondary btn-sm" data-action="sr38-reopen" data-id="${esc(o.id)}" data-item="${esc(it.id)}">بازگشت به وزن‌کشی${v.reopenRun===2?' سرویس دوم':''}</button>`:''}${it.shortageClosed&&v.canRestoreShortage?`<button type="button" class="btn btn-secondary btn-sm" data-action="sr38-restore-shortage" data-id="${esc(o.id)}" data-item="${esc(it.id)}" data-expected-at="${esc(it.shortageClosed.at||'legacy')}">بازگشت ناموجودی به وزن‌کشی</button>`:''}</td></tr>`); return; }
    groups[run].push(`<tr class="sr318-table-row" data-sr318-row="${run}">${head}<td data-label="عملیات" class="bt-col-actions">${sr38Operations(o,it,run,!!draft)}</td></tr>`);
  });
  const groupHtml=(run,title,sub)=>`<section class="sr318-group" data-sr318-group="${run}"><header class="sr318-group-head"><b>سرویس ${title}</b><small>${sub}</small><span class="sr318-gcount">${qty(groups[run].length)} قلم فعال</span></header>${sr318Table(groups[run].join(''),'قلم فعالی در این سرویس نیست.')}</section>`;
  const summary=`<div class="sr318-summary"><span>وضعیت کلی: <b>${esc(sr.overallLabel||'—')}</b></span><span>سرویس اول: <b>${esc(sr.r1StatusLabel||'—')}</b></span><span>سرویس دوم: <b>${esc(sr.r2StatusLabel||'—')}</b></span><span>جمع وزن ذخیره‌شده: <b>${qty(totalSent)} کیلوگرم</b></span><span>حل‌نشده: <b>${qty(unresolved.length)} قلم</b></span></div>`;
  if(draft){
    body.innerHTML=`<section class="wh38-sheet st-run-sheet st-run-sheet-v318"><div class="wh38-sheet-head wh38-sheet-head-compact wh38-store-sheet-head">${wh38StoreHeader(o,true)}</div>${whOrderNotes(o.notes)}${summary}<p class="notice">این همان برگه وزن‌کشی در حالت پیش‌نویس اصلاح است. وزن ثبت‌شده جایگزین وزن سند اصلاحی می‌شود؛ عملیات فقط پس از تأیید نهایی فروش اجرا می‌شود. تحویل فیزیکی قبلی تغییر نمی‌کند.</p>${groupHtml(1,'اول','اصلاح سرویس اول')}${groupHtml(2,'دوم','وضعیت جاری سفارش')}</section>`;
    body.querySelectorAll('[data-sr-note-item]').forEach(x=>x.disabled=true);
    body.querySelectorAll('[data-action=sr38-history]').forEach(x=>{x.disabled=true;});
    body.querySelectorAll('[data-sr38-weight]').forEach(x=>{if(x.dataset.sr38Weight!==draft.editableItemId)x.disabled=true;});
    body.querySelectorAll('[data-draft-action=weight],[data-draft-action=details]').forEach(x=>{if(x.closest('tr')?.querySelector('[data-sr38-weight]')?.disabled)x.disabled=true;});
    return;
  }
  body.innerHTML=`<section class="wh38-sheet st-run-sheet st-run-sheet-v318">
    <div class="wh38-sheet-head wh38-sheet-head-compact wh38-store-sheet-head">${wh38StoreHeader(o,true)}</div>${whOrderNotes(o.notes)}
    ${summary}
    ${(o.storeAdditionRequests||[]).some(r=>['PENDING_SALES','PENDING_WAREHOUSE'].includes(r.status))?`<p class="notice">درخواست افزودن محصول در انتظار بررسی است؛ تا تعیین تکلیف، ${o.storeOrderKind==='PARTIAL'?'صدور سند و پایان سفارش':'عملیات آماده‌سازی و ارسال'} متوقف است.</p>`:''}
    ${sr38PrintMergeControl(o)}<div class="sr318-sendnote">وزن هر قلم با «ذخیره وزن» برای سرویس مربوط در سامانه می‌ماند؛ هر ثبت، یک نوبت تازه به جمع همان سرویس اضافه می‌کند و به‌تنهایی ثبت تحویل نیست.</div><div class="sr318-sendline">${sr38SendBtn(o,1,sr.items)}${sr38SendBtn(o,2,sr.items)}${sr38WarehouseDocuments(o)}<span class="sr318-sendnote">سند (فاکتور) هر سرویس جدا و فقط با اقلام همان سرویس صادر می‌شود. با ثبت وزن: قلم کامل یا ناقص، به مقدار ثبت‌شده وارد فاکتور همان سرویس می‌شود؛ وزن صفر، قلم را به سرویس دوم می‌برد و ماندهٔ قلم ناقص هم با دکمهٔ «سرویس دوم» منتقل می‌شود؛ اگر بعد از ارسال یک سرویس، قلم تازه‌ای برای همان سرویس وزن شود، دکمهٔ «ارسال قلم جدید» آن را به همان محمولهٔ نزد فروش می‌افزاید.</span></div>
    ${groupHtml(1,'اول','ثبت وزن و ارسال صبح')}${sr38NoteControl(o,1)}${whSealControl(1,o.storeRunOps?.r1Shipment?.sealNumbers||o.storeSealDrafts?.['1']?.sealNumbers||[],!!o.storeRunOps?.r1Shipment,true)}
    ${groupHtml(2,'دوم','ماندهٔ اقلام منتقل‌شده و ارسال ظهر')}${sr38NoteControl(o,2)}${whSealControl(2,o.storeRunOps?.r2Shipment?.sealNumbers||o.storeSealDrafts?.['2']?.sealNumbers||[],!!o.storeRunOps?.r2Shipment,true)}
    ${closedRows.length?`<details class="sr318-done-box"><summary>اقلام تعیین‌تکلیف‌شده (${qty(closedRows.length)})</summary>${sr318Table(closedRows.join(''))}</details>`:''}
    <div class="wh38-sheet-foot sr318-foot"><div><span>اقلام حل‌نشده</span><strong>${qty(unresolved.length)} قلم</strong></div>
      <div class="toolbar sr38-sendbar"><button type="button" class="btn btn-secondary" data-action="sr38-refresh" data-id="${esc(o.id)}">به‌روزرسانی اقلام</button><button type="button" class="btn btn-secondary" data-action="sr38-back" data-id="${o.id}">${icon('arrow',15)} بازگشت به فهرست</button><button type="button" class="btn btn-secondary" data-action="wh38-return" data-id="${o.id}">${icon('arrow',15)} ارجاع به فروش</button>${sr38SendBtn(o,1,sr.items)}${sr38SendBtn(o,2,sr.items)}</div></div>
  </section>`;
  sr38BindPrintMerge();sr38BindNotes();
}
async function sr38Post(id,ep,payload){
 if(sr38NotesDirty()){toast('ابتدا توضیحات تغییرکرده را ذخیره کنید.');return false;}
 const lockedNotes=$$('#wh38Body [data-sr-note-item],#wh38Body [data-sr-note-general],#wh38Body [data-sr-note-enabled],#wh38Body [data-action=sr38-notes-save]').map(el=>({el,disabled:el.disabled}));lockedNotes.forEach(x=>x.el.disabled=true);
 // Repainting a saved row must not discard other rows the operator is still editing.
 const seals=whSealSnapshot();
 const pending=$$('#wh38Body [data-sr38-weight]').filter(w=>w.value.trim()&&w.dataset.sr38Weight!==(payload.itemId||payload.items?.[0]?.itemId)).map(w=>({id:w.dataset.sr38Weight,value:w.value,rows:whWeighingDrafts.get(w)}));
 const restore=()=>pending.forEach(x=>{const w=$$('#wh38Body [data-sr38-weight]').find(el=>el.dataset.sr38Weight===x.id);if(w){w.value=x.value;if(x.rows){whWeighingDrafts.set(w,x.rows);w.readOnly=true;}}});
 try{ const result=await api('/api/orders/'+id+'/store-run/'+ep,{method:'POST',body:JSON.stringify(payload)}); const fresh=result.order?result:await api('/api/orders/'+id); if(fresh.order&&fresh.order.storeRun&&fresh.order.storeRun.finalizedAt){ toast(fresh.order.status==='OUT_OF_STOCK'?'همه اقلام ناموجود بود؛ نتیجه برای فروشگاه و فروش ثبت شد.':'کار انبار این سفارش پایان یافت و سفارش به سوابق انبار رفت.'); await refreshIndicators(); if(app.wh38.phase==='stores'){app.wh38.storeTab='preparing'; wh38Shell('stores');}else wh38Shell('preparing'); return fresh.order||true; } if(fresh.order&&fresh.order.storeRun&&$('#wh38Body[data-sheet="1"]')){sr38Sheet(fresh.order);restore();whSealRestore(seals,['send-run','seals'].includes(ep)?Number(payload.run):undefined);if(whSealIsDirty(fresh.order))$('#wh38Body').dataset.dirty='1';} await refreshIndicators(); return fresh.order||true; }catch(e){ toast(e.message); try{ const fresh=await api('/api/orders/'+id); if(fresh.order&&fresh.order.storeRun&&$('#wh38Body[data-sheet="1"]')){sr38Sheet(fresh.order);restore();whSealRestore(seals);if(whSealIsDirty(fresh.order))$('#wh38Body').dataset.dirty='1';} }catch(_){} return false; } finally{lockedNotes.forEach(x=>{if(x.el.isConnected)x.el.disabled=x.disabled;});} } // v37.33.0 — هنگام خطا هم برگه از سرور بازرندر می‌شود تا عدد ردشده روی صفحه نماند و «ثبت‌شده» به نظر نرسد
// v37.35.0 — همین‌که سرور کار انبار را پایان‌یافته اعلام کند (ثبت وزن سرویس دوم و ارسال آن، یا آخرین «تکمیل محصول»)، برگه بسته و فهرست آماده‌سازی نشان داده می‌شود؛ سفارش دیگر آنجا نمی‌ماند.
window.renderWarehouse=async function(){
  if(app.timer){clearInterval(app.timer);app.timer=null}
  app.page='warehouse';
  if(app.whV33&&app.whV33.timer){clearInterval(app.whV33.timer);app.whV33.timer=null}
  wh38Shell(app.wh38.phase||'incoming');
};

/* ---------------- فروشگاه ---------------- */
// v37.5.0 — نمای هر محموله (سرویس) از یک سفارش؛ فاکتور و تأیید دریافت به‌ازای هر محموله
function st38ViewsOf(o){
  const ds=o.transportWorkflow===1&&o.orderType==='STORE'?Object.values(o.transportStoreTrips||{}).map(t=>{
    const sh=Number(t.run)===1?o.storeRunOps?.r1Shipment:o.storeRunOps?.r2Shipment;
    return {...t,status:t.status==='RECEIPT_CONFIRMED'?'DELIVERED':t.status,deliveredAt:t.storeReceiptConfirmedAt||null,shipmentItemIds:sh?.itemIds||[],shipmentWeights:sh?.weights||{}};
  }):[...(Array.isArray(o.dispatchRuns)?o.dispatchRuns:[]),...(o.dispatch?[o.dispatch]:[])].filter(Boolean);
  if(!ds.length)return [o];
  return ds.map((d)=>{
    const pay=d.run?(o.payments||[]).find((p)=>(p.deliveryRun||null)===(d.run||null)):o.payment;
    const view=Object.assign({},o,{dispatch:d,payment:pay||o.payment});
    delete view.dispatchRuns;
    return view;
  });
}
function st38RunSummaryHtml(o){ // v37.5.0 — جمع‌بندی هر محمولهٔ سرویس در جزئیات سفارش
  const ds=(o.transportWorkflow===1?st38ViewsOf(o).map(v=>v.dispatch):[...(Array.isArray(o.dispatchRuns)?o.dispatchRuns:[]),...(o.dispatch?[o.dispatch]:[])]).filter((d)=>d&&d.status);
  if(!ds.length)return '';
  const labels={RECEIPT_CONFIRMED:'دریافت فروشگاه تأیید شد',ASSIGNED:'به راننده واگذار شد',DRIVER_EXIT_REPORTED:'منتظر تأیید خروج نگهبان',IN_TRANSIT:'در حال ارسال به فروشگاه',DELIVERED:'تحویل ثبت شد (منتظر نهایی فروش)',SALES_FINALIZED:'نهایی‌شده نزد فروش',CLOSED:'بسته‌شده'};
  const lines=ds.map((d,i)=>`<div class="st-run-run-line"><span class="st-run-chip st-run-r${d.run===2?2:1}">${o.storeOrderKind==='PARTIAL'?'محموله سفارش جزئی':d.run===2?'محمولهٔ سرویس دوم':d.run===1?'محمولهٔ سرویس اول':'محموله'}</span><span>${esc(labels[d.status]||d.status)}</span><span>راننده: <b>${esc(d.driverName||'—')}</b></span><span>تحویل: <b>${esc(formatDateTime24(d.deliveredAt||''))}</b></span><span>تأیید دریافت: <b>${d.storeReceiptConfirmedAt?`تأیید شد • ${esc(formatDateTime24(d.storeReceiptConfirmedAt))}`:'نیامده'}</b></span></div>`).join('');
  return `<div class="st-run-runs-summary">${lines}</div>`;
}
function st38WeighingDetailsHtml(item,run,correction){
 const key=Number(run)===2?'runR2':'runR1';
 if(correction?.missingWeighings)return '';
 const records=correction?Array.isArray(correction.weighings)?[{kg:correction.deliveredKg,weighings:correction.weighings}]:[]:(Array.isArray(item?.[key])?item[key]:[]);
 const types=[['basket18','سبد ۱٫۸ کیلوگرمی',true],['basket25','سبد ۲٫۵ کیلوگرمی',true],['box300','کارتن ۳۰۰ گرمی',true],['box400','کارتن ۴۰۰ گرمی',true],['box600','کارتن ۶۰۰ گرمی',true],['rackKg','راک',false],['cartKg','گاری',false]];
 const details=records.map((record,recordIndex)=>{
  const rounds=(Array.isArray(record.weighings)?record.weighings:[]).map((row,index)=>{
   const impurities=types.map(([field,label,isCount])=>{const value=Number(row[field]||0);return Number.isFinite(value)&&value>0?`${label}: ${qty(value)} ${isCount?'عدد':'کیلوگرم'}`:'';}).filter(Boolean).join('، ');
   if(!impurities&&!(Number(row.tareKg)>0))return '';
   return `<div class="st38-weighing-round"><b>نوبت ${fa(String(index+1))}</b>${impurities?`<span>جزئیات ناخالصی: ${esc(impurities)}</span>`:''}${Number(row.tareKg)>0?`<span>کسر کل ${qty(row.tareKg)} کیلوگرم</span>`:''}</div>`;
  }).join('');
  return rounds?`<section class="st38-weighing-record"><b>ثبت وزن ${fa(String(recordIndex+1))}${record.at?` · ${esc(formatDateTime24(record.at))}`:''}</b>${rounds}</section>`:'';
 }).join('');
 return details?`<div class="st38-weighing-details">${details}</div>`:'';
}

function st38DeliveredDetails(o){
 const d=o.dispatch||{},lines=Array.isArray(d.lines)?d.lines:[];
 const payable=Number(d.amountDue??o.payment?.totalAmount??d.approvedTotalAmount??0);
 const methods=d.settlementMethods||o.payment?.settlementMethods||[];
 const labels={CASH:'نقدی',POS:'پوز',CARD_TRANSFER:'کارت‌به‌کارت',CHECK:'چک',CREDIT:'معوق'};
 const run=Number(d.run),isRun = run === 1 || run === 2;
 const runChip = o.storeOrderKind==='PARTIAL'?'<span class="st-run-chip">سفارش جزئی</span>':isRun ? `<span class="st-run-chip st-run-r${run === 2 ? 2 : 1}">محمولهٔ سرویس ${run === 2 ? 'دوم' : 'اول'}</span>` : '';
 const confirmed = !!d.storeReceiptConfirmedAt;
 const confirmedAt = d.storeReceiptConfirmedAt || '';
 const freeFlow=o.orderType==='STORE'; // v37.6.0 — فلوی فروشگاه بدون هیچ مبالغی؛ سند این عرضه وزنی است
 const rows=freeFlow?lines.map((line,i)=>{
  const item=(o.items||[]).find(row=>row.id===line.itemId),correction=(o.storeDocumentCorrections?.[String(d.run)]||[]).find(row=>row.itemId===line.itemId);
  const snapshot=(correction&&!correction.productOnly?correction:null)||(Array.isArray(line.weighings)?{deliveredKg:line.deliveredKg,weighings:line.weighings,missingWeighings:line.missingWeighings}:null);
  const records=snapshot?(snapshot.missingWeighings?[]:[{weighings:snapshot.weighings}]):(item?.[Number(d.run)===2?'runR2':'runR1']||[]);
  // A gross total is known only when every weighing in this service is available.
  const known=records.length>0&&records.every(r=>Array.isArray(r.weighings)&&r.weighings.length>0&&r.weighings.every(w=>w.grossKg!=null&&Number.isFinite(Number(w.grossKg))&&Number(w.grossKg)>=0));
  const gross=known?records.reduce((sum,r)=>sum+r.weighings.reduce((n,w)=>n+Math.round(Number(w.grossKg)*1000),0),0)/1000:null;
  const net=correction&&!correction.productOnly?(correction.outOfStock?0:correction.deliveredKg):line.deliveredKg;
  const shipment=Number(d.run)===2?o.storeRunOps?.r2Shipment:o.storeRunOps?.r1Shipment;
  const warehouseNote=line.warehouseNote??shipment?.itemNotes?.[line.itemId]??'';
  return `<tr><td data-label="ردیف">${fa(String(i+1))}</td><td data-label="محصول">${esc(correction?.productName||line.productName||'قلم')}${correction?.productName&&line.productName&&correction.productName!==line.productName?`<small>ثبت قبلی تحویل: ${esc(line.productName)}</small>`:''}</td><td data-label="توضیحات انبار" dir="auto">${esc(warehouseNote||'—')}</td><td data-label="خالص (کیلوگرم)">${qty(net)}${correction?.deferred?'<small>موکول به سرویس دوم</small>':correction?.outOfStock?'<small>عدم موجودی</small>':''}${correction&&!correction.productOnly&&Number(net)!==Number(line.deliveredKg)?`<small>ثبت قبلی تحویل: ${qty(line.deliveredKg)}</small>`:''}</td><td data-label="ناخالص (کیلوگرم)">${gross==null?'<span title="وزن ناخالص در سابقه موجود نیست">—</span>':qty(gross)}</td><td data-label="ناخالصی‌های ثبت‌شده در توزین انبار">${st38WeighingDetailsHtml(item,d.run,snapshot)}</td></tr>`;
 }).join('')
 :lines.map((line,i)=>`<tr><td data-label="ردیف">${fa(String(i+1))}</td><td data-label="محصول">${esc(line.productName||'قلم')}</td><td data-label="تحویلی (کیلو)">${qty(line.deliveredKg)}</td><td data-label="مرجوعی">${qty(line.returnKg||0)}</td><td data-label="کسری">${qty(line.shortageKg||0)}</td><td data-label="خالص">${qty(line.netKg||0)}</td><td data-label="علت">${esc(line.reason||'—')}</td><td data-label="فی">${money(line.unitPrice||0)}</td><td data-label="مبلغ">${money(line.amountDue??line.grossAmount??0)}</td></tr>`).join('');
 const paid=freeFlow?'':methods.map(m=>`${esc(labels[m.type]||m.type)} ${money(m.amount)}${m.deviceSnapshot?` • ${esc(m.deviceSnapshot.title)} / پایانه ${esc(m.deviceSnapshot.terminalNumber)}`:''}${m.reference?` • پیگیری ${esc(m.reference)}`:''}`).join('، ');
 const summaryCell=freeFlow
   ?`<span>جمع وزن سند <b>${qty((lines||[]).reduce((sm,l)=>{const c=(o.storeDocumentCorrections?.[String(d.run)]||[]).find(x=>x.itemId===l.itemId);return sm+Number(c&&!c.productOnly?c.deliveredKg??l.deliveredKg??0:l.deliveredKg??0)},0))} کیلوگرم</b></span><span>سند تحویل <b>${esc(fa(o.transportWorkflow===1?(d.warehouseDocumentNo||'—'):(o.payment?.invoiceNumber||'پس از تأیید نهایی فروش')))}</b></span>`
   :`<span>مبلغ قابل تسویه <b>${money(payable)}</b></span><span>فاکتور <b>${esc(fa(o.payment?.invoiceNumber||'پس از تأیید نهایی فروش'))}</b></span>${paid?`<span>روش‌های دریافت <b>${paid}</b></span>`:''}`;
 return `<article class="st38-delivered-card st38-delivered-details"><header><div><span class="order-code">${esc(fa(o.orderNo||'—'))}</span>${runChip}<h3>${esc(o.storeName||'فروشگاه')} </h3><p>تاریخ: ${o.scheduledBusinessDay?esc(dateLabel(o.scheduledBusinessDay)):'تعیین نشده'} · تاریخ ثبت سفارش: ${esc(formatDateTime24(o.createdAt))}</p><p>${o.transportWorkflow===1?'تأیید فروشگاه':'ثبت تحویل راننده'}: ${formatDateTime24(d.deliveredAt)} • راننده: ${esc(d.driverName||'—')}</p></div><span class="badge ${confirmed?'green':'orange'}">${confirmed?'دریافت تأیید شد':'منتظر تأیید فروشگاه'}</span></header><div class="st38-delivered-items bt-table-wrap"><table class="bt-table store-shipment-table${freeFlow?' st38-weight-shipment-table':''}"><caption class="bt-caption">اقلام سند تحویل فروشگاه${(o.storeDocumentCorrections?.[String(d.run)]||[]).some(row=>row&&!row.productOnly)?' — نسخه اصلاح‌شده':''}</caption><thead><tr><th>ردیف</th><th>محصول</th>${freeFlow?'<th>توضیحات انبار</th><th>خالص (کیلوگرم)</th><th>ناخالص (کیلوگرم)</th><th>ناخالصی‌های ثبت‌شده در توزین انبار</th>':'<th>تحویلی (کیلو)</th><th>مرجوعی</th><th>کسری</th><th>خالص</th><th>علت</th><th>فی</th><th>مبلغ</th>'}</tr></thead><tbody>${rows||`<tr><td colspan="${freeFlow?6:9}">ریز اقلام تحویل در دسترس نیست.</td></tr>`}</tbody></table></div><div class="st38-delivered-summary">${summaryCell}</div>${o.storeOrderKind==='PARTIAL'?storeRequestRowsHtml(o.storeRequestRows):''}${(o.transportHandovers?.[String(d.run)]?.document?.documentNote||((Number(d.run)===2?o.storeRunOps?.r2Shipment:o.storeRunOps?.r1Shipment)?.documentNote))?`<p><b>توضیحات کلی انبار:</b> ${esc(o.transportHandovers?.[String(d.run)]?.document?.documentNote||((Number(d.run)===2?o.storeRunOps?.r2Shipment:o.storeRunOps?.r1Shipment)?.documentNote))}</p>`:''}${d.note?`<p class="st38-delivered-note"><b>یادداشت راننده:</b> ${esc(d.note)}</p>`:''}${storeDeliveredCorrectionActions(o,d)}<footer>${confirmed?`<span class="st38-confirmed-stamp">تأیید شما: ${formatDateTime24(confirmedAt)}</span>`:`<span class="subtle">${o.storeOrderKind==='PARTIAL'?'اقلام همین سفارش جزئی را کنترل و دریافت را تأیید کنید.':isRun?'اقلام همین محموله را کنترل و دریافت را تأیید کنید؛ محمولهٔ دیگر جداگانه تأیید می‌شود.':'لطفاً اقلام تحویلی را کنترل و دریافت را تأیید کنید.'}</span><button type="button" class="btn btn-primary" data-action="store-confirm-delivery" data-partial="${o.storeOrderKind==='PARTIAL'?'1':'0'}" data-id="${esc(o.id)}"${isRun?` data-run="${d.run}"`:''}>${icon('check',16)} تأیید دریافت ${o.storeOrderKind==='PARTIAL'?'سفارش جزئی':isRun?'محمولهٔ سرویس '+(run===2?'دوم':'اول'):'تحویل'}</button>`}</footer></article>`;
}
// Correct each delivered service independently; never infer missing service numbers.
function storeDeliveredCorrectionActions(o,d){
 const run=Number(d?.run),delivered=o.transportWorkflow===1?!!d?.storeReceiptConfirmedAt:['DELIVERED','SALES_FINALIZED','CLOSED'].includes(d?.status);
 if(o.orderType!=='STORE'||typeof app==='undefined'||app.user?.roleCode!=='store'||!delivered)return '';
 if(run!==1&&run!==2)return '<p class="notice">شماره سرویس در این سابقه مشخص نیست؛ برای بررسی و اصلاح سند با مدیر تماس بگیرید.</p>';
 return `<div class="modal-actions bt-standard-actions"><button type="button" class="btn btn-secondary" data-store-weight-open data-id="${esc(o.id)}" data-run="${run}" aria-label="ویرایش ${o.storeOrderKind==='PARTIAL'?'محموله':`سرویس ${run===1?'اول':'دوم'}`}" title="ویرایش محصول، درخواست اصلاح وزن و پیگیری سند">ویرایش</button></div>`;
}
// Before receipt, let the store request a correction of an eligible service;
// sales and warehouse still review it, and no physical delivery is invented.
function storeInProgressCorrectionActions(o,onlyRun=0){
 if(o.orderType!=='STORE'||typeof app==='undefined'||app.user?.roleCode!=='store'||['STORE_PENDING_SALES','RETURNED_TO_STORE','CANCELLED'].includes(o.status))return '';
 return (o.storeOrderKind==='PARTIAL'?[1]:[1,2]).filter(run=>{
  if(onlyRun&&run!==Number(onlyRun))return false;
  const trip=o.transportStoreTrips?.[String(run)],dispatch=[...(o.dispatches||[]),o.dispatch].find(d=>Number(d?.run)===run);
  const received=o.transportWorkflow===1?!!trip?.storeReceiptConfirmedAt:['DELIVERED','SALES_FINALIZED','CLOSED'].includes(dispatch?.status);
  if(received)return false;
  const sh=run===1?o.storeRunOps?.r1Shipment:o.storeRunOps?.r2Shipment;
  if(sh||o.transportHandovers?.[String(run)]||dispatch)return true;
  return ['SCHEDULED_REMOTE','WAREHOUSE_PENDING','WAREHOUSE_PREPARING'].includes(o.status)&&(o.items||[]).some(i=>i.itemStatus!=='CANCELLED'&&(run===1?!i.movedToR2:!!i.movedToR2));
 }).map(run=>`<section><h3>ویرایش ${o.storeOrderKind==='PARTIAL'?'محموله':`سرویس ${run===1?'اول':'دوم'}`}</h3><button type="button" class="btn btn-secondary" data-store-weight-open data-id="${esc(o.id)}" data-run="${run}" aria-label="ویرایش ${o.storeOrderKind==='PARTIAL'?'محموله':`سرویس ${run===1?'اول':'دوم'}`}">ویرایش</button></section>`).join('');
}
function st38DeliveredRow(o){
 const d=o.dispatch||{},run=Number(d.run)||0,weightRequest=(o.storeWeightCorrections||[]).find(r=>r.run===run&&['PENDING_SALES','PENDING_WAREHOUSE','PENDING_SALES_FINAL','PENDING_RECEIPT'].includes(r.status));
 return `<tr data-order="${esc(o.id)}"><td data-label="فروشگاه">${esc(storeAwareOrderName(o))}</td><td data-label="شماره سفارش">${esc(fa(o.orderNo||'—'))}</td><td data-label="تاریخ" title="تاریخ ثبت سفارش: ${esc(formatDateTime24(o.createdAt))}">${o.scheduledBusinessDay?esc(dateLabel(o.scheduledBusinessDay)):'تعیین نشده'}</td><td data-label="وضعیت"><span class="badge ${d.storeReceiptConfirmedAt?'green':'orange'}">${d.storeReceiptConfirmedAt?'دریافت تأیید شد':'منتظر تأیید دریافت'}</span>${weightRequest?`<br><span class="badge orange">${esc(storeWeightStatus(weightRequest.status))}</span>`:''}</td><td data-label="اقلام">${qty((d.lines||[]).length)} قلم</td><td data-label="سرویس">${run?`سرویس ${run===2?'دوم':'اول'}`:'—'}</td><td data-label="عملیات" class="bt-col-actions"><button type="button" class="btn btn-secondary btn-sm" data-action="store-delivery-details" data-id="${esc(o.id)}" data-run="${run}">جزئیات سفارش</button></td></tr>`;
}
function stDeliveryTable(rows,delivered=false){
 if(!rows.length)return '';
 return `<div class="bt-table-wrap"><table class="bt-table st-delivery-table"><caption class="bt-caption">${delivered?'محموله‌های تحویل‌شده':'سفارش‌های در حال تحویل'}</caption><thead><tr><th scope="col">فروشگاه</th><th scope="col">شماره سفارش</th><th scope="col">تاریخ</th><th scope="col">وضعیت</th><th scope="col">اقلام</th><th scope="col">سرویس</th><th scope="col">عملیات</th></tr></thead><tbody>${rows.map(delivered?st38DeliveredRow:st38Row).join('')}</tbody></table></div>`;
}

async function confirmStoreDelivery(el){
 const run=Number(el.dataset.run)||0,label=run===2?'سرویس دوم':run===1?'سرویس اول':'';
 if(!confirm(el.dataset.partial==='1'?'اقلام و وزن سفارش جزئی را کنترل کرده‌اید و دریافت آن را تأیید می‌کنید؟':run?`اقلام و وزن محمولهٔ ${label} را کنترل کرده‌اید و دریافت همین محموله را تأیید می‌کنید؟ (محمولهٔ دیگر جداگانه تأیید می‌شود)`:'اقلام و وزن تحویل‌شده را کنترل کرده‌اید و دریافت این سفارش را تأیید می‌کنید؟'))return;
 el.disabled=true;try{const result=await api('/api/store/orders/'+encodeURIComponent(el.dataset.id)+'/confirm-receipt',{method:'POST',body:JSON.stringify(run?{run}:{})});closeModal();toast(result.orderClosed?'دریافت تأیید شد و سفارش بسته شد.':el.dataset.partial==='1'?'دریافت سفارش جزئی تأیید شد.':run?`دریافت محمولهٔ ${label} تأیید شد.`:'دریافت سفارش تأیید شد.');await renderStorePortal();}catch(err){el.disabled=false;toast(err.message)}
}
document.addEventListener('click',e=>{const el=e.target.closest('#modal [data-action=store-confirm-delivery]');if(el)void confirmStoreDelivery(el)});

async function openStoreDeliveryDetails(id,run){
 const notices=captureEntityNotices('order',id,run||null);
 try{const o=(await api('/api/store/orders/'+encodeURIComponent(id))).order;const views=st38ViewsOf(o);const view=views.find(v=>Number(v.dispatch?.run||0)===Number(run||0));if(!view)return toast('این محموله در دسترس نیست.');openModal('جزئیات محموله', ['DELIVERED','SALES_FINALIZED','CLOSED'].includes(view.dispatch?.status)?st38DeliveredDetails(view):st38TransitDetails(view));finishEntityNotices(notices);return true;}
 catch(e){toast(e.message);return false;}
}

function st38TransitDetails(o){
 const d=o.dispatch||{},weights=d.shipmentWeights||{},ids=new Set(d.shipmentItemIds||[]);
 if(!ids.size&&d.run){for(const id of Object.keys(weights))ids.add(id);if(!ids.size)for(const i of o.items||[]){if((d.run===2?i.runR2:i.runR1)?.some(e=>Number(e.kg)>0))ids.add(i.id);}}
 const items=(o.items||[]).filter(i=>i.itemStatus!=='CANCELLED'&&(!d.run||ids.has(i.id)));
 const oldWeight=i=>Object.prototype.hasOwnProperty.call(weights,i.id)?Number(weights[i.id]):d.run?((d.run===2?i.runR2:i.runR1)||[]).reduce((sum,e)=>sum+Number(e.kg||0),0):null;
 const rows=items.map((i,k)=>{const correction=(o.storeDocumentCorrections?.[String(d.run)]||[]).find(x=>x.itemId===i.id),original=(d.lines||[]).find(x=>x.itemId===i.id),oldName=original?.productName||i.product?.name||'—',previous=oldWeight(i),weight=correction&&!correction.productOnly?Number(correction.deliveredKg):previous,changed=!!correction&&!correction.productOnly&&(correction.productName!==oldName||Number(weight)!==Number(previous));return `<tr><td data-label="ردیف">${fa(String(k+1))}</td><td data-label="محصول">${esc(correction?.productName||oldName)}${changed&&correction.productName!==oldName?`<small>ثبت قبلی تحویل: ${esc(oldName)}</small>`:''}</td><td data-label="مقدار درخواستی">${qty(i.requestedQty)} ${esc(i.requestedUnit||'')}</td><td data-label="${o.storeOrderKind==='PARTIAL'?'وزن محموله':'وزن این سرویس'} (کیلوگرم)">${weight==null?'—':qty(weight)}${changed?`<small>سند اصلاح‌شده؛ تحویل اولیه: ${previous==null?'—':qty(previous)}</small>`:''}</td><td data-label="توضیحات">${esc(i.description||'—')}</td></tr>`;}).join('');
 return `<div class="store-shipment-details"><div class="store-shipment-meta"><span>شماره سفارش: <b>${esc(fa(o.orderNo||'—'))}</b></span><span>${o.storeOrderKind==='PARTIAL'?'سفارش جزئی':d.run?`سرویس ${d.run===2?'دوم':'اول'}`:'محموله'}</span><span>راننده: <b>${esc(d.driverName||'—')}</b></span><span>تاریخ: <b>${o.scheduledBusinessDay?esc(dateLabel(o.scheduledBusinessDay)):'تعیین نشده'}</b></span>${st38OrderBadge(o)}</div><div class="bt-table-wrap"><table class="bt-table store-shipment-table"><caption class="bt-caption">اقلام محموله فروشگاه</caption><thead><tr><th>ردیف</th><th>محصول</th><th>مقدار درخواستی</th><th>${o.storeOrderKind==='PARTIAL'?'وزن محموله':'وزن این سرویس'} (کیلوگرم)</th><th>توضیحات</th></tr></thead><tbody>${rows||'<tr><td colspan="5">قلمی برای این محموله ثبت نشده است.</td></tr>'}</tbody></table></div>${o.storeOrderKind==='PARTIAL'?storeRequestRowsHtml(o.storeRequestRows):''}${storeInProgressCorrectionActions(o,Number(d.run)||0)}<div class="modal-actions"><button type="button" class="btn btn-secondary" data-action="close-modal">بستن</button>${o.transportWorkflow===1&&d.status==='IN_TRANSIT'?`<button type="button" class="btn btn-primary" data-action="store-confirm-delivery" data-partial="${o.storeOrderKind==='PARTIAL'?'1':'0'}" data-id="${esc(o.id)}" data-run="${Number(d.run)||0}">${o.storeOrderKind==='PARTIAL'?'تأیید دریافت سفارش':'تأیید دریافت همین سرویس'}</button>`:''}</div></div>`;
}
function st38OrderBadge(o){const d=o.dispatch;if(!d)return badge(o.status);const labels={ASSIGNED:'به راننده واگذار شد',DRIVER_EXIT_REPORTED:'منتظر تأیید خروج',IN_TRANSIT:'در حال ارسال'};const tone={ASSIGNED:'orange',DRIVER_EXIT_REPORTED:'purple',IN_TRANSIT:'blue'};return `<span class="badge ${tone[d.status]||'gray'}">${esc(labels[d.status]||d.status)}</span>`}
function st38Row(o){
 const run=Number(o.dispatch?.run)||0;
 const service=run?(o.storeOrderKind==='PARTIAL'?'سفارش جزئی':`سرویس ${run===2?'دوم':'اول'}`):'—';
 return `<tr data-order="${esc(o.id)}"><td data-label="فروشگاه">${esc(storeAwareOrderName(o))}</td><td data-label="شماره سفارش">${esc(fa(o.orderNo||'—'))}</td><td data-label="تاریخ" title="تاریخ ثبت سفارش: ${esc(formatDateTime24(o.createdAt))}">${o.scheduledBusinessDay?esc(dateLabel(o.scheduledBusinessDay)):'تعیین نشده'}</td><td data-label="وضعیت">${st38OrderBadge(o)}</td><td data-label="اقلام">${qty(o.dispatch?dspScopedItems(o).length:activeItemsOf(o).length)} قلم</td><td data-label="سرویس">${service}</td><td data-label="عملیات" class="bt-col-actions"><button type="button" class="btn btn-secondary btn-sm" data-action="${o.dispatch?'store-delivery-details':'store-order-details'}" data-id="${esc(o.id)}" data-run="${run}">جزئیات سفارش</button></td></tr>`;
}

// All orders remain visible as one order even when their two services progress separately.
const ST_REGISTERED_LABELS={
  STORE_PENDING_SALES:'در انتظار بررسی فروش', SCHEDULED_REMOTE:'تأیید شده، در انتظار زمان ارسال به انبار',
  WAREHOUSE_PENDING:'در صف دریافت انبار', WAREHOUSE_PREPARING:'در حال آماده‌سازی در انبار',
  RETURNED_TO_STORE:'ارجاع به فروشگاه برای اصلاح', RETURNED_TO_SALES:'برگشت به فروش برای اصلاح', SETTLEMENT_PENDING:'آماده بررسی فروش',
  SETTLED:'تأیید شده', EXITED:'خروج ثبت شده', CLOSED:'تکمیل و بسته‌شده',
  CANCELLED:'لغو شده', OUT_OF_STOCK:'عدم موجودی', DELIVERED:'تحویل ثبت شده'
};
function stRegisteredRow(o){
  const showProgress=!['STORE_PENDING_SALES','CANCELLED'].includes(o.status);
  const items=(o.items||[]).filter(i=>i.itemStatus!=='CANCELLED');
  const status=ST_REGISTERED_LABELS[o.status]||o.status||'نامشخص';
  const stageLabels={SENT_TO_SALES:'منتظر راننده',ASSIGNED:'راننده تعیین شد',DRIVER_EXIT_REPORTED:'منتظر خروج',IN_TRANSIT:'در مسیر',DELIVERED:'تحویل ثبت شد',SALES_FINALIZED:'نهایی‌شده نزد فروش',CLOSED:o.transportWorkflow===1?'دریافت فروشگاه تأیید شد':'نهایی‌شده نزد فروش',RECEIPT_CONFIRMED:'دریافت تأیید شد'};
  const service=(run)=>{const sr=o.storeRun||{},stage=run===1?sr.r1Stage:sr.r2Stage,full=run===1?sr.r1StageLabel:sr.r2StageLabel;const weights=(sr.items||[]).some(v=>Number(run===1?v.r1Kg:v.r2Kg)>0);const label=stage?(stageLabels[stage]||full||stage):(weights?'وزن‌کشی ثبت شده':'در انتظار');return `<span class="st-registered-service" title="${esc(full||label)}">سرویس ${run===1?'اول':'دوم'}: ${esc(label)}</span>`;};
  const extras=showProgress&&o.storeRun?.enabled?(o.storeOrderKind==='PARTIAL'?[{html:`سفارش جزئی · ${esc(stageLabels[o.storeRun.r1Stage]||ST_REGISTERED_LABELS[o.status]||'در حال پیگیری')}`}]:[{html:'سفارش روزانه'},{html:service(1)},{html:service(2)}]):[{html:o.storeOrderKind==='PARTIAL'?'سفارش جزئی':'سفارش روزانه'}];
  const additions=o.storeAdditionRequests||[];
  const pendingAdditions=additions.filter(r=>['PENDING_SALES','PENDING_WAREHOUSE'].includes(r.status));
  const addition=pendingAdditions[0]||additions[additions.length-1];
  const additionLabels={PENDING_SALES:['orange','افزودن محصول در انتظار فروش'],PENDING_WAREHOUSE:['orange','افزودن محصول در انتظار انبار'],ACCEPTED:['green','افزودن محصول تأیید انبار شد'],REJECTED_SALES:['gray','افزودن محصول توسط فروش رد شد'],REJECTED_WAREHOUSE:['gray','افزودن محصول توسط انبار رد شد']};
  const additionLabel=additionLabels[addition?.status];
  const actions=`<button type="button" class="btn btn-secondary btn-sm" data-action="store-order-details" data-id="${esc(o.id)}">${icon('eye',13)} جزئیات سفارش</button><button type="button" class="btn btn-secondary btn-sm" data-action="edit-store-order" data-id="${esc(o.id)}"${orderActionAttributes(storeEditReason(o))}>${icon('edit',13)} ویرایش</button><button type="button" class="btn btn-ghost btn-sm danger-text" data-action="cancel-store-order" data-id="${esc(o.id)}"${orderActionAttributes(storeCancelReason(o))}>${icon('trash',13)} لغو</button>${o.status==='RETURNED_TO_STORE'?`<button type="button" class="btn btn-primary btn-sm" data-action="store-return-to-sales" data-id="${esc(o.id)}">ارسال به فروش</button>`:''}${additionLabel?`<span class="badge ${additionLabel[0]}">${additionLabel[1]}${pendingAdditions.length>1?` · ${qty(pendingAdditions.length)} درخواست باز`: ''}</span>`:''}`;
  return `<tr data-store-order-id="${esc(o.id)}" data-order="${esc(o.id)}"><td data-label="فروشگاه">${esc(storeAwareOrderName(o))}</td><td data-label="شماره سفارش">${esc(fa(o.orderNo||'—'))}</td><td data-label="تاریخ" title="تاریخ ثبت سفارش: ${esc(formatDateTime24(o.createdAt))}">${o.scheduledBusinessDay?esc(dateLabel(o.scheduledBusinessDay)):'تعیین نشده'}</td><td data-label="وضعیت"><span class="badge ${o.status==='CANCELLED'?'gray':o.status==='CLOSED'?'green':'blue'}">${esc(status)}</span></td><td data-label="اقلام">${qty(items.length)} قلم</td><td data-label="پیگیری"><div class="st-table-progress">${extras.map(x=>x.html).join(' ')}</div></td><td data-label="عملیات" class="bt-col-actions"><div class="st-table-actions">${actions}</div></td></tr>`;
}
function stRegisteredTable(rows){
 if(!rows.length)return '';
 return `<div class="bt-table-wrap" tabindex="0" role="region" aria-label="جدول سفارش‌های ثبت‌شده فروشگاه"><table class="bt-table st-registered-table"><caption class="bt-caption">سفارش‌های ثبت‌شده فروشگاه</caption><thead><tr><th scope="col">فروشگاه</th><th scope="col">شماره سفارش</th><th scope="col">تاریخ</th><th scope="col">وضعیت</th><th scope="col">اقلام</th><th scope="col">پیگیری</th><th scope="col">عملیات</th></tr></thead><tbody>${rows.map(stRegisteredRow).join('')}</tbody></table></div>`;
}

function storeScopeQuery(){return app.user.roleCode==='admin'&&app.storeBranchNo?'&branchNo='+encodeURIComponent(app.storeBranchNo):'';}
function storeScopeHeader(){
 if(app.user.roleCode!=='admin')return '';
 return `<section class="sd-panel sd-pad"><label for="adminStoreBranch">نمایش اطلاعات شعبه</label><select id="adminStoreBranch"><option value="">همه شعبه‌ها (شامل سوابق قدیمی)</option>${(app.storeScope?.branches||[]).map(b=>`<option value="${esc(b.branchNo)}" ${String(b.branchNo)===String(app.storeBranchNo)?'selected':''}>${esc(b.storeName)}</option>`).join('')}</select></section>`;
}
function bindStoreScope(){const el=$('#adminStoreBranch');if(el)el.onchange=async()=>{app.storeBranchNo=el.value;app.storeRegisteredOffset=0;await renderStorePortal();};}
async function storeAllOrders(){
 const orders=[];let offset=0;
 for(;;){const data=await api('/api/store/orders?limit=100&offset='+offset+storeScopeQuery());orders.push(...data.orders);offset+=data.orders.length;if(offset>=data.total||!data.orders.length)return {orders};}
}
// Each store list loads ten actual records at a time; the revision makes
// offset pagination safe when records are inserted or reordered concurrently.
function storePagerCreate({root,host,pages,url,current,empty,onLive,onPage,renderRows=stRegisteredTable,rowKey=o=>o.id,rowsFrom=d=>d.orders||[],unit='سفارش',refreshLimit=10}){
 const previous=app.storePager;if(previous)previous.generation++;
 const s=app.storePager={rows:[],offset:0,total:0,revision:'',loaded:false,loading:false,refreshing:false,error:'',generation:0};
 const valid=()=>app.storePager===s&&current()&&root.isConnected&&host.isConnected;
 function paint(){
  if(!valid())return;
  const focused=document.activeElement,focusOrder=focused?.closest?.('[data-store-order-id]')?.dataset.storeOrderId,focusAction=focused?.dataset?.action;
  const next=JSON.stringify(s.rows);
  if(s.loaded&&host._signature!==next){
   host._signature=next;host.innerHTML=renderRows(s.rows)||empty();
   if(focusOrder){const row=[...host.querySelectorAll('[data-store-order-id]')].find(x=>x.dataset.storeOrderId===focusOrder);[...(row?.querySelectorAll('[data-action]')||[])].find(x=>x.dataset.action===focusAction)?.focus({preventScroll:true});}
  }
  pages.innerHTML=`<span>${s.loaded?(s.total?`${qty(s.rows.length)} از ${qty(s.total)} ${esc(unit)}`:`۰ ${esc(unit)}`):''}</span> `+(s.loading?'<span role="status">در حال دریافت…</span>':s.error?'<span role="alert">دریافت فهرست ناموفق بود یا فهرست تغییر کرد. </span><button type="button" class="btn btn-secondary btn-sm" data-store-page-retry>تلاش دوباره</button>':s.loaded&&s.offset<s.total?'<button type="button" class="btn btn-secondary btn-sm" data-store-page-more>دریافت ۱۰ مورد بعدی</button>':'');
 }
 async function load(){
  if(!valid()||s.loading||s.refreshing||(s.loaded&&s.offset>=s.total))return;
  const g=++s.generation,offset=s.offset;s.loading=true;s.error='';paint();
  try{const d=await api(url(offset,offset?s.revision:''));if(!valid()||g!==s.generation)return;
   const batch=rowsFrom(d);const seen=new Set(s.rows.map(rowKey));for(const o of batch){const key=rowKey(o);if(!seen.has(key)){seen.add(key);s.rows.push(o);}}
   s.offset=offset+batch.length;s.total=d.total;s.revision=d.revision;s.loaded=true;if(!batch.length)s.offset=s.total;onPage?.(d);onLive?.(true);
  }catch(e){if(valid()&&g===s.generation){s.error=e.message||'خطا';onLive?.(false);}}
  finally{if(valid()&&g===s.generation){s.loading=false;paint();}}
 }
 async function refresh(){
  if(!valid()||s.loading||s.refreshing||!s.loaded||s.error)return;
  s.refreshing=true;const g=++s.generation,target=Math.ceil(Math.max(10,s.offset)/10)*10,rows=[];let offset=0,total=0,revision='';
  try{do{const d=await api(url(offset,revision,Math.min(refreshLimit,target-offset)));if(!valid()||g!==s.generation)return;const batch=rowsFrom(d);rows.push(...batch);offset+=batch.length;total=d.total;revision=d.revision;onPage?.(d);if(!batch.length)break;}while(offset<target&&offset<total);
   if(!valid()||g!==s.generation)return;s.rows=rows;s.offset=offset;s.total=total;s.revision=revision;s.error='';onLive?.(true);
  }catch(e){if(valid()&&g===s.generation){s.error=e.message||'خطا';onLive?.(false);}}
  finally{if(valid()&&g===s.generation){s.refreshing=false;paint();}}
 }
 function reset(){s.generation++;s.rows=[];s.offset=0;s.total=0;s.revision='';s.loaded=false;s.loading=false;s.refreshing=false;s.error='';host._signature='';host.innerHTML='<div role="status">در حال دریافت اطلاعات…</div>';paint();void load();}
 pages.onclick=e=>{if(e.target.closest('[data-store-page-retry]'))reset();else if(e.target.closest('[data-store-page-more]'))void load();};
 if(!app.storePagerScroll){app.storePagerScroll=e=>{const p=app.storePager;if(!p?.maybeLoad)return;p.maybeLoad(e);};window.addEventListener('scroll',app.storePagerScroll,true);}
 const positions=new WeakMap();for(let el=host;el;el=el.parentElement)positions.set(el,el.scrollTop);let lastWindowScroll=window.scrollY;
 s.maybeLoad=e=>{const scroll=e.target;let down=false;if(scroll instanceof Element&&scroll!==document.documentElement&&scroll!==document.body){const old=positions.get(scroll)??scroll.scrollTop;positions.set(scroll,scroll.scrollTop);down=scroll.scrollTop>old;if(!scroll.contains(pages)&&!scroll.contains(host))return;if(scroll.scrollTop+scroll.clientHeight<scroll.scrollHeight-40)return;}else{down=window.scrollY>lastWindowScroll;lastWindowScroll=window.scrollY;const box=pages.getBoundingClientRect();if(box.top>=innerHeight+160||box.bottom<0)return;}if(!down||!valid()||!s.loaded||s.loading||s.refreshing||s.error||s.offset>=s.total)return;void load();};
 paint();void load();return {reset,refresh};
}
async function renderStoreRegistered(){
 const root=$('#content'),generation=app.storeRenderGeneration,filter=app.storeRegisteredFilter||={from:'',to:'',all:false};
 const dateField=(label,name,value)=>`<div class="field"><label for="store-registered-${name}">${label}</label><input id="store-registered-${name}" class="jalali-date-input" data-target="${name}" value="${esc(isoToJalali(value||''))}" placeholder="۱۴۰۵/۰۷/۱۴" inputmode="numeric"><input type="hidden" name="${name}" value="${esc(value||'')}"></div>`;
 root.innerHTML=`<section class="sd-panel st-registered-panel"><header class="st-registered-head"><div><h2>${app.storeRegisteredPending?'در انتظار بررسی فروش':'سفارش‌های ثبت‌شده'}</h2>${app.storeRegisteredPending?'<button type="button" class="btn btn-secondary btn-sm" data-store-registered-all>نمایش همه سفارش‌ها</button>':''}<p class="st38-store-identity">${esc(app.user.roleCode==='admin'?(app.storeScope?.branches.find(b=>String(b.branchNo)===String(app.storeBranchNo))?.storeName||'همه شعبه‌های فروشگاه'):app.user.storeName||app.user.fullName||'فروشگاه')}</p><p>از بررسی فروش تا آماده‌سازی انبار و تحویل؛ هر سفارش و سرویس‌های آن را اینجا پیگیری کنید.</p></div><span class="st-registered-live" role="status">در حال دریافت اطلاعات…</span></header><form id="storeRegisteredSearch" class="history-search"><label for="storeRegisteredQ">جستجو در سفارش‌های ثبت‌شده</label><div><input id="storeRegisteredQ" name="q" type="search" maxlength="80" value="${esc(app.storeRegisteredQ||'')}" placeholder="شماره سفارش، مشتری یا فروشگاه"><button type="submit" class="btn btn-secondary">جستجو</button></div><div class="gt-grid2">${dateField('از روز کاری','from',filter.from)}${dateField('تا روز کاری','to',filter.to)}</div><p>سفارش‌های باز و سفارش‌های تکمیل‌شدهٔ روز کاری جاری نمایش داده می‌شوند؛ برای سوابق، جستجو یا تاریخ را انتخاب کنید.</p><button type="button" class="btn btn-secondary btn-sm" data-store-history-all>همه سوابق</button> <button type="button" class="btn btn-secondary btn-sm" data-store-history-today>روز کاری جاری</button></form><p class="st-registered-scroll-hint">برای دیدن تمام ستون‌ها در صفحهٔ کوچک، فهرست را افقی جابه‌جا کنید.</p><div class="st-registered-scroll" tabindex="0" role="region" aria-label="فهرست افقی سفارش‌ها"><div id="storeRegisteredList" class="st-registered-list"><div class="empty">در حال دریافت سفارش‌ها…</div></div></div><div id="storeRegisteredPages" class="st-registered-pages"></div></section>`;
 root.insertAdjacentHTML('afterbegin',storeScopeHeader());bindStoreScope();bindJalaliDates(root);
 const current=()=>generation===app.storeRenderGeneration&&app.page==='store'&&app.sub.store==='registered';
 const pager=storePagerCreate({root,host:root.querySelector('#storeRegisteredList'),pages:root.querySelector('#storeRegisteredPages'),current,refreshLimit:100,
  url:(offset,revision,limit=10)=>`/api/store/orders?offset=${offset}&limit=${limit}${app.storeRegisteredQ?'&q='+encodeURIComponent(app.storeRegisteredQ):''}${app.storeRegisteredPending?'&status=STORE_PENDING_SALES':''}${storeScopeQuery()}&view=daily${filter.from?'&from='+encodeURIComponent(filter.from):''}${filter.to?'&to='+encodeURIComponent(filter.to):''}${filter.all?'&all=1':''}${revision?'&revision='+encodeURIComponent(revision):''}`,
  empty:()=>sdEmpty('receipt',app.storeRegisteredQ?'سابقه‌ای یافت نشد':'هنوز سفارشی ثبت نشده است',app.storeRegisteredQ?'عبارت جستجو را تغییر دهید.':'سفارش‌های ثبت‌شدهٔ همین حساب فروشگاه در این بخش نمایش داده می‌شوند.'),
  onLive:ok=>{root.querySelector('.st-registered-live').textContent=ok?'به‌روزرسانی خودکار • '+formatDateTime24(new Date().toISOString()):'به‌روزرسانی ناموفق؛ تلاش دوباره';}});
 root.querySelector('#storeRegisteredSearch').onsubmit=e=>{e.preventDefault();const form=e.currentTarget,from=form.elements.from.value,to=form.elements.to.value;if(from&&to&&from>to)return toast('بازه تاریخ معتبر نیست.');app.storeRegisteredQ=form.elements.q.value.trim();Object.assign(filter,{from,to,all:false});app.storeRegisteredOffset=0;pager.reset();};
 root.onclick=async e=>{
  if(e.target.closest('[data-store-history-all],[data-store-history-today]')){const all=!!e.target.closest('[data-store-history-all]');app.storeRegisteredPending=false;app.storeRegisteredQ='';Object.assign(filter,{from:'',to:'',all});return renderStorePortal();}
  if(e.target.closest('[data-store-registered-all]')){app.storeRegisteredPending=false;app.storeRegisteredOffset=0;return renderStorePortal();}
  const el=e.target.closest('[data-action]');if(!el)return;
  if(el.dataset.action==='store-order-details')return openStoreOrderDetails(el.dataset.id);
  if(el.dataset.action==='edit-store-order')return openStoreOrderEdit(el.dataset.id);
  if(el.dataset.action==='store-return-to-sales')return storeReturnToSales(el.dataset.id,el);
  if(el.dataset.action==='cancel-store-order'&&confirm('این سفارش لغو شود؟')){el.disabled=true;try{await api('/api/store/orders/'+encodeURIComponent(el.dataset.id)+'/cancel',{method:'POST',body:JSON.stringify({reason:'لغو توسط فروشگاه'})});toast('سفارش لغو شد.');el.blur();await pager.refresh();}catch(err){el.disabled=false;toast(err.message);}}
 };
 if(current())app.timer=setInterval(()=>void pager.refresh(),3500);
}

// Delivery history defaults to the current business day; entering a search or
// a date range deliberately searches history, while active shipments stay open.
function renderStoreDeliveryPaged(){
 const root=$('#content'),generation=app.storeRenderGeneration,delivered=app.storeDeliveryTab==='delivered';
 const filter=app.storeDeliveryFilter||={q:'',from:'',to:'',all:false};
 const dateField=(label,name,value)=>`<div class="field"><label for="delivery-${name}">${label}</label><input id="delivery-${name}" class="jalali-date-input" data-target="${name}" value="${esc(isoToJalali(value))}" placeholder="۱۴۰۵/۰۷/۱۴" inputmode="numeric"><input type="hidden" name="${name}" value="${esc(value)}"></div>`;
 root.innerHTML=`<div style="display:grid;gap:18px">${storeScopeHeader()}<section class="sd-panel"><div class="sd-pad st38-hero"><div class="sd-head-main"><span class="sd-head-ico">${icon('sales',20)}</span><div><h2>ثبت سفارش و پیگیری تحویل</h2><p>ثبت سفارش توسط فروشگاه، بررسی توسط واحد فروش و ورود به انبار پس از تعیین زمان ارسال.</p></div></div><div class="st38-hero-badge"><span>${esc(app.user.roleCode==='admin'?(app.storeScope?.branches.find(b=>String(b.branchNo)===String(app.storeBranchNo))?.storeName||'همه شعبه‌های فروشگاه'):app.user.storeName||app.user.fullName||'فروشگاه')}</span><small>دسترسی اختصاصی فروشگاه</small></div></div></section>
 <section class="st38-delivery-panel sd-panel"><header class="st38-delivery-heading"><div><span class="eyebrow">STORE DELIVERY</span><h2>تحویل سفارش‌ها</h2><p>وضعیت ارسال سفارش‌ها و محموله‌های فروشگاه را از این بخش پیگیری کنید.</p></div></header><nav class="store-delivery-tabs" aria-label="وضعیت تحویل"><button type="button" class="${!delivered?'active':''}" data-store-delivery-tab="inProgress">در حال تحویل <b>۰</b></button><button type="button" class="${delivered?'active':''}" data-store-delivery-tab="delivered">تحویل شده <b>۰</b></button></nav>
 ${delivered?`<form id="storeDeliveryHistorySearch" class="history-search"><label for="storeDeliveryHistoryQ">جستجو در سوابق تحویل</label><div><input id="storeDeliveryHistoryQ" name="q" type="search" maxlength="80" value="${esc(filter.q)}" placeholder="شماره سفارش، مشتری یا راننده"><button type="submit" class="btn btn-secondary">جستجو</button></div><div class="gt-grid2">${dateField('از روز کاری','from',filter.from)}${dateField('تا روز کاری','to',filter.to)}</div><p>به‌طور پیش‌فرض تحویل‌های روز کاری جاری نمایش داده می‌شوند؛ برای سوابق، جستجو یا بازه تاریخ را انتخاب کنید.</p><button type="button" class="btn btn-secondary btn-sm" data-delivery-history-all>همه سوابق</button> <button type="button" class="btn btn-secondary btn-sm" data-delivery-history-today>روز کاری جاری</button></form>`:''}
 <div id="storeDeliveryRows" class="st38-delivery-list" role="status">در حال دریافت اطلاعات…</div><div id="storeDeliveryPages" class="st-registered-pages"></div></section></div>`;
 bindStoreScope();if(delivered)bindJalaliDates(root);
 const current=()=>generation===app.storeRenderGeneration&&app.page==='store'&&app.sub.store==='delivery'&&(app.storeDeliveryTab==='delivered')===delivered;
 const pager=storePagerCreate({root,host:root.querySelector('#storeDeliveryRows'),pages:root.querySelector('#storeDeliveryPages'),current,unit:'محموله',refreshLimit:50,rowKey:o=>o.deliveryKey,
  renderRows:rows=>stDeliveryTable(rows,delivered),empty:()=>sdEmpty('truck',delivered?'محموله‌ای در این بازه یافت نشد':'سفارشی در حال تحویل نیست',delivered?'بازه تاریخ یا عبارت جستجو را تغییر دهید.':'سفارش پس از واگذاری به راننده در این بخش قرار می‌گیرد.'),
  url:(offset,revision,limit=10)=>{const p=new URLSearchParams({kind:delivered?'delivered':'inProgress',offset:String(offset),limit:String(limit)});if(limit>10)p.set('refreshBatch','1');if(delivered){if(filter.q)p.set('q',filter.q);if(filter.from)p.set('from',filter.from);if(filter.to)p.set('to',filter.to);if(filter.all)p.set('all','1');}if(revision)p.set('revision',revision);return '/api/store/deliveries?'+p+storeScopeQuery();},
  onPage:d=>{const nav=root.querySelectorAll('.store-delivery-tabs b');if(nav[0])nav[0].textContent=qty(d.counts.inProgress);if(nav[1])nav[1].textContent=qty(d.counts.delivered);}});
 root.querySelector('#storeDeliveryHistorySearch')?.addEventListener('submit',e=>{e.preventDefault();const f=new FormData(e.currentTarget),from=String(f.get('from')||''),to=String(f.get('to')||'');if(from&&to&&from>to)return toast('بازه تاریخ معتبر نیست.');Object.assign(filter,{q:String(f.get('q')||'').trim(),from,to,all:false});pager.reset();});
 root.onclick=async e=>{
  const tab=e.target.closest('[data-store-delivery-tab]');if(tab){app.storeDeliveryTab=tab.dataset.storeDeliveryTab==='delivered'?'delivered':'inProgress';return renderStorePortal();}
  if(e.target.closest('[data-delivery-history-all]')){Object.assign(filter,{q:'',from:'',to:'',all:true});return renderStorePortal();}
  if(e.target.closest('[data-delivery-history-today]')){Object.assign(filter,{q:'',from:'',to:'',all:false});return renderStorePortal();}
  const el=e.target.closest('[data-action]');if(!el)return;
  if(el.dataset.action==='store-delivery-details')return openStoreDeliveryDetails(el.dataset.id,Number(el.dataset.run)||0);
  if(el.dataset.action==='store-order-details')return openStoreOrderDetails(el.dataset.id);
  if(el.dataset.action==='store-confirm-delivery')return confirmStoreDelivery(el);
 };
 if(current())app.timer=setInterval(()=>void pager.refresh(),3500);
}

async function renderStorePortal(){
  app.storeRenderGeneration=(app.storeRenderGeneration||0)+1;
  if(app.timer){clearInterval(app.timer);app.timer=null}
  if(app.user.roleCode==='admin')app.storeScope=await api('/api/store/scope');
  if(app.sub.store==='transfers')return renderStoreTransfers();
  if(app.sub.store==='registered')return renderStoreRegistered();
  if(app.sub.store==='delivery')return renderStoreDeliveryPaged();
  const isPartial=app.sub.store==='partial';const isDeliveryView=app.sub.store==='delivery';const d=isDeliveryView?await storeAllOrders():{orders:[]}; const orders=d.orders||[];app.storePortalTab=isDeliveryView?'delivery':'create';app.storeDeliveryTab=app.storeDeliveryTab==='delivered'?'delivered':'inProgress';
  const deliveredViews=orders.flatMap((o)=>st38ViewsOf(o)).filter((v)=>v.dispatch&&['DELIVERED','SALES_FINALIZED','CLOSED'].includes(v.dispatch.status)).sort((a,b)=>String(b.dispatch.deliveredAt||'').localeCompare(String(a.dispatch.deliveredAt||''))); // v37.5.0 — هر محموله کارت جدا
  let latestDelivered=deliveredViews;
  const searchDelivered=rows=>rows.filter(o=>historyOrderMatches(o,app.storeDeliveryHistoryQ));
  const transitOrders=orders.flatMap(o=>st38ViewsOf(o)).filter(v=>v.dispatch&&['ASSIGNED','DRIVER_EXIT_REPORTED','IN_TRANSIT'].includes(v.dispatch.status)).sort((a,b)=>String(b.dispatch.assignedAt||b.updatedAt||'').localeCompare(String(a.dispatch.assignedAt||a.updatedAt||'')));
  const allDispatchViews=orders.flatMap((o)=>st38ViewsOf(o));
  const stagedOrders=new Set(orders.filter((o)=>{ const vs=allDispatchViews.filter((v)=>v.id===o.id); return vs.some((v)=>v.dispatch&&['DELIVERED','SALES_FINALIZED','CLOSED','ASSIGNED','DRIVER_EXIT_REPORTED','IN_TRANSIT'].includes(v.dispatch.status))||o.dispatch&&['ASSIGNED','DRIVER_EXIT_REPORTED','IN_TRANSIT'].includes(o.dispatch.status); }));
  const incomingOrders=orders.filter(o=>!stagedOrders.has(o)&&o.status!=='CANCELLED'&&o.approvalStatus!=='CANCELLED').sort((a,b)=>String(b.createdAt||'').localeCompare(String(a.createdAt||'')));
  $('#content').innerHTML=`<div style="display:grid;gap:18px">${storeScopeHeader()}
    <section class="sd-panel"><div class="sd-pad st38-hero">
      <div class="sd-head-main" style="align-items:center"><span class="sd-head-ico" style="background:var(--orange-bg);color:var(--orange)">${icon('sales',20)}</span><div><h2 style="font-size:20px;font-weight:1000;margin:0">ثبت سفارش و پیگیری تحویل</h2><p style="margin:4px 0 0;font-size:13px;color:var(--muted)">ثبت سفارش توسط فروشگاه، بررسی توسط واحد فروش و ورود به انبار پس از تعیین زمان ارسال.</p></div></div>
      <div class="st38-hero-badge"><span>${esc(app.user.roleCode==='admin'?(app.storeScope?.branches.find(b=>String(b.branchNo)===String(app.storeBranchNo))?.storeName||'همه شعبه‌های فروشگاه'):app.user.storeName||app.user.fullName||'فروشگاه')}</span><small>دسترسی اختصاصی فروشگاه</small></div>
    </div></section>
    ${!isDeliveryView?`    <div class="st38-grid">
      <section class="sd-panel">
        <div class="sd-head"><div class="sd-head-main"><span class="sd-head-ico">${icon('plus',19)}</span><div><h2>ثبت سفارش ${isPartial?'جزئی':'روزانه'}</h2><p>${isPartial?'این سفارش مستقل از سرویس‌های سفارش روزانه و بدون تسویه مالی است.':'سفارش روزانه در دو سرویس آماده و ارسال می‌شود.'} زمان ارسال توسط فروش تعیین می‌شود.</p></div></div></div>
        <form id="storeOrderForm" style="display:contents">${app.user.roleCode==='admin'?`<div class="field"><label for="adminStoreOwner">ثبت سفارش برای حساب فروشگاه</label><select id="adminStoreOwner" name="storeId" required><option value="">انتخاب حساب مقصد</option>${(app.storeScope?.stores||[]).filter(u=>u.isActive&&(!app.storeBranchNo||String(u.branchNo)===String(app.storeBranchNo))).map(u=>`<option value="${esc(u.id)}">${esc(u.storeName)} — ${esc(u.username||'حساب فروشگاه')}</option>`).join('')}</select><small>حساب‌های یک شعبه سفارش‌های همان شعبه را مشترک می‌بینند.</small></div>`:''}
          <div class="sd-pad" style="padding-bottom:6px"><div class="store-partial-customer-row">
            ${isPartial?`<div class="field"><label for="storePurpose">هدف سفارش جزئی</label><select id="storePurpose" name="storePurpose"><option value="CUSTOMER">مشتری مشخص</option><option value="STOCK">تأمین تکمیلی فروشگاه</option></select></div>`:''}
            ${isPartial?`<div class="gt-grid2" data-store-customer>
              <div class="field"><label for="storeCustomerName">نام مشتری</label><div class="input-shell"><span>${icon('user',16)}</span><input id="storeCustomerName" name="name" required placeholder="نام و نام خانوادگی مشتری"></div></div>
              <div class="field"><label for="storeCustomerPhone">شماره تماس (اختیاری)</label><div class="input-shell"><span>${icon('phone',16)}</span><input id="storeCustomerPhone" name="phone" inputmode="tel" placeholder="۰۹۱۲ ..."></div></div>
            </div>`:''}
            </div><div class="st38-lock" style="margin-top:13px"><span>${icon('lock',17)}</span><div><strong>زمان ارسال</strong><span>توسط واحد فروش تعیین می‌شود؛ فروشگاه مستقیم به انبار دسترسی ندارد.</span></div></div>
          </div>
          <div class="sd-lines-head"><div><h3>اقلام سفارش</h3><p>محصول، مقدار، واحد و توضیح هر ردیف.</p></div></div>
          <div class="sd-lines-body"><div id="store-lines" class="sd-lines"></div>
            <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;margin-top:13px;flex-wrap:wrap"><button type="button" class="btn btn-secondary" data-action="store-add-line">${icon('plus',15)} افزودن ردیف</button><small style="font-size:11px;color:var(--muted)">واحدهای مجاز: کیلوگرم، بسته، عدد، کارتن</small></div>
            <div class="field" style="margin-top:15px"><label for="storeOrderNotes">یادداشت سفارش</label><textarea id="storeOrderNotes" name="notes" rows="2" maxlength="1000" placeholder="توضیحات برای فروش یا انبار..."></textarea></div>
          </div>
          <div class="sd-submit-bar"><div><strong style="font-size:13.5px">ارسال برای تأیید فروش</strong><small style="display:block;font-size:11px;color:var(--muted)">فروشگاه مستقیماً به انبار دسترسی ندارد.</small></div><button class="btn btn-primary btn-lg" type="submit">${icon('send',16)} ثبت سفارش</button></div>
        </form>
      </section></div><section class="sd-panel st-registered-panel"><header class="st-registered-head"><div><h2>سفارش‌های ${isPartial?'جزئی':'روزانه'} ثبت‌شده</h2><p>سفارش‌های باز و سفارش‌های تکمیل‌شدهٔ روز کاری جاری نمایش داده می‌شوند.</p><button type="button" class="btn btn-secondary btn-sm" data-store-kind-history>جستجو در سوابق</button></div></header><div class="st-registered-scroll"><div id="storeKindList" class="st-registered-list" aria-live="polite">در حال دریافت…</div></div><div id="storeKindPages" class="st-registered-pages"></div></section>`:''}    ${isDeliveryView?`<section class="st38-delivery-panel sd-panel"><header class="st38-delivery-heading"><div><span class="eyebrow">STORE DELIVERY</span><h2>تحویل سفارش‌ها</h2><p>وضعیت ارسال سفارش‌ها و محموله‌های فروشگاه را از این بخش پیگیری کنید.</p></div></header><nav class="store-delivery-tabs" aria-label="وضعیت تحویل"><button type="button" class="${app.storeDeliveryTab==='inProgress'?'active':''}" data-store-delivery-tab="inProgress">در حال تحویل <b>${qty(transitOrders.length)}</b></button><button type="button" class="${app.storeDeliveryTab==='delivered'?'active':''}" data-store-delivery-tab="delivered">تحویل شده <b>${qty(deliveredViews.length)}</b></button></nav>${app.storeDeliveryTab==='delivered'?`<form id="storeDeliveryHistorySearch" class="history-search"><label for="storeDeliveryHistoryQ">جستجو در سوابق تحویل</label><div><input id="storeDeliveryHistoryQ" name="q" type="search" maxlength="80" value="${esc(app.storeDeliveryHistoryQ||'')}" placeholder="شماره سفارش، مشتری یا راننده"><button type="submit" class="btn btn-secondary">جستجو</button></div></form>`:''}<div id="storeDeliveryRows" class="st38-delivery-list">${app.storeDeliveryTab==='delivered'?stDeliveryTable(searchDelivered(deliveredViews),true)||sdEmpty('check','محموله‌ای تحویل نشده است','پس از ثبت تحویل راننده در این بخش نمایش داده می‌شود.'):stDeliveryTable(transitOrders)||sdEmpty('truck','سفارشی در حال تحویل نیست','سفارش پس از واگذاری به راننده در این بخش قرار می‌گیرد.')}</div></section>`:''}
  </div>`;
  bindStoreScope();
  $('#storeDeliveryHistorySearch')?.addEventListener('submit',e=>{e.preventDefault();app.storeDeliveryHistoryQ=e.currentTarget.elements.q.value.trim();const rows=searchDelivered(latestDelivered);$('#storeDeliveryRows').innerHTML=stDeliveryTable(rows,true)||sdEmpty('check','سابقه‌ای یافت نشد','عبارت جستجو را تغییر دهید.');});
  if(isDeliveryView){$('#content #storeOrderForm')?.remove();$('#content .st38-grid')?.remove();}else{app.storeDraft=[defaultOrderLine()];renderOrderLineArea('store','storeDraft');}
  let kindPager=null;
  if(!isDeliveryView){
    const root=$('#content'),generation=app.storeRenderGeneration,tab=app.sub.store,host=$('#storeKindList');
    kindPager=storePagerCreate({root,host,pages:$('#storeKindPages'),refreshLimit:100,current:()=>generation===app.storeRenderGeneration&&app.page==='store'&&app.sub.store===tab,
      url:(offset,revision,limit=10)=>`/api/store/orders?kind=${isPartial?'PARTIAL':'BULK'}&offset=${offset}&limit=${limit}${storeScopeQuery()}&view=daily${revision?'&revision='+encodeURIComponent(revision):''}`,
      empty:()=>'<div class="empty">سفارشی از این نوع ثبت نشده است.</div>'});
  }
  $('#content').onclick=async e=>{
    if(e.target.closest('[data-store-kind-history]')){app.storeRegisteredPending=false;return go('store','registered');}
    const tab=e.target.closest('[data-store-delivery-tab]');if(tab){app.storeDeliveryTab=tab.dataset.storeDeliveryTab==='delivered'?'delivered':'inProgress';app.storePortalTab='delivery';await renderStorePortal();return;}
    const el=e.target.closest('[data-action]'); if(!el)return; const a=el.dataset.action;
    if(a==='store-add-line'){app.storeDraft.push(defaultOrderLine());renderOrderLineArea('store','storeDraft');}
    else if(a==='op-remove-line'&&el.dataset.prefix==='store'){const i=Number(el.dataset.index);if(app.storeDraft.length>1){app.storeDraft.splice(i,1);renderOrderLineArea('store','storeDraft')}}
    else if(a==='op-pick-product'&&el.dataset.prefix==='store'){pickOperationProduct(Number(el.dataset.index),el.dataset.productId,el.dataset.label,el.dataset.quick,'store','storeDraft')}
    else if(a==='store-order-details'){return openStoreOrderDetails(el.dataset.id)}
    else if(a==='store-delivery-details'){return openStoreDeliveryDetails(el.dataset.id,Number(el.dataset.run)||0)}
    else if(a==='edit-store-order'){return openStoreOrderEdit(el.dataset.id)}
    else if(a==='store-confirm-delivery'){return confirmStoreDelivery(el)}
    else if(a==='cancel-store-order'){if(confirm('این سفارش لغو شود؟')){try{await api('/api/store/orders/'+el.dataset.id+'/cancel',{method:'POST',body:JSON.stringify({reason:'لغو توسط فروشگاه'})});toast('سفارش لغو شد.');await renderStorePortal()}catch(err){toast(err.message)}}}
  };
  const purpose=$('#storePurpose');if(purpose){const sync=()=>{const stock=purpose.value==='STOCK',fields=$('[data-store-customer]');fields.hidden=stock;fields.style.display=stock?'none':'';fields.querySelectorAll('input').forEach(x=>{x.required=!stock&&x.name==='name';x.disabled=stock;});};purpose.addEventListener('change',sync);sync();}
  $('#storeOrderForm')?.addEventListener('submit',async e=>{
    e.preventDefault(); const f=Object.fromEntries(new FormData(e.target));
    if(!validateOrderDraftRows(app.storeDraft,'store',e.target))return;
    const items=app.storeDraft.map(x=>({productId:x.productId,requestedQty:orderDraftQuantity(x.requestedQty),requestedUnit:x.requestedUnit,description:String(x.description||'').trim()}));
    if(!items.length)return toast('حداقل یک محصول معتبر وارد کنید.');
    const btn=e.submitter;if(btn)btn.disabled=true;
    try{ await api('/api/store/orders',{method:'POST',body:JSON.stringify({...f,items,storeOrderKind:isPartial?'PARTIAL':'BULK'})}); toast('سفارش ثبت و برای بررسی فروش ارسال شد.'); app.storeRegisteredOffset=0; await go('store','registered'); }catch(err){ if(btn)btn.disabled=false;toast(err.message); }
  });
  app.timer=setInterval(async()=>{try{if(!isDeliveryView){await kindPager?.refresh();return;}const x=(await storeAllOrders()).orders||[];const done=x.flatMap((o)=>st38ViewsOf(o)).filter(v=>v.dispatch&&['DELIVERED','SALES_FINALIZED','CLOSED'].includes(v.dispatch.status)).sort((a,b)=>String(b.dispatch.deliveredAt||'').localeCompare(String(a.dispatch.deliveredAt||'')));const moving=x.filter(o=>o.dispatch&&['ASSIGNED','DRIVER_EXIT_REPORTED','IN_TRANSIT'].includes(o.dispatch.status)).sort((a,b)=>String(b.dispatch.assignedAt||b.updatedAt||'').localeCompare(String(a.dispatch.assignedAt||a.updatedAt||'')));const staged=new Set(x.filter((o)=>{const vs=st38ViewsOf(o);return vs.some(v=>v.dispatch&&['DELIVERED','SALES_FINALIZED','CLOSED','ASSIGNED','DRIVER_EXIT_REPORTED','IN_TRANSIT'].includes(v.dispatch.status))||(o.dispatch&&['ASSIGNED','DRIVER_EXIT_REPORTED','IN_TRANSIT'].includes(o.dispatch.status));}));const incoming=x.filter(o=>!staged.has(o)&&o.status!=='CANCELLED'&&o.approvalStatus!=='CANCELLED').sort((a,b)=>String(b.createdAt||'').localeCompare(String(a.createdAt||'')));const deliveryEl=$('#storeDeliveryRows');if(deliveryEl){const transitViews=x.flatMap(o=>st38ViewsOf(o)).filter(v=>v.dispatch&&['ASSIGNED','DRIVER_EXIT_REPORTED','IN_TRANSIT'].includes(v.dispatch.status));const deliveredNow=x.flatMap(o=>st38ViewsOf(o)).filter(v=>v.dispatch&&['DELIVERED','SALES_FINALIZED','CLOSED'].includes(v.dispatch.status));latestDelivered=deliveredNow;deliveryEl.innerHTML=app.storeDeliveryTab==='delivered'?(stDeliveryTable(searchDelivered(deliveredNow),true)||sdEmpty('check','محموله‌ای تحویل نشده است','پس از ثبت تحویل راننده در این بخش نمایش داده می‌شود.')):(stDeliveryTable(transitViews)||sdEmpty('truck','سفارشی در حال تحویل نیست','سفارش پس از واگذاری به راننده در این بخش قرار می‌گیرد.'));const dtabs=$$('.store-delivery-tabs b');if(dtabs[0])dtabs[0].textContent=qty(transitViews.length);if(dtabs[1])dtabs[1].textContent=qty(deliveredNow.length);}const inEl=$('#storeIncomingList'),movingEl=$('#storeTransitList'),doneEl=$('#storeDeliveredList');if(inEl)inEl.innerHTML=stDeliveryTable(incoming)||sdEmpty('receipt','سفارش ورودی ندارید','سفارش‌های تازه پس از ثبت در این ستون دیده می‌شوند.');if(movingEl)movingEl.innerHTML=stDeliveryTable(moving)||sdEmpty('truck','سفارشی در مسیر نیست','پس از واگذاری سفارش به راننده در این ستون ظاهر می‌شود.');if(doneEl)doneEl.innerHTML=stDeliveryTable(done,true)||sdEmpty('check','سفارشی تحویل نشده است','پس از ثبت تحویل راننده در این ستون نمایش داده می‌شود.');const counts=$$('.st38-store-stage .sd-count strong');if(counts[0])counts[0].textContent=qty(incoming.length);if(counts[1])counts[1].textContent=qty(moving.length);if(counts[2])counts[2].textContent=qty(done.length);}catch{}},3500);
}

/* ================================================================
   قدم ۴ — داشبورد + گزارش‌ها + مدیریت (v38)
   ================================================================ */


async function openStoreAddition(id){
 try{
  const o=(await api('/api/store/orders/'+encodeURIComponent(id))).order;
  app.storeAdditionDraft=[defaultOrderLine()];
  openModal('افزودن محصول به سفارش '+fa(o.orderNo||''),`<form id="storeAdditionForm"><p>کالاهای جدید برای تأیید به فروش و سپس انبار ارسال می‌شوند. ${o.storeOrderKind==='PARTIAL'?'محصول تکراری با واحد یکسان به ردیف موجود اضافه می‌شود؛ واحد متفاوت ردیف مستقل دارد.':'محصول افزوده‌شده ردیف مستقل دارد؛ پس از ارسال سرویس اول، به سرویس دوم می‌رود. پس از پایان کار انبار یا ارسال سرویس دوم، افزودن ممکن نیست.'} وزن‌کشی همه ردیف‌ها به کیلوگرم است.</p><div id="store-addition-lines"></div><button type="button" class="btn btn-secondary" id="storeAdditionAdd">افزودن ردیف</button><div class="modal-actions"><button type="button" class="btn btn-secondary" data-action="close-modal">انصراف</button><button class="btn btn-primary" type="submit">ارسال به فروش</button></div></form>`);
  const paint=()=>{const el=$('#store-addition-lines');if(el){el.innerHTML=renderDraftLinesTable(app.storeAdditionDraft.map((x,i)=>renderProductPickerLine(x,i,'storeaddition')));bindOperationLines('storeaddition','storeAdditionDraft')}};paint();
  $('#storeAdditionAdd').onclick=()=>{app.storeAdditionDraft.push(defaultOrderLine());paint()};
  $('#storeAdditionForm').addEventListener('click',e=>{const p=e.target.closest('[data-action=op-pick-product]');if(p){pickOperationProduct(+p.dataset.index,p.dataset.productId,p.dataset.label,p.dataset.quick,'storeaddition','storeAdditionDraft');return;}const x=e.target.closest('[data-action=op-remove-line]');if(x){app.storeAdditionDraft.splice(+x.dataset.index,1);if(!app.storeAdditionDraft.length)app.storeAdditionDraft.push(defaultOrderLine());paint();}});
  $('#storeAdditionForm').addEventListener('submit',async e=>{e.preventDefault();if(!validateOrderDraftRows(app.storeAdditionDraft,'storeaddition',e.target))return;const lines=app.storeAdditionDraft.map(x=>({productId:x.productId,requestedQty:orderDraftQuantity(x.requestedQty),requestedUnit:x.requestedUnit,description:String(x.description||'').trim()}));const btn=e.submitter;btn.disabled=true;try{await api('/api/store/orders/'+encodeURIComponent(id)+'/addition-requests',{method:'POST',body:JSON.stringify({items:lines})});closeModal();toast('درخواست به فروش ارسال شد.');await renderStorePortal();}catch(err){btn.disabled=false;toast(err.message);}});
 }catch(e){toast(e.message);}
}

// Store-originated weight corrections: independent document receipt, not delivery.
function storeWeightRows(lines,editable=false,comparison=null,proposal=false){
 return `<div class="bt-table-wrap"><table class="bt-table"><thead><tr><th>محصول</th><th>وزن سند (کیلوگرم)</th>${comparison?'<th>وزن پیشنهادی</th>':''}${editable?`<th>وزن ${proposal?'پیشنهادی':'اصلاح‌شده'} (کیلوگرم)</th>`:''}</tr></thead><tbody>${lines.map((line,i)=>`<tr><td>${esc(line.productName||'—')}</td><td>${qty(line.deliveredKg)}</td>${comparison?`<td>${qty(comparison[i]?.deliveredKg)}</td>`:''}${editable?`<td><input required type="text" inputmode="decimal" data-weight-item="${esc(line.itemId)}" value="${esc(String(comparison?.[i]?.deliveredKg??line.deliveredKg))}" aria-label="وزن ${proposal?'پیشنهادی':'اصلاح‌شده'} ${esc(line.productName||'محصول')}"></td>`:''}</tr>`).join('')}</tbody></table></div>`;
}
function storeWeightStatus(status){return ({PENDING_SALES:'در انتظار تأیید فروش',PENDING_WAREHOUSE:'در انتظار اصلاح انبار',PENDING_SALES_FINAL:'در انتظار تأیید نهایی فروش',PENDING_RECEIPT:'در انتظار تأیید دریافت سند اصلاح‌شده',CANCELLED:'درخواست لغو شد',PENDING_MANAGER:'در انتظار بررسی دستی مدیر',MANUAL_REVIEWED:'بررسی دستی مدیر ثبت شد',REJECTED_MANAGER:'رد شده توسط مدیر',SUPERSEDED:'نسخه جدیدتر جایگزین شد',COMPLETED:'اصلاح تکمیل شد',REJECTED_SALES:'رد شده توسط فروش',REJECTED_WAREHOUSE:'رد شده توسط انبار'})[status]||status;}
function storeProductRows(original,proposed){
 return `<div class="bt-table-wrap"><table class="bt-table"><thead><tr><th>محصول ثبت‌شده</th><th>محصول پیشنهادی</th><th>وزن سند (کیلوگرم)</th></tr></thead><tbody>${(original||[]).map((line,i)=>`<tr><td>${esc(line.productName||'—')}</td><td>${esc(proposed?.[i]?.productName||'—')}</td><td>${qty(line.deliveredKg)}</td></tr>`).join('')}</tbody></table></div>`;
}
function storeCorrectionSummary(original,changed,proposal=false,selection=false){
 return `<div class="bt-table-wrap"><table class="bt-table"><thead><tr><th>محصول قبلی</th><th>وزن قبلی</th><th>محصول ${proposal?'پیشنهادی':'اصلاح‌شده'}</th><th>وزن ${proposal?(selection?'فعلی':'پیشنهادی'):'اصلاح‌شده'}</th></tr></thead><tbody>${(original||[]).map((x,i)=>`<tr><td>${esc(x.productName||'—')}</td><td>${qty(x.deliveredKg)}</td><td>${esc(changed?.[i]?.productName||'—')}</td><td>${qty(changed?.[i]?.deliveredKg)}</td></tr>`).join('')}</tbody></table></div>`;
}
// A request names rows, never weights; only checked rows are sent.
function storeSelectionInputs(lines,products){
 return `<div class="bt-table-wrap"><table class="bt-table"><thead><tr><th>انتخاب</th><th>محصول و وزن فعلی</th><th>محصول صحیح (در صورت نیاز)</th></tr></thead><tbody>${lines.map(line=>`<tr data-selection-row="${esc(line.itemId)}"><td><input type="checkbox" data-selection-check aria-label="انتخاب ${esc(line.productName||'محصول')}"></td><td>${esc(line.productName||'—')} · ${qty(line.deliveredKg)} کیلوگرم</td><td><select data-selection-product disabled aria-label="محصول صحیح ${esc(line.productName||'محصول')}">${!products.some(p=>p.id===line.productId)?`<option value="${esc(line.productId)}">${esc(line.productName||'محصول قبلی')}</option>`:''}${products.map(p=>`<option value="${esc(p.id)}" ${p.id===line.productId?'selected':''}>${esc(p.name)}${p.quickCode?' — '+esc(p.quickCode):''}</option>`).join('')}</select></td></tr>`).join('')}</tbody></table></div>`;
}
function bindStoreSelection(form){form.querySelectorAll('[data-selection-row]').forEach(row=>{const check=row.querySelector('[data-selection-check]'),select=row.querySelector('[data-selection-product]');check.addEventListener('change',()=>{select.disabled=!check.checked;});});}
function storeSelectionValues(form){return [...form.querySelectorAll('[data-selection-row]')].filter(row=>row.querySelector('[data-selection-check]').checked).map(row=>({itemId:row.dataset.selectionRow,productId:row.querySelector('[data-selection-product]').value}));}
function storeSelectedWarehouseInputs(r){
 const values=new Map((r.correctedItems||r.proposedItems||[]).map(x=>[x.itemId,x]));
 return `<div class="bt-table-wrap"><table class="bt-table"><thead><tr><th>محصول و وزن قبلی</th><th>محصول درخواستی</th><th>وزن اصلاحی انبار (کیلوگرم)</th></tr></thead><tbody>${r.originalItems.map(line=>{const val=values.get(line.itemId)||line;return `<tr><td>${esc(line.productName||'—')} · ${qty(line.deliveredKg)}</td><td>${esc(val.productName||'—')}</td><td><input required type="text" inputmode="decimal" data-weight-item="${esc(line.itemId)}" value="${esc(String(val.deliveredKg))}" ${Number(line.deliveredKg)===0?'readonly':''} aria-label="وزن اصلاحی ${esc(val.productName||'محصول')}"> <button type="button" class="btn btn-secondary btn-sm" data-selected-weighing ${Number(line.deliveredKg)===0?'disabled':''}>جزئیات وزن‌کشی</button>${Number(line.deliveredKg)===0?'<small>وزن اولیه صفر است؛ وزن‌کشی اولیه از مسیر آماده‌سازی انجام می‌شود.</small>':''}</td></tr>`;}).join('')}</tbody></table></div>`;
}
function bindSelectedWeighings(form,r){
 whBindCorrectionWeighings(form,r.originalItems,r.correctedItems,'[data-weight-item]','[data-selected-weighing]');
}
function selectedWarehouseFormItems(form){return [...form.querySelectorAll('[data-weight-item]')].map(input=>({itemId:input.dataset.weightItem,deliveredKg:input.value,...(whWeighingDrafts.has(input)?{weighings:whWeightPayload(input)}:{})}));}
function storeCorrectionInputs(original,values,products,kind='DOCUMENT',proposal=false,editableItemId=''){
 return `<div class="bt-table-wrap"><table class="bt-table"><thead><tr><th>محصول و وزن فعلی</th><th>محصول ${proposal?'پیشنهادی':'صحیح'}</th><th>وزن ${proposal?'پیشنهادی':'اصلاح‌شده'} (کیلوگرم)</th></tr></thead><tbody>${original.map((line,i)=>{const val=values?.[i]||line;return `<tr data-correction-row="${esc(line.itemId)}"><td>${esc(line.productName||'—')} · ${qty(line.deliveredKg)} کیلوگرم</td><td>${kind==='WEIGHT'?esc(line.productName||'—'):`<select data-correction-product ${editableItemId&&line.itemId!==editableItemId?'disabled title="فقط قلم مشکل‌دار قابل تغییر است"':''} aria-label="محصول ${proposal?'پیشنهادی':'صحیح'} ${esc(line.productName||'محصول')}">${!products.some(p=>p.id===val.productId)?`<option value="${esc(val.productId)}">${esc(val.productName||'محصول قبلی')}</option>`:''}${products.map(p=>`<option value="${esc(p.id)}" ${p.id===val.productId?'selected':''}>${esc(p.name)}${p.quickCode?' — '+esc(p.quickCode):''}</option>`).join('')}</select>`}</td><td>${kind==='PRODUCT'?qty(line.deliveredKg):`<input required type="text" inputmode="decimal" ${editableItemId&&line.itemId!==editableItemId?'readonly title="فقط قلم مشکل‌دار قابل تغییر است"':''} data-weight-item="${esc(line.itemId)}" value="${esc(String(val.deliveredKg))}" aria-label="وزن ${proposal?'پیشنهادی':'اصلاح‌شده'} ${esc(line.productName||'محصول')}">${!proposal&&(!editableItemId||line.itemId===editableItemId)&&Number(line.deliveredKg)>0?'<button type="button" class="btn btn-secondary btn-sm" data-selected-weighing>جزئیات وزن‌کشی</button>':''}`}</td></tr>`;}).join('')}</tbody></table></div>`;
}
function storeCorrectionFormItems(form,kind){return [...form.querySelectorAll('[data-correction-row]')].map(row=>({itemId:row.dataset.correctionRow,...(kind!=='WEIGHT'?{productId:row.querySelector('[data-correction-product]').value}:{}),...(kind!=='PRODUCT'?{deliveredKg:row.querySelector('[data-weight-item]').value}:{})}));}
function storeItemDecisionSummary(r){const d=r.itemDecision;if(!d)return '';return `<p class="notice">تصمیم پیشنهادی انبار: ${esc(d.productName||'محصول')} — ${d.action==='MOVE'?'موکول به سرویس دوم':d.action==='COMPLETE'?'تکمیل محصول':'عدم موجودی'} — ${d.scope==='WHOLE'?'کل قلم؛ اگر این محصول در ردیف اصلاحی ثبت شده باشد وزن همان ردیف در سند اصلاحی صفر می‌شود':'مانده قلم'}؛ سابقه تحویل قبلی حفظ می‌شود.</p>`;}
function storeItemDecisionInputs(r){
 const targets=r.decisionTargets||[];if(!(r.editableItemId||r.selectionVersion===1)||!targets.length)return '';
 const old=r.itemDecision||{};
 return `<fieldset><legend>تعیین تکلیف محصول سفارش</legend><p>اختیاری؛ تصمیم پس از تأیید فروش اعمال می‌شود. اگر سفارش نهایی یا سند سرویس دوم صادر شده باشد برای بررسی دستی مدیر ارجاع می‌شود.</p><label>عملیات <select name="itemAction"><option value="">بدون تغییر وضعیت</option><option value="MOVE" ${old.action==='MOVE'?'selected':''}>موکول به سرویس دوم</option><option value="OUT_OF_STOCK" ${old.action==='OUT_OF_STOCK'?'selected':''}>عدم موجودی</option><option value="COMPLETE" ${old.action==='COMPLETE'?'selected':''}>تکمیل محصول</option></select></label><label>محصول سفارش <select name="itemTarget">${targets.map(t=>`<option value="${esc(t.itemId)}" ${(old.itemId||r.editableItemId||r.selectedItemIds?.[0])===t.itemId?'selected':''}>${esc(t.productName)} — درخواست ${qty(t.requestedQty)} ${esc(t.requestedUnit||'')}</option>`).join('')}</select></label><label>محدوده <select name="itemScope"><option value="REMAINDER" ${old.scope!=='WHOLE'?'selected':''}>فقط مانده سفارش</option><option value="WHOLE" ${old.scope==='WHOLE'?'selected':''}>کل قلم ثبت‌شده اشتباه است</option></select></label></fieldset>`;
}
function storeWeightSalesPanel(requests,error){
 if(error)return '<section class="sd-panel"><p role="alert">دریافت درخواست‌های اصلاح سند ناموفق بود؛ صفحه را به‌روزرسانی کنید.</p></section>';
 if(!requests.length)return '';
 return `<section class="sd-panel"><h3>درخواست‌های اصلاح سند سرویس فروشگاه</h3><p>درخواست اصلاح به انبار می‌رود؛ سند اصلاحی انبار پیش از ارسال به فروشگاه دوباره تأیید می‌شود.</p>${requests.map(r=>{const final=r.status==='PENDING_SALES_FINAL',manager=r.status==='PENDING_MANAGER';return `<article><b>${esc(r.storeName)} — سفارش ${esc(fa(r.orderNo||'—'))}، سرویس ${fa(r.run)}</b><p><b>${manager?'در انتظار بررسی دستی مدیر':final?'تأیید نهایی سند اصلاح‌شده انبار':r.requestedByRole&&r.requestedByRole!=='store'?'بررسی درخواست کارکنان':'بررسی درخواست فروشگاه'}</b> — علت: ${esc(r.reason)}</p>${r.financialReviewRequired?'<p class="notice">سابقه مبلغ یا روش پرداخت غیرمنتظره برای این سرویس وجود دارد؛ بدون تغییر آن، بررسی دستی مدیر لازم است.</p>':''}${manager?`<p class="notice">${esc(r.managerReviewReason)} هیچ سند یا وضعیت سفارشی خودکار تغییر نکرده است.</p>`:''}${storeItemDecisionSummary(r)}${storeCorrectionSummary(r.originalItems,(final||manager)?r.correctedItems:r.proposedItems,!final&&!manager,r.selectionVersion===1)}<div class="store-correction-actions">${manager?(normalizeRole(app.user?.roleCode)==='admin'?`<button type="button" class="btn btn-primary" data-manager-correction="REVIEWED" data-id="${esc(r.orderId)}" data-request="${esc(r.id)}">ثبت بررسی دستی مدیر</button><button type="button" class="btn btn-secondary" data-manager-correction="REJECT" data-id="${esc(r.orderId)}" data-request="${esc(r.id)}">رد درخواست</button>`:''):`<button type="button" class="btn btn-primary" data-weight-review="APPROVE" data-phase="${final?'final':'initial'}" data-id="${esc(r.orderId)}" data-request="${esc(r.id)}">${final?'تأیید و ارسال سند به فروشگاه':'تأیید و ارجاع به انبار'}</button><button type="button" class="btn btn-secondary" data-weight-review="REJECT" data-phase="${final?'final':'initial'}" data-id="${esc(r.orderId)}" data-request="${esc(r.id)}">${final?'بازگشت به انبار':'رد درخواست'}</button>${final?`<button type="button" class="btn btn-secondary" data-weight-cancel data-id="${esc(r.orderId)}" data-request="${esc(r.id)}">لغو درخواست</button>`:''}`}</div></article>`;}).join('')}</section>`;
}
function storeWeightWarehousePanel(requests){
 if(!requests.length)return '';
 return `<section class="sd-panel"><h3>درخواست‌های اصلاح سند سرویس فروشگاه</h3>${requests.map(r=>`<article><b>${esc(r.storeName)} — سفارش ${esc(fa(r.orderNo||'—'))}، سرویس ${fa(r.run)}</b><p>علت: ${esc(r.reason)}</p>${r.salesReturnReason?`<p>علت بازگشت فروش: ${esc(r.salesReturnReason)}</p>`:''}${r.selectionVersion!==1?'<p class="notice">درخواست قدیمی است و انتخاب ردیف جداگانه ندارد؛ طبق گردش ثبت‌شده بررسی می‌شود.</p>':''}${storeCorrectionSummary(r.originalItems,r.correctedItems||r.proposedItems,!r.correctedItems,r.selectionVersion===1)}<button type="button" class="btn btn-primary" data-weight-warehouse data-id="${esc(r.orderId)}" data-request="${esc(r.id)}">بررسی و اصلاح سند</button></article>`).join('')}</section>`;
}
function weightFormItems(form){return [...form.querySelectorAll('[data-weight-item]')].map(el=>({itemId:el.dataset.weightItem,deliveredKg:el.value}));}
async function openStaffStoreWeightRequest(id,run){
 try{
  if(normalizeRole(app.user?.roleCode)==='warehouse')return toast('درخواست اصلاح از طریق فروش یا فروشگاه ثبت می‌شود.');
  const url=`/api/sales/store-document-selection/${encodeURIComponent(id)}/${run}`,data=await api(url),doc=data.document;
  if(data.pending)return toast('برای این سرویس درخواست اصلاح باز وجود دارد.');
  openModal('ویرایش سرویس فروشگاه',`<p>سفارش ${esc(fa(doc.orderNo||'—'))}، سرویس ${fa(run)}. یک یا چند ردیف را انتخاب و در صورت نیاز محصول صحیح را مشخص کنید. وزن فقط توسط انبار تعیین می‌شود. ${data.beforeHandover?'پس از تأیید نهایی، تغییر فقط در همین سرویس اعمال می‌شود.':'سند و سابقه تحویل قبلی محفوظ می‌مانند.'}</p><form id="staffStoreWeightRequest">${storeSelectionInputs(doc.lines,data.products||[])}<label>دلیل اصلاح <textarea name="reason" maxlength="300" required></textarea></label><div class="modal-actions"><button type="button" class="btn btn-secondary" data-action="close-modal">بستن</button><button type="submit" class="btn btn-primary">ارسال به انبار</button></div></form>`);
  const form=$('#staffStoreWeightRequest');bindStoreSelection(form);form.onsubmit=async e=>{e.preventDefault();const selection=storeSelectionValues(form);if(!selection.length)return toast('حداقل یک محصول را انتخاب کنید.');const button=form.querySelector('[type=submit]');button.disabled=true;try{await api(url,{method:'POST',body:JSON.stringify({revision:data.revision,expectedItems:doc.lines,selection,reason:form.elements.reason.value})});closeModal();toast('درخواست اصلاح به انبار ارجاع شد.');await refreshIndicators();if(app.page==='sales'){await fetchSalesCache(true);await renderSales('stores');}}catch(err){button.disabled=false;toast(err.message);}};
 }catch(err){toast(err.message);}
}
async function openStoreDocumentCorrection(id,run){
 try{
  const url=`/api/store/orders/${encodeURIComponent(id)}/document-correction-requests/${run}`,data=await api(url),doc=data.document,requests=data.requests||[],active=requests.slice().reverse().find(r=>['PENDING_SALES','PENDING_WAREHOUSE','PENDING_SALES_FINAL','PENDING_MANAGER'].includes(r.status)),waitingReceipt=requests.slice().reverse().find(r=>r.status==='PENDING_RECEIPT');
  const history=requests.length?`<h3>سوابق درخواست‌ها</h3>${requests.slice().reverse().map(r=>`<section><p>${esc(formatDateTime24(r.requestedAt))} — ${esc(storeWeightStatus(r.status))} — ${esc(r.reason)}${r.warehouseRejectionReason?` — علت رد انبار: ${esc(r.warehouseRejectionReason)}`:''}${r.salesReturnReason?` — علت بازگشت فروش: ${esc(r.salesReturnReason)}`:''}${r.cancelReason?` — علت لغو: ${esc(r.cancelReason)}`:''}</p>${storeItemDecisionSummary(r)}${storeCorrectionSummary(r.originalItems,r.correctedItems||r.proposedItems,!r.correctedItems,r.selectionVersion===1)}${r.receiptConfirmedAt?`<p>تأیید دریافت سند: ${esc(formatDateTime24(r.receiptConfirmedAt))}</p>`:''}</section>`).join('')}`:'';
  const receipt=waitingReceipt?`<h3>سند اصلاح‌شده تأییدشده توسط فروش</h3>${storeCorrectionSummary(waitingReceipt.originalItems,waitingReceipt.correctedItems)}${data.delivered?`<button type="button" class="btn btn-primary" data-weight-receipt data-id="${esc(id)}" data-request="${esc(waitingReceipt.id)}">تأیید دریافت سند اصلاح‌شده</button>`:'<p class="notice">ابتدا دریافت واقعی همین محموله را ثبت کنید؛ سپس دریافت سند اصلاح‌شده را تأیید کنید.</p>'}`:'';
  const form=data.pending?'<p class="notice">برای این سرویس درخواست اصلاح باز وجود دارد؛ پس از تعیین تکلیف می‌توانید درخواست دیگری ثبت کنید.</p>':`<form id="storeDocumentRequest"><p>یک یا چند ردیف را انتخاب کنید؛ در صورت نیاز محصول صحیح را مشخص کنید. وزن را فقط انبار تعیین می‌کند. درخواست ابتدا به فروش و انبار و سپس برای تأیید نهایی به فروش می‌رود؛ سند و سابقه تحویل قبلی تغییر نمی‌کنند.</p>${storeSelectionInputs(doc.lines,data.products||[])}<label>دلیل اصلاح <textarea name="reason" maxlength="300" required></textarea></label><div class="modal-actions bt-standard-actions"><button type="submit" class="btn btn-primary">ارسال درخواست به فروش</button><button type="button" class="btn btn-secondary" data-action="close-modal">بستن</button></div></form>`;
  openModal('ویرایش و پیگیری سند محموله',`<p>${data.beforeHandover?'ویرایش پیش از تحویل به راننده':'سند '+esc(fa(doc.warehouseDocumentNo||'—'))} — سرویس ${fa(run)}. تأیید فروش برای تغییر محصول طبق مهلت سند انجام می‌شود؛ پس از پایان مهلت، تأیید مدیر لازم است.</p>${active?`<p><b>${esc(storeWeightStatus(active.status))}</b></p>`:waitingReceipt?`<p><b>${esc(storeWeightStatus(waitingReceipt.status))}</b></p>`:''}${history}${receipt}${form}${doc.correctedDocument?`<p><button type="button" class="btn btn-secondary" data-weight-print data-id="${esc(id)}" data-run="${run}">چاپ سند اصلاح‌شده</button></p>`:''}`);
  const f=$('#storeDocumentRequest');if(f){bindStoreSelection(f);f.onsubmit=async e=>{e.preventDefault();const selection=storeSelectionValues(f);if(!selection.length)return toast('حداقل یک محصول را انتخاب کنید.');const button=f.querySelector('[type=submit]');button.disabled=true;try{await api(`/api/store/orders/${encodeURIComponent(id)}/document-selection/${run}`,{method:'POST',body:JSON.stringify({revision:data.revision,expectedItems:doc.lines,selection,reason:f.elements.reason.value})});toast('درخواست اصلاح سند به فروش ارسال شد.');await openStoreDocumentCorrection(id,run);}catch(err){button.disabled=false;toast(err.message);}};}
  return true;
 }catch(err){toast(err.message);return false;}
}
async function openStoreWeightCorrection(id,run){return openStoreDocumentCorrection(id,run);}
async function openStoreProductRequest(id,run){return openStoreDocumentCorrection(id,run);}
// The original sheet is mounted in a correction form. Its buttons only edit
// this form; no operational store-run endpoint is called until sales approves.
function storeBindCorrectionSheet(form,order,r){
 const host=form.querySelector('[data-correction-sheet]');
 sr38Sheet(order,{body:host,editableItemId:r.editableItemId});
 const old=(r.correctedItems||[]).find(x=>x.itemId===r.editableItemId),original=(r.originalItems||[]).find(x=>x.itemId===r.editableItemId);
 let weighingDraft=old&&Array.isArray(old.weighings)&&JSON.stringify(old.weighings)!==JSON.stringify(original?.weighings)?old.weighings:null;
 const targetWeight=[...form.querySelectorAll('[data-weight-item]')].find(x=>x.dataset.weightItem===r.editableItemId);
 targetWeight.addEventListener('input',()=>{weighingDraft=null;});
 const syncScope=()=>{const complete=form.elements.itemAction.value==='COMPLETE',whole=form.elements.itemScope.querySelector('option[value=WHOLE]');whole.disabled=complete;if(complete)form.elements.itemScope.value='REMAINDER';};
 form.elements.itemAction.addEventListener('change',syncScope);syncScope();
 host.addEventListener('click',ev=>{
  const button=ev.target.closest('[data-draft-action]');if(!button||button.disabled)return;
  const action=button.dataset.draftAction,row=button.closest('tr'),input=row.querySelector('[data-sr38-weight]');
  if(action==='details'){
   const modal=$('#modal'),children=[...modal.childNodes];children.forEach(x=>x.remove());
   const restore=()=>{modal.removeEventListener('click',cancel,true);modal.replaceChildren(...children);modal.classList.add('open');};
   const cancel=e=>{if(e.target.closest('[data-action=close-modal]')){e.preventDefault();e.stopImmediatePropagation();closeModal();restore();}};
   modal.addEventListener('click',cancel,true);whOpenWeighing(input,restore);return;
  }
  if(action==='weight'){
   const raw=String(input.value||'').trim(),kg=whWeightNet(input);
   if(!raw||!Number.isFinite(kg)||kg<0||kg>100000||Math.abs(kg*1000-Math.round(kg*1000))>1e-7)return toast('وزن معتبر با حداکثر سه رقم اعشار وارد کنید.');
   if(kg===0){if(!confirm('وزن صفر است؛ انتقال مانده این قلم به سرویس دوم در پیش‌نویس ثبت شود؟'))return;form.elements.itemTarget.value=input.dataset.sr38Weight;form.elements.itemAction.value='MOVE';form.elements.itemScope.value='REMAINDER';syncScope();input.value='';toast('انتقال در پیش‌نویس انتخاب شد؛ هنوز اجرایی نشده است.');return;}
   targetWeight.value=String(kg);weighingDraft=whWeightPayload(input);input.value='';input.readOnly=false;whWeighingDrafts.delete(input);
   toast('وزن در پیش‌نویس اصلاح ثبت شد؛ هنوز سند یا تحویل تغییر نکرده است.');return;
  }
  const target=form.elements.itemTarget,option=[...target.options].find(x=>x.value===button.dataset.item);
  if(!option)return toast('این محصول دیگر در فهرست سفارش نیست؛ درخواست را دوباره باز کنید.');
  target.value=button.dataset.item;form.elements.itemAction.value=({move:'MOVE',complete:'COMPLETE',oos:'OUT_OF_STOCK'})[action];
  syncScope();
  toast('تصمیم در پیش‌نویس انتخاب شد؛ محدوده را بررسی و برای تأیید فروش ارسال کنید.');
 });
 return ()=>weighingDraft;
}
document.addEventListener('click',async e=>{
 const b=e.target.closest('[data-store-product-request],[data-store-weight-open],[data-weight-receipt],[data-weight-review],[data-weight-warehouse],[data-weight-print],[data-weight-cancel],[data-staff-weight-open],[data-manager-correction]');if(!b)return;
 if(b.hasAttribute('data-staff-weight-open'))return openStaffStoreWeightRequest(b.dataset.id,Number(b.dataset.run));
 if(b.hasAttribute('data-store-product-request'))return openStoreProductRequest(b.dataset.id,Number(b.dataset.run));
 if(b.hasAttribute('data-store-weight-open'))return openStoreWeightCorrection(b.dataset.id,Number(b.dataset.run));
 if(b.hasAttribute('data-weight-print')){try{const {document:doc}=await api(`/api/store/orders/${encodeURIComponent(b.dataset.id)}/weight-corrections/${Number(b.dataset.run)}`);whChooseGeneralPrint(options=>whPrintDocument(doc,Number(b.dataset.run),undefined,options));}catch(err){toast(err.message);}return;}
 if(b.hasAttribute('data-weight-receipt')){if(!confirm('دریافت سند اصلاح‌شده را تأیید می‌کنید؟ این تأیید مستقل از تحویل فیزیکی قبلی است.'))return;b.disabled=true;try{await api(`/api/store/orders/${encodeURIComponent(b.dataset.id)}/weight-corrections/${encodeURIComponent(b.dataset.request)}/receipt`,{method:'POST',body:JSON.stringify({confirmed:true})});closeModal();toast('دریافت سند اصلاح‌شده تأیید شد.');await renderStorePortal();}catch(err){b.disabled=false;toast(err.message);}return;}
 if(b.hasAttribute('data-manager-correction')){const decision=b.dataset.managerCorrection,reason=prompt(decision==='REVIEWED'?'نتیجه بررسی دستی را وارد کنید. ثبت بررسی، سفارش و سند را خودکار تغییر نمی‌دهد.':'علت رد درخواست را وارد کنید:');if(!reason?.trim())return;b.disabled=true;try{await api(`/api/admin/store-correction-manager-review/${encodeURIComponent(b.dataset.id)}/${encodeURIComponent(b.dataset.request)}`,{method:'POST',body:JSON.stringify({decision,reason:reason.trim()})});toast('بررسی مدیر ثبت شد؛ هیچ سندی خودکار تغییر نکرد.');await fetchSalesCache(true);await renderSales('stores');}catch(err){b.disabled=false;toast(err.message);}return;}
 if(b.hasAttribute('data-weight-cancel')){const reason=prompt('علت لغو درخواست را وارد کنید؛ سند و تحویل قبلی تغییر نمی‌کنند.');if(!reason?.trim()||!confirm('درخواست اصلاح لغو شود؟'))return;b.disabled=true;try{await api(`/api/sales/store-weight-corrections/${encodeURIComponent(b.dataset.id)}/${encodeURIComponent(b.dataset.request)}/cancel`,{method:'POST',body:JSON.stringify({reason:reason.trim()})});toast('درخواست لغو شد؛ در صورت نیاز درخواست تازه ثبت کنید.');if(app.salesCache)app.salesCache.fetchedAt=0;await fetchSalesCache(true);await renderSales('stores');}catch(err){b.disabled=false;toast(err.message);}return;}
 if(b.hasAttribute('data-weight-review')){const isFinal=b.dataset.phase==='final',decision=b.dataset.weightReview;let reason='';if(isFinal&&decision==='REJECT'){reason=prompt('دلیل بازگشت سند به انبار را وارد کنید:');if(!reason?.trim())return;}if(!confirm(decision==='APPROVE'?(isFinal?'سند اصلاح‌شده تأیید و برای فروشگاه ارسال شود؟':'درخواست برای اصلاح به انبار ارجاع شود؟'):(isFinal?'سند برای اصلاح دوباره به انبار برگردد؟':'درخواست رد شود؟')))return;b.disabled=true;try{const result=await api(`/api/sales/store-weight-corrections/${encodeURIComponent(b.dataset.id)}/${encodeURIComponent(b.dataset.request)}`,{method:'POST',body:JSON.stringify({decision,...(reason?{reason:reason.trim()}:{})})});toast(result.request?.status==='PENDING_MANAGER'?'درخواست برای بررسی دستی مدیر ثبت شد؛ هیچ سندی تغییر نکرد.':result.request?.financialReviewRequired?'نتیجه ثبت شد؛ سابقه مبلغ یا روش پرداخت غیرمنتظره نیاز به بررسی دستی مدیر دارد.':'نتیجه بررسی ثبت شد.');if(app.salesCache)app.salesCache.fetchedAt=0;await fetchSalesCache(true);await renderSales('stores');}catch(err){b.disabled=false;toast(err.message);}return;}
 if(b.hasAttribute('data-weight-warehouse')){
  try{const {requests}=await api('/api/warehouse/store-weight-corrections');const r=requests.find(x=>x.id===b.dataset.request&&x.orderId===b.dataset.id);if(!r)return toast('درخواست دیگر در صف نیست.');
   const products=(r.kind==='PRODUCT'||r.kind==='DOCUMENT')?(await api('/api/products')).products||[]:[],kind=r.editableItemId?'DOCUMENT':r.kind==='PRODUCT'?'PRODUCT':r.kind==='DOCUMENT'?'DOCUMENT':'WEIGHT';
   const useSheet=!!(r.selectionVersion!==1&&r.editableItemId&&r.decisionTargets?.length),order=useSheet?(await api('/api/orders/'+encodeURIComponent(r.orderId))).order:null;
   openModal('بررسی و اصلاح سند فروشگاه',`<p>سفارش ${esc(fa(r.orderNo||'—'))}، سرویس ${fa(r.run)} — علت: ${esc(r.reason)}</p><p>${kind==='PRODUCT'?'در این درخواست فقط محصول اصلاح می‌شود و وزن سند ثابت می‌ماند.':'وزن پیشنهادی الزام‌آور نیست؛ انبار وزن اصلاحی را تعیین و ثبت می‌کند.'} ${r.beforeHandover?(r.selectionVersion===1?'پس از تأیید نهایی فروش، وزن جاری همین سرویس اصلاح می‌شود.':'پس از ثبت، وزن جاری سرویس اصلاح می‌شود.'):r.requestedByRole&&!r.storeReviewFlow?'پس از ثبت، سند اصلاح‌شده برای دریافت فروشگاه آماده می‌شود.':'پس از ثبت، سند برای تأیید نهایی به فروش می‌رود.'} سند و سابقه تحویل قبلی حفظ می‌شوند.</p>${r.salesReturnReason?`<p>علت بازگشت فروش: ${esc(r.salesReturnReason)}</p>`:''}<form id="warehouseWeightCorrection">${r.selectionVersion===1?storeSelectedWarehouseInputs(r):storeCorrectionInputs(r.originalItems,r.correctedItems||r.proposedItems,products,kind,false,r.editableItemId||'')}${useSheet?'<div data-correction-sheet></div>':''}${storeItemDecisionInputs(r)}<div class="modal-actions bt-standard-actions"><button type="submit" class="btn btn-primary">${r.beforeHandover&&r.selectionVersion!==1?'ثبت اصلاح وزن پیش از تحویل':r.requestedByRole&&!r.storeReviewFlow?'ثبت اصلاح سند':'ثبت اصلاح و ارسال به فروش'}</button><button type="button" class="btn btn-secondary" data-weight-reject-warehouse>رد درخواست</button></div></form>`);
   const f=$('#warehouseWeightCorrection'),getWeighings=order?storeBindCorrectionSheet(f,order,r):()=>null;bindSelectedWeighings(f,r);if(r.selectionVersion===1&&f.elements.itemAction){const sync=()=>{const whole=f.elements.itemScope.querySelector('option[value=WHOLE]');whole.disabled=f.elements.itemAction.value==='COMPLETE';if(whole.disabled)f.elements.itemScope.value='REMAINDER';};f.elements.itemAction.addEventListener('change',sync);sync();}f.querySelector('[data-weight-reject-warehouse]').onclick=async ev=>{const reason=prompt('علت رد درخواست توسط انبار را وارد کنید:');if(!reason?.trim())return;ev.currentTarget.disabled=true;try{await api(`/api/warehouse/store-weight-corrections/${encodeURIComponent(r.orderId)}/${encodeURIComponent(r.id)}/reject`,{method:'POST',body:JSON.stringify({reason:reason.trim()})});closeModal();toast('درخواست رد و نتیجه به فروشگاه اعلام شد.');await whDocumentEditsPaint($('#wh38Body'));}catch(err){ev.currentTarget.disabled=false;toast(err.message);}};f.onsubmit=async ev=>{ev.preventDefault();if([...f.querySelectorAll('[data-correction-sheet] [data-sr38-weight]')].some(x=>x.value.trim()))return toast('ابتدا وزن واردشده را ذخیره یا پاک کنید.');const btn=f.querySelector('[type=submit]');btn.disabled=true;try{await api(`/api/warehouse/store-weight-corrections/${encodeURIComponent(r.orderId)}/${encodeURIComponent(r.id)}`,{method:'POST',body:JSON.stringify({items:r.selectionVersion===1?selectedWarehouseFormItems(f):storeCorrectionFormItems(f,kind).map(x=>{const input=[...f.querySelectorAll('[data-weight-item]')].find(el=>el.dataset.weightItem===x.itemId);return x.itemId===r.editableItemId&&getWeighings()?{...x,weighings:getWeighings()}:input&&whWeighingDrafts.has(input)?{...x,weighings:whWeightPayload(input)}:x;}),...(useSheet?(()=>{const {productName,...expectedEditable}=(r.decisionTargets||[]).find(t=>t.itemId===r.editableItemId);return {expectedEditable};})():{}),...(f.elements.itemAction?.value?(()=>{const {productName,...expectedTarget}=(r.decisionTargets||[]).find(t=>t.itemId===f.elements.itemTarget.value);return {itemDecision:{itemId:expectedTarget.itemId,action:f.elements.itemAction.value,scope:f.elements.itemScope.value},expectedTarget};})():{})})});closeModal();toast(r.beforeHandover&&r.selectionVersion!==1?'وزن سرویس پیش از تحویل اصلاح شد.':r.requestedByRole&&!r.storeReviewFlow?'اصلاح انبار ثبت شد.':'اصلاح ثبت و برای بررسی نهایی به فروش ارسال شد.');await whDocumentEditsPaint($('#wh38Body'));}catch(err){btn.disabled=false;toast(err.message);}};
  }catch(err){toast(err.message);}
 }
});
function mg38Kpi(label,value,hint,ico,tone,text=false,key=''){
  return `<article class="mg38-kpi t-${tone}"><span class="mg38-accent" aria-hidden="true"></span><span class="mg38-ico">${icon(ico,20)}</span><div class="mg38-copy"><span class="mg38-lbl">${esc(label)}</span><b class="mg38-val" data-admin-dash-count="${esc(key)}">${text?value:qty(value)}</b><small>${esc(hint)}</small></div></article>`;
}

/* ---------------- داشبورد ---------------- */
async function renderDashboard(){
  if(app.timer){clearInterval(app.timer);app.timer=null}
  const d=await api('/api/dashboard'); if(app.page!=='dashboard')return; const c=d.counts||{};
  $('#content').innerHTML=`<div style="display:grid;gap:16px">
    <div class="db38-hero">
      <div class="db38-hero-right"><span class="db38-logo db38-logo-img"><img src="/logo.png" alt="بابل طیور"></span><div><h2>مرکز کنترل عملیات</h2><p>نمای لحظه‌ای از ورود مشتری، فروش، انبار، تسویه و خروج؛ با تمرکز روی اقدام بعدی هر واحد.</p></div></div>
      <div class="db38-hero-left">
        <span class="db38-live"><i></i> نمای زندهٔ سامانه</span>
        <div class="db38-date"><small>امروز</small><b>${esc(todayText())}</b></div>
        <div class="dashboard-hero-actions"><button class="btn btn-primary" data-page="reports">${icon('reports',16)} گزارش مدیریتی</button>
        <button class="btn btn-secondary" data-page="admin">${icon('settings',16)} تنظیمات</button></div>
      </div>
    </div>
    <div class="mg38-kpis">
      ${mg38Kpi('ورودی امروز',c.visitsToday||0,'مراجعه ثبت‌شده در نگهبانی','gate','red',false,'visitsToday')}
      ${mg38Kpi('منتظر فروش',c.waitingSales||0,'مشتری آماده ثبت سفارش','sales','blue',false,'waitingSales')}
      ${mg38Kpi('در صف انبار',c.pendingWarehouse||0,'سفارش آماده اقدام انبار','warehouse','orange',false,'pendingWarehouse')}
      ${mg38Kpi('آماده خروج',c.readyExit||0,'فاکتور نهایی و آماده کنترل','check','green',false,'readyExit')}
      ${mg38Kpi('برنامه آینده',c.remoteScheduled||0,'سفارش‌های زمان‌بندی‌شده','calendar','purple',false,'remoteScheduled')}
    </div>
    <section class="dbc-section" id="dbCharts" aria-label="تحلیل محصولات">${dbcShell()}</section>
    <section class="trend-section" id="dashboardTrends" aria-label="تحلیل روند فروش و سفارشات">${trendShell()}</section>
    <div class="db38-grid db38-grid-single">
      <section class="sd-panel">
        <div class="sd-head"><div class="sd-head-main"><span class="sd-head-ico" style="background:var(--blue-bg);color:var(--blue)">${icon('receipt',19)}</span><div><h2>آخرین فعالیت‌ها</h2><p>تازه‌ترین سفارش‌های ثبت‌شده در سامانه.</p></div></div><button class="btn btn-ghost btn-sm" data-page="reports">مشاهده همه ${icon('arrow',13)}</button></div>
        <div class="sd-pad"><div class="db38-activity">${(d.recent||[]).slice(0,7).map(o=>`<div class="db38-act"><span class="db38-aico">${icon(o.orderType==='REMOTE'||o.orderType==='STORE'?'calendar':'receipt',16)}</span><div><b>${esc(storeAwareOrderName(o))}</b><small>${orderKindLabel(o)} ${badge(o.status)}</small></div><time title="تاریخ ثبت سفارش: ${esc(formatDateTime24(o.createdAt))}">${o.scheduledBusinessDay?esc(dateLabel(o.scheduledBusinessDay)):'تعیین نشده'}</time></div>`).join('')||sdEmpty('receipt','فعالیتی ثبت نشده است','با ثبت اولین مراجعه یا سفارش، رویدادها در اینجا دیده می‌شوند.')}</div></div>
      </section>
    </div>
  </div>`;
  dbcLoad();
  trendInit();
  const host=$('#content');
  app.timer=setInterval(async()=>{
    if(app.page!=='dashboard'||$('#content')!==host||!host.querySelector('[data-admin-dash-count]'))return;
    if(host.dataset.adminDashBusy==='1')return;host.dataset.adminDashBusy='1';
    try{const data=await api('/api/dashboard');if(app.page!=='dashboard'||$('#content')!==host)return;host.querySelectorAll('[data-admin-dash-count]').forEach(el=>{const value=data.counts?.[el.dataset.adminDashCount];if(value!=null&&Number.isFinite(Number(value)))el.textContent=qty(value);});}catch{}finally{delete host.dataset.adminDashBusy;}
  },6000);
}

/* ---------------- v37.3.18 — نمودارهای داشبورد به تفکیک محصول ----------------
   جایگزین بخش «جریان عملیات». سه نمودار میله‌ای افقی (بدون کتابخانهٔ بیرونی، کاملاً آفلاین):
   ۱) فروش (مبلغ خالص فاکتورهای تسویه‌شده)  ۲) سفارش‌ها (تعداد سفارش)  ۳) تحویل انبار (کیلوگرم) */
app.dbc = app.dbc || { days:30, seq:0 };
const DBC_TOP = 7;
function dbcMoney(v){ return new Intl.NumberFormat('fa-IR',{maximumFractionDigits:10}).format(Number(v||0)); }

function dbcShell(){
  const ranges=[[1,'امروز'],[7,'۷ روز'],[30,'۳۰ روز'],[90,'۹۰ روز']];
  return `<div class="dbc-head"><div class="sd-head-main"><span class="sd-head-ico">${icon('reports',19)}</span><div><h2>تحلیل محصولات</h2><p id="dbcRangeText">آمار فروش، سفارش‌ها و تحویل انبار به تفکیک محصول</p></div></div>
    <div class="dbc-ranges" role="group" aria-label="بازهٔ زمانی نمودارها">${ranges.map(([d,l])=>`<button type="button" class="dbc-range ${app.dbc.days===d?'active':''}" data-dbc-days="${d}">${l}</button>`).join('')}</div></div>
    <div class="dbc-grid" id="dbcGrid">${['sales','orders','warehouse','settlements'].map(k=>`<article class="dbc-card t-${k} is-loading"><div class="dbc-skel"></div><div class="dbc-skel"></div><div class="dbc-skel"></div></article>`).join('')}</div>`;
}
function dbcBars(rows, valueOf, labelOf, subOf, tone){
  if(!rows.length) return `<div class="dbc-empty">${icon('reports',22)}<b>داده‌ای در این بازه نیست</b><span>بازهٔ بلندتری انتخاب کنید.</span></div>`;
  let list=rows.slice(0,DBC_TOP);
  const rest=rows.slice(DBC_TOP);
  const total=rows.reduce((t,r)=>t+valueOf(r),0)||1;
  if(rest.length){ list=list.concat([{ _other:true, productName:`سایر محصولات (${fa(rest.length)} کالا)`, _v:rest.reduce((t,r)=>t+valueOf(r),0), _rows:rest }]); }
  const max=Math.max(1,...list.map(r=>r._other?r._v:valueOf(r)));
  return `<ol class="dbc-bars">${list.map((r,i)=>{
    const v=r._other?r._v:valueOf(r); const pct=Math.round(v/total*100); const w=Math.max(2,Math.round(v/max*100));
    const tip=r._other?r._rows.map(x=>`${x.productName}: ${labelOf(x)}`).join('\n'):`${r.productName}\n${labelOf(r)}${subOf?` • ${subOf(r)}`:''}`;
    return `<li class="dbc-bar ${r._other?'is-other':''}" title="${esc(tip)}">
      <div class="dbc-bar-top"><span class="dbc-rank">${r._other?'…':fa(i+1)}</span><span class="dbc-name">${esc(r.productName)}</span><b class="dbc-val">${r._other?esc(labelOf({_sum:v})):esc(labelOf(r))}</b></div>
      <div class="dbc-track"><i style="width:${w}%"></i><em>${fa(pct)}٪</em></div>
      ${!r._other&&subOf?`<small class="dbc-sub">${esc(subOf(r))}</small>`:''}
    </li>`; }).join('')}</ol>`;
}
function dbcUnits(u){ return Object.entries(u||{}).filter(([,v])=>v>0).map(([k,v])=>`${qty(v)} ${k}`).join(' + ') || '—'; }
function dbcSettlementsCard(data){
  if(!data)return `<article class="dbc-card t-settlements"><header class="dbc-card-head"><h3>جدول واریزی و تسویه</h3></header><p>اطلاعات روش‌های تسویه در دسترس نیست.</p></article>`;
  const labels=[['CASH','نقدی'],['POS','پوز'],['CARD_TRANSFER','کارت‌به‌کارت'],['CHECK','چک'],['CREDIT','معوق'],['EMPLOYEE_VOUCHER','بن پرسنل'],['GIFT','اهدائی'],['CONSUMPTION','مصرفی']];
  const rows=labels.map(([key,label])=>`<tr><th scope="row">${label}</th><td>${dbcMoney(data.totals?.[key])}</td></tr>`).join('')+(data.other?`<tr><th scope="row">سایر روش‌های ثبت‌شده</th><td>${dbcMoney(data.other)}</td></tr>`:'');
  const warnings=[data.missingMethods?`${qty(data.missingMethods)} فاکتور بدون روش پرداخت ثبت‌شده`:null,data.invalidRows?`${qty(data.invalidRows)} ردیف دارای مبلغ نامعتبر یا نامشخص`:null].filter(Boolean);
  return `<article class="dbc-card t-settlements" aria-label="جدول واریزی و تسویه"><header class="dbc-card-head"><span class="dbc-ico">${icon('receipt',18)}</span><div><h3>جدول واریزی و تسویه</h3><small>روش‌های ثبت‌شده در فاکتورهای بازهٔ انتخابی • ریال</small></div></header><div class="dbc-settlement-table-wrap"><table class="dbc-settlement-table"><thead><tr><th scope="col">روش تسویه</th><th scope="col">مبلغ (ریال)</th></tr></thead><tbody>${rows}</tbody></table></div><p class="dbc-settlement-note">مبالغ، وضعیت فعلی روش‌های ثبت‌شده در فاکتورهای صادرشده در این بازه‌اند، نه گزارش گردش حساب یا واریز بانکی. معوق مبلغ ثبت‌شده در تسویه است، نه مانده بدهی؛ معوق و چک لزوماً وجه وصول‌شده نیستند. اهدائی و مصرفی دریافت وجه نیستند. پیش‌پرداخت و وصول بعدی معوقات در این جدول نیستند.</p>${warnings.length?`<p class="dbc-settlement-warning">${warnings.join('؛ ')}؛ این موارد در مبالغ روش‌ها لحاظ نشده‌اند.</p>`:''}</article>`;
}
function dbcRender(d){
  const S=d.sales, O=d.orders, W=d.warehouse;
  const card=(k,ico,title,metric,totalHtml,totalSub,body)=>`<article class="dbc-card t-${k}" data-dbc-detail="${k}" role="button" tabindex="0" aria-label="نمایش فهرست کامل ${title}">
    <header class="dbc-card-head"><span class="dbc-ico">${icon(ico,18)}</span><div><h3>${title}</h3><small>${metric}</small></div></header>
    <div class="dbc-total"${k==='sales'?` title="${esc(money(S.totalAmount))}"`:''}><b>${totalHtml}</b><span>${totalSub}</span></div>${body}<div class="dbc-open-hint">مشاهدهٔ فهرست کامل محصولات ←</div></article>`;
  const salesLabel=(r)=>r._sum!=null?`${dbcMoney(r._sum)} ریال`:`${dbcMoney(r.amount)} ریال`;
  const ordersLabel=(r)=>r._sum!=null?`${qty(r._sum)} سفارش`:`${qty(r.orders)} سفارش`;
  const whLabel=(r)=>r._sum!=null?`${qty(r._sum)} کیلوگرم`:`${qty(r.kg)} کیلوگرم`;
  $('#dbcGrid').innerHTML=
    card('sales','sales','آمار فروش به تفکیک محصول','مبلغ خالص فاکتورهای تسویه‌شده (پس از کسر مرجوعی)',`${dbcMoney(S.totalAmount)} <em>ریال</em>`,`${qty(S.invoices)} فاکتور • ${qty(S.totalKg)} کیلوگرم`,
      dbcBars(S.rows,r=>r.amount,salesLabel,r=>`${qty(r.kg)} کیلوگرم • ${qty(r.orders)} سفارش`))
    +card('orders','receipt','آمار سفارشات به تفکیک محصول','تعداد سفارش‌های ثبت‌شده‌ای که هر محصول را دارند',`${qty(O.totalOrders)} <em>سفارش</em>`,`${qty(O.totalLines)} ردیف کالا`,
      dbcBars(O.rows,r=>r.orders,ordersLabel,r=>`درخواستی: ${dbcUnits(r.units)}`))
    +card('warehouse','warehouse','تحویل انبار به تفکیک محصول','وزن نهایی ثبت‌شده در انبار',`${qty(W.totalKg)} <em>کیلوگرم</em>`,`${qty(W.orders)} سفارش${W.outOfStock?` • ${qty(W.outOfStock)} قلم ناموجود`:''}`,
      dbcBars(W.rows.filter(r=>r.kg>0||r.outOfStock),r=>r.kg,whLabel,r=>`${qty(r.orders)} سفارش${r.outOfStock?` • ${qty(r.outOfStock)} بار ناموجود`:''}`))
    +dbcSettlementsCard(d.settlements);
  app.dbc.data=d;
  const t=$('#dbcRangeText'); if(t) t.textContent=d.from===d.to?`روز کاری ${dateLabel(d.to).replace(/<[^>]+>/g,'')}`:`از ${dateLabel(d.from).replace(/<[^>]+>/g,'')} تا ${dateLabel(d.to).replace(/<[^>]+>/g,'')}`;
}
function dbcOpenDetail(kind){
  const d=app.dbc.data, section=d?.[kind];
  if(!section || !['sales','orders','warehouse'].includes(kind)) return;
  const titles={sales:'آمار فروش به تفکیک محصول',orders:'آمار سفارشات به تفکیک محصول',warehouse:'تحویل انبار به تفکیک محصول'};
  const range=d.from===d.to?dateLabel(d.to):`${dateLabel(d.from)} تا ${dateLabel(d.to)}`;
  const summary=kind==='sales'?`جمع فروش: ${dbcMoney(section.totalAmount)} ریال • ${qty(section.invoices)} فاکتور • ${qty(section.totalKg)} کیلوگرم`
    :kind==='orders'?`تعداد سفارش‌ها: ${qty(section.totalOrders)} • ردیف کالا: ${qty(section.totalLines)}`
    :`وزن تحویلی: ${qty(section.totalKg)} کیلوگرم • ${qty(section.orders)} سفارش • ${qty(section.outOfStock)} قلم ناموجود`;
  const headers=kind==='sales'?['ردیف','محصول','مبلغ فروش (ریال)','وزن (کیلوگرم)','تعداد سفارش']
    :kind==='orders'?['ردیف','محصول','تعداد سفارش','ردیف کالا','مقدار درخواستی']
    :['ردیف','محصول','وزن تحویلی (کیلوگرم)','تعداد سفارش','ناموجود'];
  const rows=section.rows.map((r,i)=>{
    const values=kind==='sales'?[dbcMoney(r.amount),qty(r.kg),qty(r.orders)]
      :kind==='orders'?[qty(r.orders),qty(r.lines),dbcUnits(r.units)]
      :[qty(r.kg),qty(r.orders),qty(r.outOfStock)];
    return `<tr><td data-label="ردیف">${qty(i+1)}</td><td data-label="محصول">${esc(r.productName||'—')}</td>${values.map((v,j)=>`<td data-label="${esc(headers[j+2])}">${esc(v)}</td>`).join('')}</tr>`;
  }).join('');
  openModal(titles[kind],`<section class="dbc-detail"><p class="dbc-detail-range">بازهٔ روز کاری: ${range}</p><p class="dbc-detail-summary">${esc(summary)} • ${qty(section.rows.length)} محصول</p><div class="bt-table-wrap"><table class="bt-table dbc-detail-table"><caption class="bt-caption">فهرست کامل محصولات ${esc(titles[kind])}</caption><thead><tr>${headers.map(h=>`<th scope="col">${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows||`<tr><td colspan="5">داده‌ای در این بازه نیست.</td></tr>`}</tbody></table></div><div class="modal-actions"><button type="button" class="btn btn-secondary" data-action="close-modal">بستن</button></div></section>`);
}
async function dbcLoad(){
  const host=$('#dbCharts'); if(!host) return;
  if(!host.dataset.bound){ host.dataset.bound='1';
    host.addEventListener('click',e=>{
      const b=e.target.closest('[data-dbc-days]');
      if(b){e.stopPropagation();app.dbc.days=Number(b.dataset.dbcDays);$$('.dbc-range',host).forEach(x=>x.classList.toggle('active',x===b));dbcLoad();return;}
      const card=e.target.closest('[data-dbc-detail]');if(card&&host.contains(card))dbcOpenDetail(card.dataset.dbcDetail);
    });
    host.addEventListener('keydown',e=>{const card=e.target.closest('[data-dbc-detail]');if(card&&e.target===card&&(e.key==='Enter'||e.key===' ')){e.preventDefault();dbcOpenDetail(card.dataset.dbcDetail);}});
  }
  const seq=++app.dbc.seq; app.dbc.data=null;
  const grid=$('#dbcGrid');if(grid)grid.innerHTML=['sales','orders','warehouse','settlements'].map(k=>`<article class="dbc-card t-${k} is-loading"><div class="dbc-skel"></div><div class="dbc-skel"></div><div class="dbc-skel"></div></article>`).join('');
  try{ const d=await api('/api/dashboard/products?days='+app.dbc.days); if(seq!==app.dbc.seq||!$('#dbcGrid')) return; dbcRender(d); }
  catch(err){ if(seq!==app.dbc.seq)return; const g=$('#dbcGrid'); if(g) g.innerHTML=`<div class="empty">خطا در دریافت آمار محصولات: ${esc(err.message)}</div>`; }
}

/* Independent daily comparison. Both lines use the same relative-day axis. */
function trendShell(){return `<div class="trend-heading"><div><h2>تحلیل روند فروش و سفارشات</h2><p>مقایسهٔ روزبه‌روز دو دوره هم‌طول</p></div></div>
 <form class="trend-controls" data-trend-form><label>طول هر دوره<select name="days"><option value="7">۷ روز</option><option value="30" selected>۳۰ روز</option><option value="90">۹۰ روز</option></select></label><label>شروع دوره اول (شمسی)<input type="text" class="jalali-date-input" data-target="from" inputmode="numeric" placeholder="۱۴۰۵/۰۱/۰۱" required><input type="hidden" name="from"></label><label>شروع دوره دوم (شمسی)<input type="text" class="jalali-date-input" data-target="compareFrom" inputmode="numeric" placeholder="۱۴۰۵/۰۱/۰۱" required><input type="hidden" name="compareFrom"></label><button type="submit" class="btn btn-primary btn-sm">مقایسه دوره‌ها</button><button type="button" class="btn btn-secondary btn-sm" data-trend-default>دوره جاری و دوره قبل</button></form>
 <p class="trend-note">با تغییر طول دوره و انتخاب «دوره جاری و دوره قبل»، دوره‌های پیش‌فرض همان طول نمایش داده می‌شوند. برای انتخاب دلخواه، تاریخ شروع هر دو دوره را وارد و مقایسه کنید. پایان هر دوره نباید از روز کاری جاری جلوتر باشد.</p><p class="trend-status" data-trend-status role="status">در حال دریافت تحلیل…</p><div data-trend-body></div>`}
function trendRange(p){return `${dateLabel(p.from)} تا ${dateLabel(p.to)}`}
function trendChart(data,key,title,unit){
 const p=data.period,c=data.comparison,format=key==='sales'?dbcMoney:qty;
 const values=[...p.points.map(x=>x[key]),...c.points.map(x=>x[key])],max=Math.max(1,...values),n=p.points.length;
 const x=i=>40+i*720/(n-1),y=v=>180-(Number(v)||0)/max*150;
 const path=points=>points.map((v,i)=>`${i?'L':'M'} ${x(i).toFixed(2)} ${y(v[key]).toFixed(2)}`).join(' ');
 const dots=(points,series)=>points.map((v,i)=>`<circle class="trend-dot ${series}" cx="${x(i).toFixed(2)}" cy="${y(v[key]).toFixed(2)}" r="4"><title>${esc(dateLabel(v.day))}: ${esc(format(v[key]))} ${unit}</title></circle>`).join('');
 return `<article class="trend-chart"><h3>${title}</h3><div class="trend-values"><span>دوره اول: <b>${format(key==='sales'?p.totalSales:p.totalOrders)} ${unit}</b></span><span>دوره دوم: <b>${format(key==='sales'?c.totalSales:c.totalOrders)} ${unit}</b></span></div><div class="trend-svg-wrap"><svg viewBox="0 0 800 215" role="img" aria-label="${title}: مقایسه روزهای متناظر دو دوره؛ مقادیر دقیق در جدول زیر نمودار موجود است" preserveAspectRatio="none"><line class="trend-grid-line" x1="40" x2="760" y1="30" y2="30"/><line class="trend-grid-line" x1="40" x2="760" y1="105" y2="105"/><line class="trend-grid-line" x1="40" x2="760" y1="180" y2="180"/><path class="trend-line is-first" d="${path(p.points)}"/><path class="trend-line is-second" d="${path(c.points)}"/>${dots(p.points,'is-first')}${dots(c.points,'is-second')}</svg></div><div class="trend-scale"><span>بیشترین مقدار روزانه: ${format(Math.max(...values))} ${unit}</span><span>محور افقی: روز ۱ تا روز ${qty(n)} هر دوره</span></div></article>`;
}
function trendBody(data){
 const p=data.period,c=data.comparison;
 const rows=p.points.map((row,i)=>`<tr><td>${qty(i+1)}</td><td>${dateLabel(row.day)}</td><td>${dbcMoney(row.sales)}</td><td>${qty(row.orders)}</td><td>${dateLabel(c.points[i].day)}</td><td>${dbcMoney(c.points[i].sales)}</td><td>${qty(c.points[i].orders)}</td></tr>`).join('');
 return `<div class="trend-legend"><span class="trend-legend-first">دوره اول: ${trendRange(p)}</span><span class="trend-legend-second">دوره دوم: ${trendRange(c)}</span></div><div class="trend-charts">${trendChart(data,'sales','روند مبلغ فروش','ریال')}${trendChart(data,'orders','روند تعداد سفارش','سفارش')}</div><p class="trend-note">محور افقی روزهای متناظر از آغاز هر دوره است؛ خط پیوسته دوره اول و خط‌چین دوره دوم را نشان می‌دهد. فروش، جمع مبلغ فعلی فاکتورهای تسویه‌شده بر اساس روز صدور است، نه واریزی؛ سفارش‌ها بر اساس روز ثبت‌اند. سفارش‌های لغوشده حذف می‌شوند. مبنای مبلغ این نمودار جمع فاکتورهاست و ممکن است به‌دلیل تخفیف و سایر تعدیلات با جمع نمودار فروش محصول متفاوت باشد. روز کاری جاری ممکن است هنوز کامل نشده باشد.</p>${p.excludedSales||c.excludedSales?`<p class="trend-warning">فاکتور دارای مبلغ نامشخص یا نامعتبر: دوره اول ${qty(p.excludedSales)}، دوره دوم ${qty(c.excludedSales)}؛ در مبلغ فروش لحاظ نشده است.</p>`:''}<details class="trend-details"><summary>نمایش جدول مقادیر دقیق هر روز</summary><div class="trend-table-wrap"><table><thead><tr><th>روز</th><th>تاریخ دوره اول</th><th>فروش اول (ریال)</th><th>سفارش اول</th><th>تاریخ دوره دوم</th><th>فروش دوم (ریال)</th><th>سفارش دوم</th></tr></thead><tbody>${rows}</tbody></table></div></details>`;
}
function trendInit(){
 const host=$('#dashboardTrends');if(!host)return;const form=host.querySelector('[data-trend-form]');let seq=0;bindJalaliDates(form);
 async function load(useDefault){
  const request=++seq,status=host.querySelector('[data-trend-status]'),params=new URLSearchParams({days:form.elements.days.value});
  if(!useDefault){params.set('from',form.elements.from.value);params.set('compareFrom',form.elements.compareFrom.value);}
  status.textContent='در حال دریافت تحلیل…';
  try{const data=await api('/api/dashboard/trends?'+params);if(request!==seq||$('#dashboardTrends')!==host)return;for(const [name,value] of [['from',data.period.from],['compareFrom',data.comparison.from]]){form.elements.namedItem(name).value=value;const input=form.querySelector(`[data-target="${name}"]`);input.value=isoToJalali(value);input.classList.remove('invalid');input.setCustomValidity('');}host.querySelector('[data-trend-body]').innerHTML=trendBody(data);status.textContent='';}
  catch(err){if(request!==seq||$('#dashboardTrends')!==host)return;status.textContent='دریافت تحلیل ممکن نشد: '+err.message+(host.querySelector('[data-trend-body]').innerHTML?'؛ نمودار قبلی حفظ شده است.':'');}
 }
 const changed=()=>{seq++;host.querySelector('[data-trend-status]').textContent='برای اعمال انتخاب جدید، مقایسه دوره‌ها را بزنید.';};form.addEventListener('input',changed);form.addEventListener('change',changed);
 form.addEventListener('submit',e=>{e.preventDefault();load(false)});host.querySelector('[data-trend-default]').addEventListener('click',()=>load(true));load(true);
}

/* ---------------- گزارش‌ها ---------------- */
async function renderReports(){
  if(app.timer){clearInterval(app.timer);app.timer=null}
  const d=await api('/api/reports'); const districts=d.gate.byDistrict||[]; const max=Math.max(1,...districts.map(x=>x.count)); const remote=d.remote||{};
  const barMax=Math.max(1,...(remote.byDate||[]).map(i=>i.count));
  const bars=(rows,fmt)=>rows.map(x=>`<div class="rp38-bar"><span>${esc(fmt(x))}</span><div class="rp38-track"><i style="width:${Math.max(8,Math.round(x.count/barMax*100))}%"></i></div><b>${qty(x.count)}</b></div>`).join('');
  $('#content').innerHTML=`<div style="display:grid;gap:16px">
    <div class="db38-hero">
      <div class="db38-hero-right"><span class="db38-logo db38-logo-img"><img src="/logo.png" alt="بابل طیور"></span><div><h2>مرکز گزارش‌گیری</h2><p>عملکرد عملیاتی، سفارش‌های آینده و وضعیت مالی در یک نمای یکپارچه.</p></div></div>
      <div class="db38-hero-left"><button class="btn btn-primary" data-action="rp38-print">${icon('receipt',16)} چاپ گزارش</button></div>
    </div>
    <div class="mg38-kpis">
      ${mg38Kpi('ورودی امروز',d.gate.today,'نگهبانی','gate','red')}
      ${mg38Kpi('سفارش‌های امروز',d.sales.todayOrders,'فروش','sales','blue')}
      ${mg38Kpi('تحویل‌شده',d.warehouse.deliveredOrders,'انبار','warehouse','orange')}
      ${mg38Kpi('درآمد ثبت‌شده',moneyCompact(d.finance.revenue),'مالی','receipt','green',true)}
      ${mg38Kpi('غیرحضوری برنامه‌ریزی‌شده',remote.scheduled||0,'آینده','calendar','purple')}
    </div>
    <div class="rp38-grid">
      <section class="sd-panel">
        <div class="sd-head"><div class="sd-head-main"><span class="sd-head-ico" style="background:var(--purple-bg);color:var(--purple)">${icon('calendar',19)}</span><div><h2>تقویم سفارش‌های غیرحضوری</h2><p>تعداد سفارش‌های برنامه‌ریزی‌شده به تفکیک تاریخ.</p></div></div></div>
        <div class="sd-pad">${(remote.byDate||[]).filter(x=>x.date!=='بدون تاریخ').slice(0,12).length?bars((remote.byDate||[]).filter(x=>x.date!=='بدون تاریخ').slice(0,12),x=>dateLabel(x.date)):'<div class="empty">سفارش غیرحضوری برنامه‌ریزی‌شده‌ای ثبت نشده است.</div>'}</div>
      </section>
      <section class="sd-panel">
        <div class="sd-head"><div class="sd-head-main"><span class="sd-head-ico" style="background:var(--orange-bg);color:var(--orange)">${icon('scale',19)}</span><div><h2>وضعیت صف‌ها</h2><p>تصیر فعلی عملیات در یک نگاه.</p></div></div></div>
        <div class="sd-pad"><div class="rp38-minis">
          <div class="rp38-mini"><b>${qty(d.sales.pendingWarehouse)}</b><span>صف انبار</span></div>
          <div class="rp38-mini"><b>${qty(d.sales.pendingSettlement)}</b><span>آماده تسویه</span></div>
          <div class="rp38-mini"><b>${qty(d.finance.readyExit)}</b><span>آماده خروج</span></div>
          <div class="rp38-mini"><b>${qty(remote.dueToday||0)}</b><span>غیرحضوری امروز</span></div>
        </div></div>
      </section>
      <section class="sd-panel">
        <div class="sd-head"><div class="sd-head-main"><span class="sd-head-ico">${icon('gate',19)}</span><div><h2>ورودی بر اساس محله</h2><p>پراکنش جغرافیایی مراجعه‌کنندگان نگهبانی.</p></div></div></div>
        <div class="sd-pad">${districts.length?districts.map(x=>`<div class="rp38-bar"><span>${esc(x.district)}</span><div class="rp38-track"><i style="width:${Math.max(8,Math.round(x.count/max*100))}%"></i></div><b>${qty(x.count)}</b></div>`).join(''):'<div class="empty">داده‌ای برای نمایش نیست.</div>'}</div>
      </section>
      <section class="sd-panel rp38-highlight">
        <div class="sd-pad" style="text-align:center">
          <span class="stl-eyebrow" style="color:var(--purple)">REMOTE ORDERS</span>
          <div class="rp38-big">${qty(remote.scheduled||0)}</div>
          <b style="font-size:14px">سفارش غیرحضوری برنامه‌ریزی‌شده</b>
          <p style="margin:6px 0 0;font-size:12px;color:var(--muted)">کل ثبت‌شده: <strong>${qty(remote.total||0)}</strong> سفارش غیرحضوری</p>
        </div>
      </section>
    </div>
  </div>`;
}

/* ---------------- مدیریت ---------------- */
function ad38TabClick(e){
  const t=e.target.closest('[data-ad38-tab]'); if(!t)return;
  app.ad38Tab=t.dataset.ad38Tab;
  $$('#content [data-ad38-tab]').forEach(b=>b.classList.toggle('active',b.dataset.ad38Tab===app.ad38Tab));
  $$('#content [data-ad38-pane]').forEach(s=>s.classList.toggle('hidden-pane',s.dataset.ad38Pane!==app.ad38Tab));
}

/* ---------------- قالب چاپ فاکتور (v38) ---------------- */
/* v37.17.0 — سطرهای سند هر سرویس فقط از دادهٔ همان سرویس ساخته می‌شوند.
   وزن کل قلم (مجموع سرویس اول و دوم) هرگز نباید در سند یک سرویس نمایش داده شود. */
function storeRunInvoiceLines(o,p){
  const priceLines=Array.isArray(p?.priceLines)?p.priceLines:[];
  if(priceLines.length) return priceLines.map(x=>({...x,deliveredKg:Number(x.deliveredKg??0)}));
  const items=(o.items||[]).filter(i=>i.itemStatus!=='CANCELLED'&&i.itemStatus!=='OUT_OF_STOCK');
  const run=p?.deliveryRun||null;
  if(run===1||run===2){
    const key=run===1?'runR1':'runR2';
    const lines=items.map(i=>({itemId:i.id,description:i.description,warehouseNote:i.warehouseNote,productName:i.product?.name,deliveredKg:(Array.isArray(i[key])?i[key]:[]).reduce((sum,e)=>sum+Number(e.kg||0),0)})).filter(x=>x.deliveredKg>0);
    if(lines.length) return lines;
    const ds=[...(Array.isArray(o.dispatchRuns)?o.dispatchRuns:[]),...(o.dispatch?[o.dispatch]:[])].find(d=>d&&d.run===run);
    if(ds&&ds.shipmentWeights) return items.filter(i=>Number(ds.shipmentWeights[i.id]||0)>0).map(i=>({itemId:i.id,description:i.description,warehouseNote:i.warehouseNote,productName:i.product?.name,deliveredKg:Number(ds.shipmentWeights[i.id]||0)}));
    return [];
  }
  return items.map(i=>({itemId:i.id,description:i.description,warehouseNote:i.warehouseNote,productName:i.product?.name,deliveredKg:i.deliveredKg}));
}
function transportDeliverySignatureHtml(customerName,writeOff=false){
 const customer=esc(String(customerName||'').trim()||'—');
 return `<div class="inv38-verify-box inv38-delivery-signature"><p class="inv38-delivery-declaration">اینجانب <strong>${customer}</strong> اقلام فوق را صحیح و سالم ${writeOff?'تحویل گرفته‌ام.':'تحویل گرفته و اقلام تحویلی به صورت امانت تا زمان پرداخت مبلغی ریالی آن نزد اینجانب می‌باشد.'}</p><div class="inv38-delivery-signer"><span>محل امضا</span><div class="inv38-delivery-signature-line" aria-hidden="true"></div><strong>${customer}</strong><small>نام مشتری</small></div></div>`;
}
// The distribution invoice is compact, identifies the delivery destination and
// leaves a customer signature line beneath the declaration.
function transportDraftInvoiceHtml(order,invoice,printNotes){
 const lines=Array.isArray(invoice.priceLines)?invoice.priceLines:[];
 const noPrice=printNotes?.settings?.noPrice===true;
 const seals=Array.isArray(order.sealNumbers)?order.sealNumbers.filter(value=>typeof value==='string'&&value.trim()):[];
 const sealsHtml=seals.length?`<p class="inv38-seals" style="overflow-wrap:anywhere"><b>شماره پلمپ:</b> ${seals.map(value=>`<bdi dir="ltr">${esc(fa(value))}</bdi>`).join('، ')}</p>`:'';
 const customerName=invoice.customerName||'—';
 const deposit=order.deposit?.status==='RECEIVED'?Math.max(0,Number(order.deposit.amount||0)-Number(order.deposit.refundedAmount||0)):0;
 const noteCells=line=>typeof salesPrintLineCells==='function'?salesPrintLineCells(line,printNotes):'<td>—</td><td>—</td>';
 return `<div class="inv38-sheet inv38-compact inv38-distribution"${noPrice?' data-price-free-document':''}><div class="inv38-head"><div class="inv38-meta inv38-distribution-meta"><div class="inv38-distribution-contacts"><div><span>نام مشتری</span><b>${esc(customerName)}</b></div><div><span>شماره تماس</span><b class="inv38-phone" dir="ltr">${esc(fa(invoice.customerPhone||'—'))}</b></div></div><div><span>محل ارسال</span><b>${esc(order.dispatchPlace||'—')}</b></div><div><span>شماره سفارش</span><b>${esc(fa(order.orderNo||'—'))}</b></div><div><span>شماره فاکتور</span><b>${esc(fa(invoice.invoiceNumber||'—'))}</b></div><div><span>تاریخ فاکتور</span><b>${esc(dt(invoice.createdAt))}</b></div></div></div><section class="inv38-order-dates" aria-label="تاریخ‌های سفارش"><p>تاریخ: <b>${order.scheduledBusinessDay?esc(dateLabel(order.scheduledBusinessDay)):'تعیین نشده'}</b></p></section><div class="inv38-rule"></div><div class="inv38-table-scroll"><table class="inv38-table"><thead><tr><th>#</th><th>محصول</th><th>توضیحات انبار</th><th>توضیحات سفارش</th><th>وزن ارسالی</th>${noPrice?'':'<th>فی</th><th>مبلغ</th>'}</tr></thead><tbody>${lines.map((l,i)=>`<tr><td>${fa(String(i+1))}</td><td>${esc(l.productName||'—')}</td>${noteCells(l)}<td>${qty(l.deliveredKg)} کیلوگرم</td>${noPrice?'':`<td>${money(l.unitPrice)}</td><td>${money(l.amount)}</td>`}</tr>`).join('')}</tbody></table></div>${printNotes?salesPrintNotesHtml(printNotes):''}${sealsHtml}<div class="inv38-bottom${noPrice?' inv38-no-price-bottom':''}">${noPrice?'':`<div class="inv38-total"><div class="inv38-total-box"><div><span>جمع اقلام</span><b>${money(invoice.subtotalAmount)}</b></div><div><span>تخفیف</span><b>${money(invoice.discountAmount)}</b></div><div><span>اضافات</span><b>${money(invoice.additionsAmount)}</b></div><div class="grand"><span>مبلغ پیش از مرجوعی</span><b>${money(invoice.totalAmount)}</b></div>${deposit?`<div><span>بیعانه دریافت‌شده</span><b>${money(deposit)}</b></div><div><span>مانده پیش از مرجوعی</span><b>${money(Math.max(0,Number(invoice.totalAmount||0)-deposit))}</b></div>`:''}</div></div>`}<div class="inv38-verify">${transportDeliverySignatureHtml(customerName)}</div></div></div>`;
}
async function transportDraftPreview(id){
 try{
  const data=await api('/api/sales/transport-invoices/'+encodeURIComponent(id));let state=await salesPrintNotesGet(id,'invoice');
  openModal('فاکتور پیش از خروج',(data.weightReview?'<p role="status">اصلاح وزن در جریان است؛ مبلغ زیر نسخه قبلی فاکتور است و تا بازبینی فروش تغییر نمی‌کند.</p>':'')+salesPrintNotesControls(state,{noPrice:true})+`<div data-draft-invoice-preview></div><div class="modal-actions bt-standard-actions"><button type="button" class="btn btn-secondary" data-action="close-modal">بستن</button><button type="button" class="btn btn-secondary" data-invoice-show-order>نمایش سفارش</button><button type="button" class="btn btn-primary" data-ti-print>ذخیره و چاپ فاکتور</button></div>`);
  const root=$('#modal'),paint=()=>{root.querySelector('[data-draft-invoice-preview]').innerHTML=transportDraftInvoiceHtml(data,data.invoice,{...state,settings:salesPrintNotesRead(root)});BTPrintDigits.convert(root.querySelector('.inv38-sheet'));};
  root.querySelector('[data-invoice-show-order]').addEventListener('click',()=>openSalesHistory(id));salesPrintNotesBind(root);root.querySelector('[data-print-settings]').addEventListener('change',paint);root.querySelector('[data-print-sales-text]').addEventListener('input',paint);paint();
  root.querySelector('[data-ti-print]').addEventListener('click',async e=>{const button=e.currentTarget;button.disabled=true;try{state=await salesPrintNotesSave(id,'invoice',state,root);const requested=await transportDraftPrint(id,state);if(requested)toast('فاکتور برای چاپ باز شد.');}catch(err){toast(err.message);}finally{button.disabled=false;}});
 }catch(e){toast(e.message);}
}
async function transportWeightReview(id){
 try{
  const data=await api(`/api/sales/orders/${encodeURIComponent(id)}/invoices/transport-prepared/edit`);if(data.edit?.status!=='PENDING_SALES_REVIEW')return toast('این اصلاح دیگر در انتظار بازبینی نیست.');
  const subtotal=data.lines.reduce((sum,line)=>sum+Math.round(Number(line.deliveredKg)*Number(line.unitPrice)),0),total=subtotal-Number(data.payment.discountAmount||0)+Number(data.payment.additionsAmount||0);
  openModal('بازبینی فاکتور پخش پس از اصلاح وزن',`<p>علت: ${esc(data.edit.reason||'—')}</p><p>تحویل و خروج قبلی تغییر نمی‌کنند. این فاکتور هنوز پرداخت نشده است؛ تأیید زیر فقط مبلغ فاکتور را اصلاح می‌کند و پرداختی ثبت نمی‌کند.</p><div class="bt-table-wrap"><table class="bt-table"><thead><tr><th>محصول</th><th>وزن اصلاح‌شده</th><th>فی</th><th>مبلغ</th></tr></thead><tbody>${data.lines.map(l=>`<tr><td>${esc(l.productName)}</td><td>${qty(l.deliveredKg)}</td><td>${money(l.unitPrice)}</td><td>${money(Math.round(Number(l.deliveredKg)*Number(l.unitPrice)))}</td></tr>`).join('')}</tbody></table></div><p>مبلغ قبلی: ${money(data.payment.totalAmount)} — مبلغ پس از بازبینی: <b>${money(total)}</b></p><div class="modal-actions bt-standard-actions"><button type="button" class="btn btn-secondary" data-action="close-modal">بستن</button><button type="button" class="btn btn-primary" data-transport-weight-confirm ${data.canEdit&&total>=0?'':'disabled'}>تأیید و محاسبه فاکتور</button></div>`);
  $('#modal [data-transport-weight-confirm]').onclick=async e=>{const b=e.currentTarget;b.disabled=true;try{await api(`/api/sales/orders/${encodeURIComponent(id)}/transport-weight-review`,{method:'POST',body:JSON.stringify({editId:data.edit.id,confirmed:true})});closeModal();toast('فاکتور بازبینی و مجدداً محاسبه شد؛ پرداخت ثبت نشده است.');if(app.sub.sales!=='settlement')await fetchSalesCache(true);await renderSales(app.sub.sales);}catch(err){b.disabled=false;toast(err.message);}};
 }catch(err){toast(err.message);}
}
async function transportDraftPrint(id,savedPrintNotes){
 try{const data=await api('/api/sales/transport-invoices/'+encodeURIComponent(id)),state=savedPrintNotes||await salesPrintNotesGet(id,'invoice');return BTPrintFrame.html(BTPrintDigits.documentHtml(`<!doctype html><html lang="fa" dir="rtl"><head><meta charset="utf-8"><link rel="stylesheet" href="/fonts.css"><link rel="stylesheet" href="/design.css"><link rel="stylesheet" href="/invoice-compact.css?v=37.3.28"><title>فاکتور ${esc(fa(data.invoice.invoiceNumber))}</title><style>body{margin:0;padding:12mm;font-family:"Vazirmatn",Tahoma,sans-serif}@page{size:A4;margin:0}</style></head><body>${transportDraftInvoiceHtml(data,data.invoice,state)}<script src="/print-ready.js"><\/script></body></html>`));}catch(e){toast(e.message);return false;}
}
// Shipment note layout follows the customer-approved editable form; it is
// deliberately separate from the distribution invoice layout.
function transportShipmentNoteHtml(order,printNotes){
 const invoice=order.transportInvoice||{},hand=order.transportHandovers?.['0']||{},doc=hand.document||{};
 const source=Array.isArray(invoice.priceLines)&&invoice.priceLines.length?invoice.priceLines:(doc.items||[]).filter(i=>!i.outOfStock&&Number(i.deliveredKg)>0);
 const lines=source.map(i=>{const kg=Number(i.deliveredKg||0),unitPrice=Number(i.unitPrice||0);return {...i,productName:i.productName||'—',deliveredKg:kg,unitPrice,amount:Number(i.amount??Math.round(kg*unitPrice))||0};});
 const noPrice=printNotes?.settings?.noPrice===true;
 const totalKg=lines.reduce((sum,line)=>sum+line.deliveredKg,0);
 const subtotal=lines.reduce((sum,line)=>sum+line.amount,0);
 const discount=Number(invoice.discountAmount||0),additions=Number(invoice.additionsAmount||0);
 const total=Number.isFinite(Number(invoice.totalAmount))?Number(invoice.totalAmount):subtotal-discount+additions;
 const driver=hand.driverName||invoice.driverName||'—';
 const customerNameRaw=String(invoice.customerName||order.customer?.name||'').trim();
 const customerName=esc(customerNameRaw||'—'),customerPhone=esc(fa(invoice.customerPhone||order.customer?.phone||'—'));
 const date=order.scheduledBusinessDay?dateLabel(order.scheduledBusinessDay):'تعیین نشده';
 const header=`<div class="tr-shipment-meta"><div><span>نام مشتری</span><b>${customerName}</b></div><div><span>شماره تماس</span><b dir="ltr">${customerPhone}</b></div><div><span>شماره سفارش</span><b>${esc(fa(order.orderNo||'—'))}</b></div><div><span>شماره فاکتور</span><b>${esc(fa(invoice.invoiceNumber||'—'))}</b></div><div><span>راننده تحویل</span><b>${esc(driver)}</b></div><div><span>محل تحویل</span><b>${esc(order.dispatchPlace||'—')}</b></div><div><span>تاریخ</span><b dir="ltr">${esc(date)}</b></div></div>`;
 const noteCells=line=>typeof salesPrintLineCells==='function'?salesPrintLineCells(line,printNotes,doc.items||[]):'<td>—</td><td>—</td>';
 const rows=lines.map((line,index)=>`<tr><td>${fa(String(index+1))}</td><td><b>${esc(line.productName)}</b></td>${noteCells(line)}<td>${qty(line.deliveredKg)} کیلوگرم</td>${noPrice?'':`<td>${line.unitPrice>0?money(line.unitPrice):'—'}</td><td>${line.amount>0?money(line.amount):'—'}</td>`}</tr>`).join('');
 const table=`<table class="tr-shipment-table"><colgroup><col><col><col><col><col>${noPrice?'':'<col><col>'}</colgroup><thead><tr><th>#</th><th>محصول</th><th>توضیحات انبار</th><th>توضیحات سفارش</th><th>وزن ارسالی</th>${noPrice?'':'<th>قیمت هر کیلو</th><th>مبلغ</th>'}</tr></thead><tbody>${rows||`<tr><td colspan="${noPrice?5:7}">قلمی برای ارسال ثبت نشده است.</td></tr>`}<tr class="tr-shipment-weight"><th colspan="4">جمع وزن ارسالی</th><th>${qty(totalKg)} کیلوگرم</th>${noPrice?'':'<th colspan="2"></th>'}</tr></tbody></table>`;
 const deposit=order.deposit?.status==='RECEIVED'?Math.max(0,Number(order.deposit.amount||0)-Number(order.deposit.refundedAmount||0)):0;
 const totals=`<div class="tr-shipment-totals"><div><span>جمع اقلام</span><b>${money(subtotal)}</b></div><div><span>تخفیفات</span><b>${money(discount)}</b></div><div><span>اضافات</span><b>${money(additions)}</b></div><div class="tr-shipment-final"><span>مبلغ فاکتور</span><b>${money(total)}</b></div>${deposit?`<div><span>بیعانه دریافت‌شده</span><b>${money(deposit)}</b></div><div><span>مانده پیش از مرجوعی</span><b>${money(Math.max(0,total-deposit))}</b></div>`:''}</div>`;
 const signature=`<div class="tr-shipment-signature"><p>اینجانب <strong>${customerName}</strong> اقلام فوق را صحیح و سالم تحویل گرفته و اقلام تحویلی به صورت امانت تا زمان پرداخت مبلغی ریالی آن نزد اینجانب می‌باشد.</p><div><span>محل امضا</span><strong>${customerName}</strong></div></div>`;
 const seals=Array.isArray(doc.sealNumbers)?doc.sealNumbers.filter(n=>typeof n==='string'&&n.trim()):[];
 const sealsHtml=seals.length?`<p class="tr-shipment-seals" style="overflow-wrap:anywhere"><b>شماره پلمپ:</b> ${seals.map(n=>`<bdi dir="ltr">${esc(fa(n))}</bdi>`).join('، ')}</p>`:'';
 return `<div class="tr-shipment-note"${noPrice?' data-price-free-document':''}>${header}${table}${printNotes?salesPrintNotesHtml(printNotes):''}${sealsHtml}<div class="tr-shipment-bottom${noPrice?' tr-shipment-no-price-bottom':''}">${signature}${noPrice?'':totals}</div></div>`;
}
async function transportShipmentNotePrint(id,options={}){
 try{
  const data=await api('/api/orders/'+encodeURIComponent(id)),order=data.order;
  const printNotes=options.printNotes||await salesPrintNotesGet(id,'shipment');
  const {printNotes:ignoredPrintNotes,...frameOptions}=options;
  if(!order?.transportInvoice||!order.transportHandovers?.['0']?.document)throw Error('برگه ارسال پس از صدور فاکتور و ثبت سند انبار در دسترس است.');
  const requested=BTPrintFrame.html(BTPrintDigits.documentHtml(`<!doctype html><html lang="fa" dir="rtl"><head><meta charset="utf-8"><link rel="stylesheet" href="/fonts.css"><link rel="stylesheet" href="/design.css"><link rel="stylesheet" href="/invoice-compact.css?v=37.3.28"><title>برگه ارسال ${esc(fa(order.orderNo||'—'))}</title><style>body{margin:0;font-family:"Vazirmatn",Tahoma,sans-serif}@page{size:A4;margin:12mm}</style></head><body>${transportShipmentNoteHtml(order,printNotes)}<script src="/print-ready.js"><\/script></body></html>`),frameOptions);
  if(requested)void transportShipmentNoteMarkPrinted(id);
  return requested;
 }catch(e){toast(e.message);return false;}
}
async function openTransportShipmentSettings(id){
 try{
  const {order}=await api('/api/orders/'+encodeURIComponent(id));let state=await salesPrintNotesGet(id,'shipment');
  openModal('تنظیم و چاپ مجدد برگه ارسال',salesPrintNotesControls(state,{noPrice:true})+`<div data-shipment-preview></div><div class="modal-actions bt-standard-actions"><button type="button" class="btn btn-secondary" data-action="close-modal">بستن</button><button type="button" class="btn btn-primary" data-shipment-save-print>ذخیره و چاپ</button></div>`);
  const root=$('#modal'),paint=()=>{root.querySelector('[data-shipment-preview]').innerHTML=transportShipmentNoteHtml(order,{...state,settings:salesPrintNotesRead(root)});};
  salesPrintNotesBind(root);root.querySelector('[data-print-settings]').addEventListener('change',paint);root.querySelector('[data-print-sales-text]').addEventListener('input',paint);paint();
  root.querySelector('[data-shipment-save-print]').onclick=async e=>{const button=e.currentTarget;button.disabled=true;try{state=await salesPrintNotesSave(id,'shipment',state,root);await transportShipmentNotePrint(id,{printNotes:state});}catch(err){toast(err.message);}finally{button.disabled=false;}};
 }catch(err){toast(err.message);}
}
// ثبت درخواست چاپ صرفاً سابقه است، نه اثبات چاپ فیزیکی یا انتقال وضعیت مالی.
async function transportShipmentNoteMarkPrinted(id){
 try{await api('/api/sales/transport-invoices/'+encodeURIComponent(id)+'/printed',{method:'POST',body:'{}'});}catch(_){return;}
 try{
  const fresh=app.page==='sales'&&app.sub.sales==='settlement'?null:await fetchSalesCache(true);
  if(app.page==='sales'&&app.sub.sales==='settlement'){
   await salesSettlementRefresh();
   // فاکتور ثبت‌شده دیگر در صف تسویه نیست؛ فرم قبلی دوباره باز نشود.
  }
  if(typeof refreshIndicators==='function')await refreshIndicators();
 }catch(_){}
}

// Register transport payment and optional returns in one sales action.
async function openTransportDeliveryWork(id){
 const notices=captureEntityNotices('order',id);
 openModal('ثبت پرداختی پخش','<div id="transportDeliveryWork" role="region">در حال دریافت اطلاعات سفارش…</div>');
 const host=$('#transportDeliveryWork');
 async function load(){
  if(!host?.isConnected)return;
  host.innerHTML='<div role="status">در حال دریافت اطلاعات سفارش…</div>';
  try{
   const data=await api('/api/orders/'+encodeURIComponent(id));
   if(!host.isConnected||$('#transportDeliveryWork')!==host)return;
   const order=data.order;
   if(!order||order.status!=='SETTLEMENT_PENDING'||!order.transportInvoice)throw Error('این فاکتور دیگر در مرحله کار پخش نیست.');
   let devices=[],devicesError=false;
   if(order.transportDeparture){try{devices=(await api('/api/payment-devices')).devices||[];}catch(_){devicesError=true;}}
   if(!host.isConnected||$('#transportDeliveryWork')!==host)return;
   const previousBalance=await salesPriorBalance(order);if(!host.isConnected||$('#transportDeliveryWork')!==host)return;
   Object.assign(stl,{orderId:id,order,devices,devicesError,previousBalance});
   const done=async()=>{closeModal();stlReset();app.salesDeliveryTab='history';try{if(app.salesFetchPromise)await app.salesFetchPromise.catch(()=>{});const fresh=await fetchSalesCache(true);if(app.page==='sales'&&app.sub.sales==='delivery')paintSalesPaneV29('delivery',fresh);}catch(e){toast('پرداختی ثبت شد اما نوسازی فهرست ناموفق بود.');}};
   transportSalesInvoicePanel(order,host,load,done);host.insertAdjacentHTML('beforeend',salesPriorBalanceHtml(previousBalance));
   finishEntityNotices(notices);
   return true;
  }catch(e){
   if(!host.isConnected||$('#transportDeliveryWork')!==host)return;
   host.innerHTML=`<div class="stl-load-error" role="alert"><b>فاکتور پخش باز نشد.</b><span>${esc(e.message||'خطا در دریافت اطلاعات')}</span><button type="button" class="btn btn-secondary" data-tr-work-retry>تلاش دوباره</button></div>`;
   host.querySelector('[data-tr-work-retry]').onclick=load;
  }
 }
 return load();
}
function transportInvoicePriceDefault(order,line){
 const item=(order.items||[]).find(row=>String(row.id)===String(line.itemId));
 const productId=line.productId??item?.productId;
 const hasListedPrice=productId!=null&&Object.hasOwn(stl.priceMap||{},String(productId));
 const listedPrice=hasListedPrice?Number(stl.priceMap[String(productId)]):0;
 const savedPrice=Number(line.unitPrice??item?.unitPrice??0);
 const amount=hasListedPrice?listedPrice:savedPrice;
 return Number.isSafeInteger(amount)&&amount>0?fa(amount.toLocaleString('en-US').replace(/,/g,'٬')):'';
}
function transportSalesInvoicePanel(order,host=$('#stlMain'),reload=()=>stlOpen(order.id),onClosed=null){
 const hand=order.transportHandovers?.['0'],invoice=order.transportInvoice;
 const cancelButton=!invoice&&!onClosed&&stl.orderId===order.id?`<button type="button" class="btn btn-secondary" data-stl="cancel-line-after-document"${orderActionAttributes(settlementLineCancelReason(order))}>درخواست لغو ردیف</button>`:'';
 if(!hand){host.innerHTML=`<section class="sd-panel sd-pad"><h2>فاکتور پخش</h2>${salesWarehouseDocumentNoteHtml(order)}<p>در انتظار ثبت تحویل فیزیکی کالا به راننده در انبار.</p>${cancelButton}</section>`;return;}
 if(invoice){
  const pendingWeight=(order.documentEdits||[]).some(e=>e.paymentId==='transport-prepared'&&['PENDING_WAREHOUSE','PENDING_SALES_REVIEW'].includes(e.status));
  const canRecordPayment=!!onClosed&&!!order.transportDeparture&&!pendingWeight;
  const stage=pendingWeight?'<p role="status">تا تکمیل اصلاح وزن و بازبینی فاکتور، ثبت پرداختی ممکن نیست.</p>':canRecordPayment?transportClosureFormHtml(order):order.transportDeparture?'<p>خروج ثبت شده است؛ ثبت پرداختی در کارتابل پخش انجام می‌شود.</p>':invoice.printedAt?'<p>برگهٔ ارسال چاپ شد؛ ثبت خروج در کارتابل نگهبانی انجام می‌شود.</p>':'<p>فاکتور صادر شد؛ برگهٔ ارسال را چاپ کنید. ثبت خروج در کارتابل نگهبانی انجام می‌شود.</p>';
  const deviceWarning=canRecordPayment&&stl.devicesError?`<div class="stl-load-error" role="alert"><b>فهرست دستگاه‌های پوز دریافت نشد.</b><span>سایر روش‌های پرداخت قابل استفاده‌اند؛ برای انتخاب پوز، فهرست دستگاه‌ها را دوباره دریافت کنید.</span><button type="button" class="btn btn-secondary btn-sm" data-ts-devices-retry>دریافت دوباره دستگاه‌ها</button></div>`:'';
  const shipmentPrintButton=!order.transportDeparture?`<button type="button" class="btn btn-primary" data-ti-shipment-print>چاپ برگهٔ ارسال</button>`:'';
  host.innerHTML=`<section class="sd-panel sd-pad tr-invoice-panel"><h2>فاکتور پخش ${esc(fa(invoice.invoiceNumber))}</h2>${transportOrderServiceHtml(order,false)}${salesWarehouseDocumentNoteHtml(order)}<button type="button" class="btn btn-secondary" data-ti-invoice-print>بررسی و چاپ فاکتور</button>${shipmentPrintButton}${deviceWarning}${stage}</section>`;
  host.querySelector('[data-ti-invoice-print]').onclick=()=>transportDraftPreview(order.id);
  const printButton=host.querySelector('[data-ti-shipment-print]');
  if(printButton)printButton.onclick=async e=>{const button=e.currentTarget;button.disabled=true;await openTransportShipmentSettings(order.id);button.disabled=false;};
  if(canRecordPayment)bindTransportClosure(host,order,onClosed);
  return;
 }
 const cancelled=new Set((order.postDocumentLineCancellations||[]).map(r=>r.itemId));
 const lines=(hand.document?.items||[]).filter(i=>!i.outOfStock&&Number(i.deliveredKg)>0&&!cancelled.has(i.itemId));
 host.innerHTML=`<section class="sd-panel sd-pad tr-invoice-panel"><h2>فاکتور پیش از خروج</h2>${orderCustomerStripHtml(order,true)}${salesPrintNotesControls(undefined,{noPrice:true})}${salesWarehouseDocumentNoteHtml(order)}<p>پس از ثبت، فاکتور هنوز تسویه‌شده یا تحویل‌شده نیست. قیمت اقلام را وارد کنید.</p><form data-ti-form class="tr-form"><div class="tr-table-scroll"><table class="table tr-invoice-table"><thead><tr><th>محصول</th><th>وزن</th><th>قیمت هر کیلو (ریال)</th></tr></thead><tbody>${lines.map(l=>`<tr><td>${esc(l.productName||'—')}</td><td>${qty(l.deliveredKg)}</td><td><input required inputmode="numeric" data-ti-price="${esc(l.itemId||'')}" data-ti-weight="${esc(String(l.deliveredKg))}" value="${esc(transportInvoicePriceDefault(order,l))}" aria-label="قیمت ${esc(l.productName||'قلم')}" placeholder="ریال"></td></tr>`).join('')}</tbody></table></div><div class="tr-adjustments"><label class="tr-field"><span>تخفیف (ریال)</span><input name="discountAmount" inputmode="numeric" value="۰"></label><label class="tr-field"><span>اضافات (ریال)</span><input name="additionsAmount" inputmode="numeric" value="۰"></label></div><div class="tr-totals" data-ti-summary aria-live="polite">مبلغ پس از تکمیل قیمت‌ها نمایش داده می‌شود.</div><div class="modal-actions">${cancelButton}<button type="submit" class="btn btn-primary">ثبت فاکتور پیش از خروج</button></div><p data-ti-error role="alert"></p></form></section>`;
 salesPrintNotesBind(host);
 const form=host.querySelector('[data-ti-form]'),moneyInputs=[...form.querySelectorAll('[data-ti-price], [name=discountAmount], [name=additionsAmount]')];
 const recalc=()=>{
  const prices=[...form.querySelectorAll('[data-ti-price]')],raw=el=>transportMoneyNumber(el.value),summary=form.querySelector('[data-ti-summary]');
  if(prices.some(x=>!x.value.trim()||raw(x)===null||raw(x)<=0)||moneyInputs.some(x=>raw(x)===null)){summary.textContent='مبلغ پس از تکمیل قیمت‌های معتبر نمایش داده می‌شود.';return false;}
  const lineAmounts=prices.map(x=>Math.round(Number(x.dataset.tiWeight)*raw(x))),subtotal=lineAmounts.reduce((sum,x)=>sum+x,0),total=subtotal-raw(form.elements.discountAmount)+raw(form.elements.additionsAmount);
  if(moneyInputs.some(x=>raw(x)>1e12)||lineAmounts.some(x=>!Number.isSafeInteger(x)||x>1e12)||!Number.isSafeInteger(subtotal)||subtotal>1e12||!Number.isSafeInteger(total)||total<=0||total>1e12){summary.textContent='قیمت‌ها و مبلغ نهایی باید در محدوده مجاز باشند و مبلغ نهایی مثبت باشد.';return false;}
  summary.textContent=`جمع اقلام: ${money(subtotal)} • مبلغ فاکتور: ${money(total)}`;return true;
 };
 moneyInputs.forEach(input=>input.addEventListener('input',()=>{transportFormatMoneyInput(input);form.querySelector('[data-ti-error]').textContent='';recalc();}));
 form.onsubmit=async e=>{
  e.preventDefault();if(!recalc()){form.querySelector('[data-ti-error]').textContent='قیمت‌ها و مبالغ فاکتور را بررسی کنید.';return;}
  const button=form.querySelector('[type=submit]');button.disabled=true;
  const body={items:[...form.querySelectorAll('[data-ti-price]')].map(i=>({itemId:i.dataset.tiPrice,unitPrice:transportMoneyNumber(i.value)})),discountAmount:transportMoneyNumber(form.elements.discountAmount.value),additionsAmount:transportMoneyNumber(form.elements.additionsAmount.value),printNotes:salesPrintNotesRead(host)};
  try{await api('/api/sales/transport-invoices/'+encodeURIComponent(order.id),{method:'POST',body:JSON.stringify(body)});}
  catch(err){form.querySelector('[data-ti-error]').textContent=err.message;button.disabled=false;return;}
  // ثبت مالی موفق شده است؛ از اینجا به بعد هیچ خطای چاپ نباید ثبت دوباره را ممکن کند.
  stlClose();app.salesDeliveryTab='assigned';
  let transitioned=false;
  const goDelivery=async outcome=>{
   if(transitioned)return;transitioned=true;
   if(outcome==='failed')toast('فاکتور ثبت شد، اما چاپ باز نشد؛ برگه را از جزئیات سفارش در پخش دوباره چاپ کنید.');
   else if(outcome==='timeout')toast('فاکتور ثبت شد؛ وضعیت چاپ مشخص نیست. در صورت نیاز برگه را از پخش دوباره چاپ کنید.');
   else toast('فاکتور ثبت شد؛ سفارش در پخش قرار گرفت. در صورت لغو چاپ، برگه را از پخش دوباره چاپ کنید.');
   // Navigation must not depend on the network refresh succeeding or finishing.
   // renderSales switches tabs immediately and refreshes the delivery list itself.
   if(app.salesCache)app.salesCache.fetchedAt=0;
   if(app.page==='sales'&&app.sub.sales==='settlement')renderSales('delivery');
  };
  const requested=await transportShipmentNotePrint(order.id,{onFinish:goDelivery});
  if(!requested)void goDelivery('failed');
 };

}
function transportClosureFormHtml(order){
 const notDelivered=order.transportReturn?.outcome==='NOT_DELIVERED',lines=order.transportInvoice.priceLines||[];
 return `<form data-ts-close class="tr-form tr-close-form"><h3>ثبت پرداختی</h3><p>روش یا روش‌های پرداخت را ثبت کنید. اگر مرجوعی وجود دارد، تیک آن را بزنید و وزن اقلام برگشتی را وارد کنید.</p><label class="tr-return-toggle"><input type="checkbox" name="returnsEnabled" data-ts-returns ${notDelivered?'checked disabled':''}> مرجوعی دارد${notDelivered?' — مرجوعی کامل از قبل ثبت شده است':''}</label><div data-ts-return-fields ${notDelivered?'':'hidden'}><div class="tr-table-scroll"><table class="table tr-return-table"><thead><tr><th>محصول</th><th>وزن ارسالی</th><th>مرجوعی (کیلوگرم)</th><th>علت (اختیاری)</th></tr></thead><tbody>${lines.map(l=>`<tr data-ts-line data-id="${esc(l.itemId)}"><td>${esc(l.productName)}</td><td>${qty(l.deliveredKg)}</td><td><input data-ts-kg aria-label="وزن مرجوعی ${esc(l.productName)}" inputmode="decimal" value="${notDelivered?esc(fa(String(l.deliveredKg))):'۰'}" ${notDelivered?'readonly':''}></td><td><input data-ts-reason aria-label="علت مرجوعی ${esc(l.productName)}" maxlength="300"></td></tr>`).join('')}</tbody></table></div></div><p>مبلغ فاکتور: <b>${money(order.transportInvoice.totalAmount)}</b> — مبلغ پس از مرجوعی: <b data-ts-total>—</b></p><p>بیعانه ثبت‌شده: <b data-ts-deposit>—</b> — مبلغ قابل تسویه: <b data-ts-due>—</b> — بستانکاری اضافه‌بیعانه: <b data-ts-excess>—</b></p><p>در مرجوعی کامل مبلغ فاکتور صفر می‌شود؛ در مرجوعی جزئی، مبلغ مرجوعی از فاکتور کسر می‌شود. چک تا زمان وصول، پرداخت‌شده محسوب نمی‌شود.</p><h4>روش‌های پرداخت</h4><div data-ts-payments></div><button type="button" class="btn btn-secondary" data-ts-add>افزودن روش پرداخت</button><p data-ts-sum aria-live="polite"></p><div class="modal-actions"><button type="submit" class="btn btn-primary">ثبت پرداختی</button></div><p data-ts-error role="alert"></p></form>`;
}
function transportClosureAmount(invoice,rows){
 if(rows.length!==(invoice.priceLines||[]).length)return null;
 let returned=0,all=true;
 for(let i=0;i<rows.length;i++){
  const raw=en(String(rows[i]??'')).trim().replace(/٫/g,'.');if(!/^\d+(?:\.\d{1,3})?$/.test(raw))return null;
  const kg=Number(raw),line=invoice.priceLines[i];if(!Number.isFinite(kg)||kg<0||kg>Number(line.deliveredKg))return null;
  if(kg!==Number(line.deliveredKg))all=false;returned+=Math.round(kg*Number(line.unitPrice));
 }
 return Number(invoice.totalAmount)-(all?Number(invoice.totalAmount):Math.min(returned,Number(invoice.totalAmount)));
}
// Format only valid digits and grouping; invalid characters remain visible and block submission.
function transportMoneyNumber(value){const text=en(String(value??'')).trim();if(!text)return 0;if(!/^[0-9,٬\s]+$/.test(text))return null;const digits=text.replace(/[,٬\s]/g,'');if(!digits)return null;const n=Number(digits);return Number.isSafeInteger(n)?n:null;}
function transportFormatMoneyInput(input){const raw=en(input.value),caret=input.selectionStart??raw.length;if(!/^[0-9,٬\s]*$/.test(raw)){input.setCustomValidity('فقط عدد معتبر وارد کنید.');return;}input.setCustomValidity('');const before=raw.slice(0,caret).replace(/\D/g,'').length,digits=raw.replace(/\D/g,'');input.value=fa(digits.replace(/\B(?=(\d{3})+(?!\d))/g,'٬'));let pos=0,count=0;while(pos<input.value.length&&count<before){if(/[0-9]/.test(en(input.value[pos])))count++;pos++;}input.setSelectionRange(pos,pos);}
function transportPaymentRowHtml(devices){return `<div data-ts-payrow class="stl-payment-row tr-payment-row"><label class="tr-field"><span>روش</span><select data-ts-type><option value="CASH">نقدی</option><option value="POS">پوز</option><option value="CARD_TRANSFER">کارت‌به‌کارت</option><option value="CHECK">چک</option><option value="CREDIT">معوق</option></select></label><label class="tr-field"><span>مبلغ (ریال)</span><input data-ts-amount inputmode="numeric" required></label><div data-ts-extra hidden></div><button type="button" class="btn btn-secondary btn-sm" data-ts-remove>حذف</button></div>`;}

function bindTransportClosure(host,order,onClosed=null){
 const f=host.querySelector('[data-ts-close]'),invoice=order.transportInvoice,devices=stl.devices||[],paymentHost=f.querySelector('[data-ts-payments]'),returnToggle=f.querySelector('[data-ts-returns]'),returnFields=f.querySelector('[data-ts-return-fields]');
 const retryDevices=host.querySelector('[data-ts-devices-retry]');
 if(retryDevices)retryDevices.onclick=async()=>{
  retryDevices.disabled=true;
  try{
   const data=await api('/api/payment-devices');if(!host.isConnected||stl.orderId!==order.id)return;
   devices.splice(0,devices.length,...(data.devices||[]));stl.devicesError=false;
   f.querySelectorAll('[data-ts-device]').forEach(select=>{const previous=select.value;select.innerHTML='<option value="">انتخاب کنید</option>'+devices.filter(d=>d.isActive!==false).map(d=>`<option value="${esc(d.id)}">${esc(d.bank||'')} ${esc(d.terminalNumber||'')}</option>`).join('');select.value=previous;});
   retryDevices.closest('.stl-load-error')?.remove();
  }catch(err){toast(err.message||'دریافت دستگاه‌ها ناموفق بود.');retryDevices.disabled=false;}
 };
 const recalc=()=>{const lines=[...f.querySelectorAll('[data-ts-line]')],returnRows=returnToggle.checked?lines.map(r=>r.querySelector('[data-ts-kg]').value):(invoice.priceLines||[]).map(()=>0),total=transportClosureAmount(invoice,returnRows);
  const deposit=order.deposit?.status==='RECEIVED'?Math.max(0,Number(order.deposit.amount||0)-Number(order.deposit.refundedAmount||0)):0,due=total===null?null:Math.max(0,total-deposit),excess=total===null?null:Math.max(0,deposit-total);
  f.querySelector('[data-ts-total]').textContent=total===null?'وزن مرجوعی نامعتبر است':money(total);
  const depEl=f.querySelector('[data-ts-deposit]'),dueEl=f.querySelector('[data-ts-due]'),excessEl=f.querySelector('[data-ts-excess]');if(depEl)depEl.textContent=money(deposit);if(dueEl)dueEl.textContent=due===null?'—':money(due);if(excessEl)excessEl.textContent=excess===null?'—':money(excess);
  const sum=f.querySelector('[data-ts-sum]');if(sum){const rows=[...f.querySelectorAll('[data-ts-payrow]')],values=rows.map(r=>transportMoneyNumber(r.querySelector('[data-ts-amount]')?.value));sum.textContent=values.some(x=>x===null)?'مبلغ روش پرداخت نامعتبر است.':`جمع روش‌های پرداخت: ${money(values.reduce((a,b)=>a+b,0))}${due===null?'':` • اختلاف با مبلغ قابل تسویه: ${money(due-values.reduce((a,b)=>a+b,0))}`}`;}return due;};
 const details=row=>{const type=row.querySelector('[data-ts-type]').value,box=row.querySelector('[data-ts-extra]');let h='';if(type==='POS')h=`<label class="tr-field"><span>دستگاه پوز</span><select data-ts-device><option value="">انتخاب کنید</option>${devices.filter(d=>d.isActive!==false).map(d=>`<option value="${esc(d.id)}">${esc(d.bank||'')} ${esc(d.terminalNumber||'')}</option>`).join('')}</select></label><label class="tr-field"><span>شماره پیگیری</span><input data-ts-reference></label>`;if(type==='CARD_TRANSFER')h='<label class="tr-field"><span>بانک مقصد</span><input data-ts-bank></label><label class="tr-field"><span>شناسه پیگیری</span><input data-ts-reference></label>';if(type==='CHECK')h='<label class="tr-field"><span>بانک</span><input data-ts-bank></label><label class="tr-field"><span>شماره چک</span><input data-ts-check></label><label class="tr-field"><span>تاریخ سررسید</span><input type="date" data-ts-due></label>';box.innerHTML=h;box.hidden=!h;};
 const wireRow=row=>{row.querySelector('[data-ts-type]').onchange=()=>details(row);row.querySelector('[data-ts-amount]').oninput=e=>{transportFormatMoneyInput(e.target);recalc();};row.querySelector('[data-ts-remove]').onclick=()=>{row.remove();recalc();};};
 returnToggle.onchange=()=>{returnFields.hidden=!returnToggle.checked;if(!returnToggle.checked)f.querySelectorAll('[data-ts-line]').forEach(row=>{row.querySelector('[data-ts-kg]').value='۰';row.querySelector('[data-ts-reason]').value='';});recalc();};
 f.querySelectorAll('[data-ts-kg]').forEach(el=>el.addEventListener('input',recalc));
 f.querySelector('[data-ts-add]').onclick=()=>{if(paymentHost.querySelectorAll('[data-ts-payrow]').length>=20)return toast('حداکثر ۲۰ ردیف پرداخت مجاز است.');paymentHost.insertAdjacentHTML('beforeend',transportPaymentRowHtml(devices));wireRow(paymentHost.lastElementChild);recalc();};
 f.onsubmit=async e=>{
  e.preventDefault();const total=recalc(),error=f.querySelector('[data-ts-error]');
  if(total===null){error.textContent='وزن مرجوعی را بررسی کنید.';return;}
  const lines=[...f.querySelectorAll('[data-ts-line]')],returns=returnToggle.checked?lines.map(row=>({itemId:row.dataset.id,returnKg:en(row.querySelector('[data-ts-kg]').value).trim().replace(/٫/g,'.'),reason:row.querySelector('[data-ts-reason]').value})):[];
  if(returnToggle.checked&&!returns.some(row=>Number(en(row.returnKg).replace(/٫/g,'.'))>0)){error.textContent='برای ثبت مرجوعی، وزن برگشتی دست‌کم یک قلم را وارد کنید.';return;}
  const rows=[...f.querySelectorAll('[data-ts-payrow]')],methods=rows.map(row=>{const v=k=>row.querySelector('[data-ts-'+k+']')?.value||'';return {type:v('type'),amount:transportMoneyNumber(v('amount')),deviceId:v('device'),reference:v('reference'),bank:v('bank'),checkNumber:v('check'),dueDate:v('due')};});
  if(total>0&&!methods.length){error.textContent='برای مبلغ قابل تسویه حداقل یک روش پرداخت مشخص کنید.';return;}
  if(total===0&&methods.length){error.textContent='برای مبلغ صفر، ردیف پرداخت ثبت نکنید.';return;}
  if(methods.some(m=>m.amount===null||m.amount<1||m.amount>1e12)){error.textContent='مبلغ هر روش باید عدد صحیح بین ۱ و ۱٬۰۰۰٬۰۰۰٬۰۰۰٬۰۰۰ ریال باشد.';return;}
  if(methods.reduce((sum,m)=>sum+m.amount,0)!==total){error.textContent='جمع روش‌های پرداخت باید دقیقاً برابر مبلغ قابل تسویه باشد.';return;}
  if(methods.some(m=>m.type==='POS'&&!m.deviceId)){error.textContent='دستگاه پوز فعال را انتخاب کنید.';return;}
  if(methods.some(m=>m.type==='CARD_TRANSFER'&&(!m.bank.trim()||!m.reference.trim()))){error.textContent='بانک مقصد و شناسه پیگیری کارت‌به‌کارت الزامی است.';return;}
  if(methods.some(m=>m.type==='CHECK'&&(!m.bank.trim()||!m.checkNumber.trim()||!m.dueDate))){error.textContent='بانک، شماره و تاریخ سررسید چک الزامی است.';return;}
  const button=f.querySelector('[type=submit]');button.disabled=true;
  try{await api('/api/sales/transport-invoices/'+encodeURIComponent(order.id)+'/close',{method:'POST',body:JSON.stringify({returns,settlementMethods:methods})});toast('پرداختی و مرجوعی ثبت شد؛ چک‌های وصول‌نشده جداگانه پیگیری می‌شوند.');if(app.salesCache)app.salesCache.fetchedAt=0;if(onClosed)await onClosed();else{stlClose();await renderSales('settlement');}}
  catch(err){error.textContent=err.message;button.disabled=false;}
 };
 recalc();
}
function invoiceHtml(o,paySel){
  const p=paySel||o.payment||{};
  // Only the recorded warehouse document or shipped service; never seal drafts.
  const sealRun=Number(p.deliveryRun)||0;
  const sealSource=o.orderType==='STORE'
    ? ([1,2].includes(sealRun)?(o.transportHandovers?.[String(sealRun)]?.document?.sealNumbers ?? o.storeRunOps?.[sealRun===1?'r1Shipment':'r2Shipment']?.sealNumbers):null)
    : ((o.warehouseCompletedAt||o.pickupHandover?.document||o.transportHandovers?.['0']?.document)?(o.pickupHandover?.document?.sealNumbers ?? o.transportHandovers?.['0']?.document?.sealNumbers ?? o.warehouseSealNumbers):null);
  const seals=Array.isArray(sealSource)?sealSource.filter(value=>typeof value==='string'&&value.trim()):[];
  const sealsHtml=seals.length?`<p class="inv38-seals" style="overflow-wrap:anywhere"><b>شماره پلمپ:</b> ${seals.map(value=>`<bdi dir="ltr">${esc(fa(value))}</bdi>`).join('، ')}</p>`:'';
  const hand=o.pickupHandover?.document||o.warehouseHandover?.document||o.transportHandovers?.[String(p.deliveryRun||0)]?.document;
  const noteCells=line=>typeof salesPrintLineCells==='function'?salesPrintLineCells(line,o._salesPrintNotes,hand?.items||hand?.lines||o.items||[]):'<td>—</td><td>—</td>';
  const notesHtml=o._salesPrintNotes?salesPrintNotesHtml(o._salesPrintNotes):'';
  const pickupDoc=o.pickupHandover?.document;
  const signatureContact=pickupDoc?.recipient?esc(pickupDoc.recipient.name||'—')+' – '+esc(pickupDoc.recipient.phone||'—'):esc((p.customerName ?? o.customer?.name) || '—')+' – '+esc((p.customerPhone ?? o.customer?.phone) || '—');
  // Order registration and business-day appointment are distinct from the
  // invoice's own issue/settlement time; missing appointments are not inferred.
  const orderDates=`<section class="inv38-order-dates" aria-label="تاریخ‌های سفارش"><p>تاریخ: <b>${o.scheduledBusinessDay?esc(dateLabel(o.scheduledBusinessDay)):'تعیین نشده'}</b></p></section>`;
  if(o.orderType==='STORE'){ // v37.6.0 — سند تحویل وزنی فروشگاه (بدون هیچ مبلغی)
    const run=p.deliveryRun||null;
    const lines=storeRunInvoiceLines(o,p); // v37.17.0 — فقط اقلام و وزن همان سرویس
    const totalKg=lines.reduce((sum,x)=>sum+Number(x.deliveredKg??0),0);
    return `<div class="inv38-sheet inv38-compact"><div class="inv38-head"><div class="inv38-brand"><img src="/logo.png" alt="بابل طیور"><div><b>بابل طیور</b><span>سند تحویل وزنی فروشگاه — بدون مبلغ</span></div></div><div class="inv38-meta"><div><span>شماره سند</span><b>${esc(fa(p.invoiceNumber||'—'))}</b></div><div><span>تاریخ ثبت سند</span><b>${esc(dt(p.verifiedAt))}</b></div><div><span>شماره سفارش</span><b>${esc(fa(o.orderNo||'—'))}${run?` · سرویس ${run===2?'دوم':'اول'}`:''}</b></div></div></div>${orderDates}<div class="inv38-rule"></div><div class="inv38-cust"><div><span>فروشگاه</span><b>${esc(o.storeName||'—')}</b></div><div><span>محل تحویل</span><b>${esc(o.dispatchPlace||'—')}</b></div><div><span>وضعیت</span><b>سند وزنی — خارج از مسیر پرداخت</b></div></div><div class="inv38-table-scroll" role="region" tabindex="0"><table class="inv38-table"><thead><tr><th>#</th><th>محصول</th><th>توضیحات انبار</th><th>توضیحات سفارش</th><th>وزن تحویلی</th></tr></thead><tbody>${lines.map((i,k)=>`<tr><td>${fa(String(k+1))}</td><td><b>${esc(i.productName||'—')}</b></td>${noteCells(i)}<td>${qty(i.deliveredKg)} کیلوگرم</td></tr>`).join('')}</tbody></table></div>${notesHtml}${sealsHtml}<div class="inv38-bottom"><div class="inv38-total"><div class="inv38-total-box"><div><span>جمع وزن محموله</span><b>${qty(totalKg)} کیلوگرم</b></div><div class="grand"><span>نوع سند</span><b>سند تحویل وزنی</b></div><div style="margin-top:6px"><small>این سند صرفاً وزن تحویل‌شده را اعلام می‌کند و ارزش ریالی ندارد.</small></div></div></div><div class="inv38-verify"><div class="inv38-verify-box"><div class="inv38-verify-grid"><div class="inv38-vitem"><span>امضاء</span><strong>${signatureContact}</strong></div></div></div></div></div></div>`;
  }
  const pendingEdit=(o.documentEdits||[]).slice().reverse().find(e=>e.paymentId===p.id&&e.status==='PENDING_SALES_REVIEW');
  const original=new Map((pendingEdit?.originalItems||[]).map(line=>[line.itemId,line]));
  const items=o.transportWorkflow===1&&Array.isArray(o.transportInvoice?.priceLines)?o.transportInvoice.priceLines.map(l=>({itemId:l.itemId,product:{name:l.productName},deliveredKg:l.deliveredKg,unitPrice:l.unitPrice,finalAmount:l.amount})):(o.items||[]).filter(i=>i.itemStatus!=='CANCELLED'&&i.itemStatus!=='OUT_OF_STOCK').map(i=>{const old=original.get(i.id),snap=pickupDoc?.items?.find(x=>x.itemId===i.id);return old?{...i,product:{...i.product,name:old.productName},deliveredKg:old.deliveredKg,finalAmount:Math.round(Number(old.deliveredKg||0)*Number(i.unitPrice||0))}:snap?{...i,product:{...i.product,name:snap.productName}}:i;});
  const noPrice=o._salesPrintNotes?.settings?.noPrice===true;
  const subtotal=items.reduce((sum,i)=>sum+n(i.finalAmount),0);
  const returns=Math.max(0,n(p.returnDeduction||0));
  const difference=n(p.totalAmount)-subtotal+returns;
  const discount=p.discountAmount != null ? n(p.discountAmount) : Math.max(0,-difference);
  const additions=p.additionsAmount != null ? n(p.additionsAmount) : Math.max(0,difference);
  const customerNameRaw=String((pickupDoc?.customerName ?? p.customerName ?? o.customer?.name)||'').trim();const customerPhoneRaw=String((pickupDoc?.customerPhone ?? p.customerPhone ?? o.customer?.phone)||'').trim();
  const customerName=esc(customerNameRaw||'—');const customerPhone=esc(customerPhoneRaw||'—');
  const recipientCandidate=pickupDoc?.recipient||null;
  const contactNameKey=value=>String(value||'').normalize('NFKC').replace(/[يى]/g,'ی').replace(/ك/g,'ک').replace(/[\u200c\u200e\u200f]/g,' ').replace(/\s+/g,' ').trim().toLocaleLowerCase();
  const contactPhoneKey=value=>String(value||'').replace(/[۰-۹]/g,d=>String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d))).replace(/[٠-٩]/g,d=>String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/\D/g,'');
  const customerNameKey=contactNameKey(customerNameRaw);
  const sameRecipientName=!!recipientCandidate&&!!customerNameKey&&contactNameKey(recipientCandidate.name)===customerNameKey;
  const sameRecipientPhone=!!recipientCandidate&&contactPhoneKey(recipientCandidate.phone)===contactPhoneKey(customerPhoneRaw);
  const recipient=sameRecipientName&&sameRecipientPhone?null:recipientCandidate;
  const distributionDelivery=o.deliveryMode==='DELIVERY'&&!recipient;
  const orderNumber=fa(String(o.orderNo||'—').replace(/^0+(?=\d)/,''));
  const invoiceNumber=fa(String(p.invoiceNumber||'—').replace(/^0+(?=\d)/,''));
  const invoiceDate=dt(p.verifiedAt||o.transportInvoice?.createdAt||o.createdAt);
  const invoiceHeaderMeta=recipient
    ? `<div><span>نام مشتری</span><b>${customerName}</b></div><div><span>شماره</span><b class="inv38-phone" dir="ltr">${customerPhone}</b></div><div><span>تحویل گیرنده</span><b>${esc(recipient.name||'—')}</b></div><div><span>شماره</span><b class="inv38-phone" dir="ltr">${esc(fa(recipient.phone||'—'))}</b></div><div><span>سفارش</span><b>${esc(orderNumber)}</b></div><div><span>فاکتور</span><b>${esc(invoiceNumber)}</b></div><div><span>تاریخ فاکتور</span><b>${esc(invoiceDate)}</b></div>`
    : distributionDelivery
      ? `<div class="inv38-distribution-contacts"><div><span>نام مشتری</span><b>${customerName}</b></div><div><span>شماره تماس</span><b class="inv38-phone" dir="ltr">${customerPhone}</b></div></div><div><span>محل ارسال</span><b>${esc(o.dispatchPlace||'—')}</b></div><div><span>شماره سفارش</span><b>${esc(orderNumber)}</b></div><div><span>شماره فاکتور</span><b>${esc(invoiceNumber)}</b></div><div><span>تاریخ فاکتور</span><b>${esc(invoiceDate)}</b></div>`
      : `<div><span>مشتری</span><b>${customerName}</b></div><div><span>تماس</span><b class="inv38-phone" dir="ltr">${customerPhone}</b></div><div><span>فاکتور</span><b>${esc(invoiceNumber)}</b></div><div><span>سفارش</span><b>${esc(orderNumber)}</b></div><div><span>${o.deliveryMode==='DELIVERY'?'تاریخ فاکتور':'تاریخ تسویه'}</span><b>${esc(invoiceDate)}</b></div>`;

  const settleLabels=Object.assign(Object.create(null),{CASH:'نقدی',POS:'پوز',CARD_TRANSFER:'کارت‌به‌کارت',CHECK:'چک',CREDIT:'معوق',EMPLOYEE_VOUCHER:'بن پرسنل',GIFT:'اهدائی',CONSUMPTION:'مصرفی'});
  const methods=Array.isArray(p.settlementMethods)?p.settlementMethods:[];
  const amountKnown=v=>(typeof v==='number'||typeof v==='string')&&String(v).trim()!==''&&Number.isSafeInteger(Number(v))&&Number(v)>=0;
  const methodsComplete=methods.length>0&&methods.every(m=>m&&settleLabels[String(m.type||'').toUpperCase()]&&amountKnown(m.amount));
  const types=[...new Set(methods.map(m=>String(m?.type||'').toUpperCase()).filter(Boolean))];
  const due=amountKnown(p.amountDue)?Number(p.amountDue):(!p.deposit&&(p.depositAmount==null||Number(p.depositAmount)===0)&&amountKnown(p.totalAmount)?Number(p.totalAmount):null);
  const depositOnly=Array.isArray(p.settlementMethods)&&methods.length===0&&due===0&&Number(p.depositAmount)>0;
  const noCollection=o.transportWorkflow===1&&Number(p.totalAmount)===0&&methods.length===0&&!Number(p.depositAmount||0);
  const settlementKind=noCollection?'بدون دریافتی؛ مرجوعی کامل':types.length>1?'ترکیبی':types.length===1?(settleLabels[types[0]]||'نامشخص'):(depositOnly?'از محل بیعانه':(settleLabels[p.settlementType]||'ثبت نشده'));
  const credit=noCollection?0:methodsComplete?methods.reduce((sum,m)=>sum+(String(m.type).toUpperCase()==='CREDIT'?Number(m.amount):0),0):(depositOnly?0:null);
  const account=p.debtAccount;
  const paid=account&&Array.isArray(account.receipts)&&account.receipts.every(r=>r&&amountKnown(r.amount)&&['CLEARED','PENDING','RETURNED','REVERSED'].includes(r.status))?account.receipts.filter(r=>r.status==='CLEARED').reduce((sum,r)=>sum+Number(r.amount),0):null;
  const adjustment=account&&Object.hasOwn(account,'adjustment')&&Number.isSafeInteger(account.adjustment)?account.adjustment:0;
  const current=account&&amountKnown(account.initial)&&paid!==null&&(Object.hasOwn(account,'adjustment')?Number.isSafeInteger(account.adjustment):paid<=Number(account.initial))?Number(account.initial)+adjustment-paid:null;
  const recordedSum=methodsComplete?methods.reduce((sum,m)=>sum+Number(m.amount),0):null;
  const checksKnown=methods.every(m=>String(m?.type||'').toUpperCase()!=='CHECK'||['CLEARED','PENDING','RETURNED','REVERSED'].includes(m.checkStatus));
  const outstandingChecks=methodsComplete&&checksKnown?methods.reduce((sum,m)=>sum+(String(m.type).toUpperCase()==='CHECK'&&m.checkStatus!=='CLEARED'?Number(m.amount):0),0):null;
  const balance=account?current:credit===null||!checksKnown?null:credit+(outstandingChecks||0);
  const paymentConsistent=recordedSum===null||due===null||recordedSum===due||Object.hasOwn(account||{},'adjustment');
  const voucherApplied=methods.filter(m=>m.type==='EMPLOYEE_VOUCHER').reduce((sum,m)=>sum+Number(m.amount||0),0);
  const collected=paymentConsistent&&balance!==null&&amountKnown(p.totalAmount)&&balance+voucherApplied<=Number(p.totalAmount)?Number(p.totalAmount)-balance-voucherApplied:null;
  const paymentRows=methods.map(m=>{
    m=m||{};const type=String(m.type||'').toUpperCase();
    return `<div class="inv38-payment-row"><span>${esc(settlementMethodLabel(m))}</span><b>${amountKnown(m.amount)?money(m.amount):'نامشخص'}</b></div>`;
  }).join('');
  const paymentBox=`<section class="inv38-payment-box" aria-label="روش‌های تسویه"><h3>روش‌های تسویه</h3>${paymentRows||'<div class="inv38-payment-empty">تراکنشی ثبت نشده است.</div>'}</section>`;
  return `<div class="inv38-sheet inv38-compact inv38-settlement${recipient?' inv38-pickup-recipient':''}${distributionDelivery?' inv38-distribution':''}"${noPrice?' data-price-free-document':''}>
  <div class="inv38-head${recipient?' inv38-pickup-header':''}"><div class="inv38-meta inv38-settlement-meta${recipient?' inv38-pickup-recipient-meta':''}${distributionDelivery?' inv38-distribution-meta':''}">${invoiceHeaderMeta}
  </div></div>${orderDates}<div class="inv38-rule"></div>

  <p class="inv38-scroll-hint">برای مشاهده همه ستون‌های اقلام، جدول را افقی پیمایش کنید.</p><div class="inv38-table-scroll" role="region" aria-label="اقلام فاکتور؛ برای مشاهده همه ستون‌ها افقی پیمایش کنید" tabindex="0"><table class="inv38-table"><thead><tr><th>#</th><th>محصول</th><th>توضیحات انبار</th><th>توضیحات سفارش</th><th>وزن تحویلی</th>${noPrice?'':'<th>فی</th><th>مبلغ</th>'}</tr></thead><tbody>${items.map((i,k)=>`<tr><td>${fa(String(k+1))}</td><td><b>${esc(i.product?.name||'—')}</b></td>${noteCells(i)}<td>${qty(i.deliveredKg)} کیلوگرم</td>${noPrice?'':`<td>${money(i.unitPrice)}</td><td>${money(i.finalAmount)}</td>`}</tr>`).join('')}</tbody></table></div>
  ${notesHtml}${sealsHtml}
  <div class="inv38-bottom ${noPrice?'inv38-no-price-bottom':'inv38-with-payments'}">${noPrice?'':`<div class="inv38-total"><div class="inv38-total-box"><div><span>جمع اقلام</span><b>${money(subtotal)}</b></div><div><span>تخفیفات</span><b>${money(discount)}</b></div><div><span>اضافات</span><b>${money(additions)}</b></div>${returns?`<div><span>کسر مرجوعی</span><b>${money(returns)}</b></div>`:''}${p.writeOffType?`<div><span>کسر ${esc(settleLabels[p.writeOffType]||'')}</span><b>${money(p.writeOffAmount)}</b></div>`:''}${p.deposit?`<div><span>بیعانه دریافت‌شده (${esc(({CASH:'نقدی',POS:'پوز',CARD_TRANSFER:'کارت‌به‌کارت'})[p.deposit?.type]||'')})${p.deposit?.reference?` • پیگیری ${esc(p.deposit.reference)}`:''}</span><b>${money(p.deposit.amount)}</b></div>${p.deposit.refundedAmount?`<div><span>استرداد دستی بیعانه</span><b>${money(p.deposit.refundedAmount)}</b></div>`:''}<div><span>بیعانه لحاظ‌شده</span><b>${money(p.depositAmount)}</b></div>${p.depositExcessAmount?`<div><span>بستانکاری اضافه‌بیعانه</span><b>${money(p.depositExcessAmount)}</b></div>`:''}<div><span>مانده پس از کسر بیعانه (پیش از تسویه)</span><b>${amountKnown(p.amountDue)?money(p.amountDue):'نامشخص'}</b></div>`:''}<div class="grand"><span>مبلغ نهایی</span><b>${money(p.totalAmount)}</b></div><div class="inv38-collected"><span>مبلغ پرداختی</span><b>${collected===null?'نامشخص':money(collected)}</b></div><div class="inv38-payment-balance"><span>${balance!==null&&balance<0?'بستانکار':'مانده حساب'}</span><b>${balance===null?'نامشخص':money(Math.abs(balance))}</b></div>${!paymentConsistent?'<small class="inv38-payment-note">جمع روش‌های ثبت‌شده با مبلغ قابل تسویه یکسان نیست؛ بررسی لازم است.</small>':''}</div></div>
  ${paymentBox}`}
  <div class="inv38-verify">
    ${o.deliveryMode==='DELIVERY'?transportDeliverySignatureHtml(customerNameRaw,!!p.writeOffType):`<div class="inv38-verify-box inv38-customer-ack"><p class="inv38-delivery-declaration">اینجانب <strong>${esc(String(recipientCandidate?.name||customerNameRaw||'—').trim()||'—')}</strong> اقلام فوق را صحیح و سالم ${p.writeOffType?'تحویل گرفته‌ام.':'تحویل گرفته و اقلام تحویلی به صورت امانت تا زمان پرداخت مبلغی ریالی آن نزد اینجانب می‌باشد.'}</p><div class="inv38-verify-grid"><div class="inv38-vitem"><span>${recipient?'امضاء تحویل‌گیرنده':'امضاء'}</span><strong>${signatureContact}</strong></div></div></div>`}
  </div>
  </div>
  </div>`;
}
async function printInvoice(id,run){return openInvoicePrint(id,run)}

/* ---------------- چاپ گزارش مدیریتی (v38) ---------------- */
document.addEventListener('click',async e=>{
  const el=e.target.closest('[data-action="rp38-print"]'); if(!el)return;
  try{
    const d=await api('/api/reports'); const remote=d.remote||{};
    BTPrintFrame.html(BTPrintDigits.documentHtml(`<!doctype html><html lang="fa" dir="rtl"><head><meta charset="utf-8"><link rel="stylesheet" href="/fonts.css"><title>گزارش مدیریتی بابل طیور</title><link rel="stylesheet" href="/design.css"><style>html{background:#fff}body{margin:0;padding:22px;background:#fff}@media print{body{padding:0}}</style></head><body>
    <div class="inv38-sheet">
      <div class="rpt38-head"><div class="inv38-brand"><img src="/logo.png" alt="بابل طیور"><div><h1>گزارش مدیریتی بابل طیور</h1><p>${esc(todayText())} • سامانه یکپارچه عملیات مشتریان</p></div></div></div>
      <div class="inv38-rule"></div>
      <div class="rpt38-kpis">
        <div><span>ورودی امروز</span><strong>${qty(d.gate?.today||0)}</strong></div>
        <div><span>سفارش‌های امروز</span><strong>${qty(d.sales?.todayOrders||0)}</strong></div>
        <div><span>درآمد ثبت‌شده</span><strong>${esc(moneyCompact(d.finance?.revenue||0))}</strong></div>
        <div><span>غیرحضوری آینده</span><strong>${qty(remote.scheduled||0)}</strong></div>
      </div>
      <h2 class="rpt38-h2">برنامه سفارش‌های غیرحضوری</h2>
      <table class="rpt38-table"><thead><tr><th>تاریخ</th><th>تعداد سفارش</th></tr></thead><tbody>${(remote.byDate||[]).map(x=>`<tr><td>${esc(dateLabel(x.date))}</td><td>${qty(x.count)}</td></tr>`).join('')||'<tr><td colspan="2">موردی ثبت نشده است.</td></tr>'}</tbody></table>
      <h2 class="rpt38-h2">ورودی بر اساس محله</h2>
      <table class="rpt38-table"><thead><tr><th>محله</th><th>تعداد مراجعه</th></tr></thead><tbody>${(d.gate.byDistrict||[]).map(x=>`<tr><td>${esc(x.district)}</td><td>${qty(x.count)}</td></tr>`).join('')||'<tr><td colspan="2">موردی ثبت نشده است.</td></tr>'}</tbody></table>
      <div class="inv38-foot">بابل طیور • گزارش داخلی • ${esc(todayText())}</div>
    </div>
    <script src="/print-ready.js"><\/script></body></html>`));
    }catch(err){toast(err.message)}
});
/* Independent inter-store transfer cartables. Amounts are handwritten, never catalog prices. */
const transferStatus={PENDING_RECEIPT:'در انتظار دریافت فیزیکی مقصد',PENDING_SALES:'در انتظار تأیید فروش',PENDING_WAREHOUSE:'در انتظار تأیید انبار',RETURNED:'بازگشت برای اصلاح',COMPLETED:'تأیید نهایی انبار'};
const transferEvent={CREATED:'ثبت حواله',RECEIVED:'تأیید دریافت فیزیکی مقصد',SALES_APPROVED:'تأیید فروش',WAREHOUSE_APPROVED:'تأیید انبار',RETURNED:'بازگشت برای اصلاح',REVISED:'اصلاح و ارسال مجدد'};
// Classify by the current revision. An approval of an earlier revision must
// not make a corrected, not-yet-reviewed document appear approved.
function transferRoleSection(t,role){
 if(role==='sales' && ['PENDING_WAREHOUSE','COMPLETED'].includes(t.status))return 'approved';
 if(role==='warehouse' && t.status==='COMPLETED')return 'approved';
 const action=role==='sales'?'SALES_APPROVED':'WAREHOUSE_APPROVED';
 return (t.history||[]).some(h=>h.action===action&&Number(h.revision)===Number(t.revision))?'approved':'incoming';
}
// Format only valid numbers; never discard letters, decimals or malformed pasted
// grouping from a financial value. The server remains the final validator.
function transferFormatPrice(value,allowRegroup=false){
 const raw=en(String(value??''));
 if(!raw)return '';
 if(!/^(?:\d+|\d{1,3}(?:[,٬]\d{3})+)$/.test(raw)&&!(allowRegroup&&/^[\d,٬]+$/.test(raw)))return fa(raw);
 const digits=raw.replace(/[,٬]/g,'');
 return fa(digits.replace(/\B(?=(\d{3})+(?!\d))/g,'٬'));
}
function transferPriceInput(input,event){
 const original=input.value, position=input.selectionStart??original.length;
 const typedDigit=event.inputType==='insertText'&&/^[0-9۰-۹٠-٩]$/.test(event.data||'');
 const deleting=String(event.inputType||'').startsWith('delete');
 const formatted=transferFormatPrice(original,input._transferPriceValid!==false&&(typedDigit||deleting));
 input._transferPriceValid=formatted===''||/^(?:[۰-۹]+|[۰-۹]{1,3}(?:٬[۰-۹]{3})+)$/.test(formatted);
 if(formatted===original)return;
 const digitsBefore=en(original.slice(0,position)).replace(/[^0-9]/g,'').length;
 input.value=formatted;
 if(input._transferPriceValid){let offset=0,count=0;while(offset<formatted.length&&count<digitsBefore){if(/[۰-۹]/.test(formatted[offset]))count++;offset++;}input.setSelectionRange(offset,offset);}
 else input.setSelectionRange(position,position);
}

async function renderStoreTransfers(){
 $('#content').innerHTML=`<div class="transfer-workspace"><section class="sd-panel"><div class="sd-pad st38-hero"><div class="sd-head-main"><span class="sd-head-ico">${icon('truck',20)}</span><div><h2>جابجایی فروشگاه</h2><p>ثبت حواله برای شعبه یا مشتری و پیگیری بررسی فروش و انبار</p></div></div><div class="st38-hero-badge"><span>${esc(app.user.storeName||app.user.fullName||'فروشگاه')}</span><small>دسترسی اختصاصی فروشگاه</small></div></div></section><section class="sd-panel transfer-panel"><div data-transfer-panel></div></section></div>`;
 await transferMount($('#content [data-transfer-panel]'),'store');
}
function transferRows(items){return (items||[]).map((i,k)=>`<tr><td data-label="ردیف">${qty(k+1)}</td><td data-label="محصول">${esc(i.productName)}</td><td data-label="مقدار">${qty(i.kg)} کیلوگرم</td><td data-label="فی">${money(i.price)}</td><td data-label="مبلغ">${money(i.amount)}</td><td data-label="توضیحات">${esc(i.description||'—')}</td></tr>`).join('');}
function transferDestinationLabel(t){return t.destinationType==='CUSTOMER'?'گیرنده مشتری':'فروشگاه مقصد';}
function transferDetails(t){
 const total=(t.items||[]).reduce((s,i)=>s+Number(i.amount||0),0);
 return `<h3>حواله ${esc(fa(t.number))}</h3><p><b>فرستنده:</b> ${esc(fa(t.sourceName))} &nbsp; ← &nbsp; <b>${transferDestinationLabel(t)}:</b> ${esc(fa(t.destinationName))} &nbsp; | &nbsp; <b>تاریخ ارسال:</b> ${esc(dateLabel(t.sendDate))}</p><p><b>وضعیت:</b> ${esc(transferStatus[t.status]||t.status)} — نسخه ${qty(t.revision)}</p>${t.destinationType==='CUSTOMER'?'<p>دریافت فیزیکی مشتری در این گردش ثبت یا تأیید نمی‌شود.</p>':''}<div class="bt-table-wrap"><table class="bt-table"><thead><tr><th>ردیف</th><th>محصول</th><th>مقدار</th><th>فی</th><th>مبلغ</th><th>توضیحات ردیف</th></tr></thead><tbody>${transferRows(t.items)}</tbody></table></div><p><b>جمع کل: ${money(total)}</b>${t.notes?` — توضیحات: ${esc(t.notes)}`:''}</p><details><summary>سوابق جابجایی و اصلاحات</summary>${t.legacyNumber?`<p>شماره قبلی حواله: <b dir="ltr">${esc(fa(t.legacyNumber))}</b> (برای تطبیق با اسناد قبلی)</p>`:''}<ol>${(t.history||[]).map(h=>`<li>${esc(transferEvent[h.action]||h.action)} — نسخه ${qty(h.revision)} — ${esc(h.name)} — ${esc(formatDateTime24(h.at))}${h.reason?' — دلیل: '+esc(h.reason):''}${h.before?`<details><summary>اقلام پیش از اصلاح</summary>${h.before.destinationName?`<p>گیرنده قبلی: ${esc(fa(h.before.destinationName))}</p>`:''}<table class="bt-table"><thead><tr><th>ردیف</th><th>محصول</th><th>مقدار</th><th>فی</th><th>مبلغ</th><th>توضیحات ردیف</th></tr></thead><tbody>${transferRows(h.before.items)}</tbody></table></details>`:''}</li>`).join('')}</ol></details>`;
}
function transferPrint(t){
 const sum=(t.items||[]).reduce((s,i)=>s+Number(i.amount||0),0);
 const html=`<!doctype html><html lang="fa" dir="rtl"><head><meta charset="utf-8"><link rel="stylesheet" href="/fonts.css"><title>حواله جابجایی ${esc(t.number)}</title><style>@page{size:A4;margin:12mm}body{font-family:Vazirmatn,Tahoma,sans-serif;font-size:11pt;color:#111}h1{text-align:center;font-size:16pt;border:1px solid #333;padding:10px}.meta{table-layout:fixed;margin:0}.meta td{text-align:right;width:50%;padding:9px}table{width:100%;border-collapse:collapse;margin:15px 0}td,th{border:1px solid #333;padding:7px;text-align:center;overflow-wrap:anywhere}thead{display:table-header-group}tr{break-inside:avoid}th{background:#eee}.note{font-size:9pt;margin-top:16px}</style></head><body><h1>${t.destinationType==='CUSTOMER'?'حواله جابجایی محصول فروشگاه':'حواله جابجایی محصول بین فروشگاه‌ها'}</h1><table class="meta" aria-label="مشخصات حواله"><tbody><tr><td>شماره حواله: <b dir="ltr">${esc(fa(t.number))}</b></td><td>تاریخ ارسال: <b dir="ltr">${esc(dateLabel(t.sendDate))}</b></td></tr><tr><td>فروشگاه مبدا: ${esc(fa(t.sourceName))}</td><td>${transferDestinationLabel(t)}: ${esc(fa(t.destinationName))}</td></tr></tbody></table><table><thead><tr><th>ردیف</th><th>نام محصول</th><th>مقدار (کیلوگرم)</th><th>فی (ریال)</th><th>مبلغ (ریال)</th><th>توضیحات ردیف</th></tr></thead><tbody>${(t.items||[]).map((i,k)=>`<tr><td>${qty(k+1)}</td><td>${esc(i.productName)}</td><td>${qty(i.kg)}</td><td>${esc(money(i.price).replace(' ریال',''))}</td><td>${esc(money(i.amount).replace(' ریال',''))}</td><td>${esc(i.description||'—')}</td></tr>`).join('')}<tr><th colspan="4">جمع کل (ریال)</th><th>${esc(money(sum).replace(' ریال',''))}</th><th></th></tr></tbody></table><p>توضیحات: ${esc(t.notes||'—')}</p><p class="note">این سند به‌تنهایی ثبت موجودی یا حسابداری ایجاد نمی‌کند.</p><script src="/print-ready.js"><\/script></body></html>`;
 return BTPrintFrame.html(BTPrintDigits.documentHtml(html));
}
async function transferMount(host,role){
 if(!host)return;
 const token=host._transferToken=Symbol();host._transferLoading=true;host._transferRefresh=null;host.innerHTML='<p>در حال دریافت جابجایی‌ها…</p>';
 try{
  const [data,branches]=await Promise.all([api(`/api/${role}/transfers`),role==='store'?api('/api/store/transfer-branches'):null]);
  if(!host.isConnected||host._transferToken!==token)return;
  let all=data.transfers||[];let tab=role==='store'?(app.transferStoreTab||'create'):(role==='sales'?app.transferSalesTab:app.transferWarehouseTab)||'incoming';let editing=null;
  const currentId=branches?.source?.id;
  function rowForm(item={},index=0){
   const number=fa(index+1);
   return `<tr data-transfer-line data-product-id="${esc(item.productId||'')}"><td data-label="ردیف"><span class="sd-line-no" data-transfer-number>${number}</span></td><td data-label="محصول"><div class="sd-line-cell cell-product draft-product transfer-product"><div class="input-shell"><span>${icon('search',15)}</span><input data-transfer-product-search value="${esc(item.productName||'')}" placeholder="محصول (نام/کد سریع)" autocomplete="off" aria-label="محصول" role="combobox" aria-expanded="false"></div><div class="product-suggest" data-transfer-suggest></div></div></td><td data-label="مقدار (کیلوگرم)"><div class="sd-line-cell"><div class="input-shell"><input data-kg type="text" dir="ltr" inputmode="decimal" required value="${esc(fa(String(item.kg??'')).replace(/\./g,'٫'))}" placeholder="مقدار" aria-label="مقدار (کیلوگرم)"></div></div></td><td data-label="فی (ریال)"><div class="sd-line-cell"><div class="input-shell"><input data-price type="text" dir="ltr" inputmode="numeric" required value="${esc(transferFormatPrice(item.price??''))}" placeholder="فی" aria-label="فی (ریال)"></div></div></td><td data-label="توضیحات"><div class="sd-line-cell"><div class="input-shell"><input data-transfer-description type="text" maxlength="500" value="${esc(item.description||'')}" placeholder="توضیح (اختیاری)" aria-label="توضیحات ردیف"></div></div></td><td data-label="عملیات"><button type="button" class="sd-line-del" data-transfer-remove aria-label="حذف محصول">${icon('trash',15)}</button></td></tr>`;
  }
  function numberLines(){host.querySelectorAll('[data-transfer-line]').forEach((row,i)=>{row.querySelector('[data-transfer-number]').textContent=fa(i+1);});}
  function form(t){
   const source=t?{id:t.sourceBranchId,name:t.sourceName}:branches.source;
   const options=branches.branches.filter(b=>b.id!==currentId);
   const customer=t?.destinationType==='CUSTOMER';
   return `<div class="sd-head"><div class="sd-head-main"><span class="sd-head-ico">${icon('plus',19)}</span><div><h2>${t?'اصلاح حواله '+esc(fa(t.number)):'ثبت جابجایی جدید'}</h2><p>${t?(customer?'پس از اصلاح، حواله دوباره به فروش ارسال می‌شود؛ دریافت فیزیکی مشتری ثبت نمی‌شود.':'پس از اصلاح، مقصد دوباره دریافت فیزیکی را تأیید می‌کند؛ سابقه محفوظ است.'):'مبدأ، گیرنده، تاریخ و اقلام را وارد کنید. شعبه مقصد دریافت فیزیکی را تأیید می‌کند؛ برای مشتری این مرحله وجود ندارد.'}</p></div></div></div><form data-transfer-form><div class="sd-pad transfer-meta"><div class="field"><label>فروشگاه فرستنده</label><div class="input-shell">${source?`<input value="${esc(fa(source.name))}" readonly>`:`<select name="sourceBranchId" required><option value="">انتخاب فرستنده</option>${branches.branches.map(b=>`<option value="${esc(b.id)}">${esc(fa(b.name))}</option>`).join('')}</select>`}</div></div><div class="field"><label for="transferDestinationType">نوع گیرنده</label><div class="input-shell"><select id="transferDestinationType" name="destinationType" ${t?'disabled':''}><option value="BRANCH" ${!customer?'selected':''}>شعبه‌های فروشگاه</option><option value="CUSTOMER" ${customer?'selected':''}>گیرنده مشتری</option></select></div></div><div class="field" data-transfer-branch-field ${customer?'hidden':''}><label for="transferDestinationBranch">شعبه مقصد</label><div class="input-shell">${t&&!customer?`<input id="transferDestinationBranch" value="${esc(fa(t.destinationName))}" readonly>`:`<select id="transferDestinationBranch" name="destinationBranchId" ${customer?'disabled':'required'}><option value="">انتخاب مقصد</option>${options.map(b=>`<option value="${esc(b.id)}">${esc(fa(b.name))}</option>`).join('')}</select>`}</div>${!t&&!options.length?'<small class="transfer-help" role="status">فروشگاه فعال دیگری پیدا نشد. از مدیر بخواهید حساب فروشگاه مقصد و اتصال شعبه را بررسی کند.</small>':''}</div><div class="field" data-transfer-customer-field ${customer?'':'hidden'}><label for="transferCustomerName">نام مشتری گیرنده</label><div class="input-shell"><input id="transferCustomerName" name="customerName" maxlength="200" value="${customer?esc(t.destinationName):''}" ${customer?'required':'disabled'}></div><small class="transfer-help">دریافت فیزیکی مشتری در این گردش ثبت نمی‌شود؛ حواله مستقیماً برای بررسی به فروش ارسال می‌شود.</small></div><div class="field"><label>تاریخ ارسال</label><div class="input-shell"><input id="transferSendDate" name="sendDate" type="date" value="${esc(t?.sendDate||today())}" required></div></div></div><div class="sd-lines-head"><div><h3>محصولات جابجایی</h3><p>جستجو با نام یا کد سریع؛ مقدار فقط کیلوگرم و فی به ریال است.</p></div></div><div class="sd-lines-body"><div class="bt-table-wrap draft-lines-wrap transfer-lines-wrap"><table class="bt-table draft-lines-table transfer-lines-table"><caption class="bt-caption">محصولات جابجایی</caption><thead><tr>${['ردیف','محصول','مقدار (کیلوگرم)','فی (ریال)','توضیحات','عملیات'].map(label=>`<th scope="col">${label}</th>`).join('')}</tr></thead><tbody data-transfer-lines>${(t?.items?.length?t.items:[{}]).map(rowForm).join('')}</tbody></table></div><button type="button" class="btn btn-secondary" data-transfer-add>${icon('plus',15)} افزودن محصول</button><div class="field transfer-notes"><label>توضیحات</label><textarea name="notes" maxlength="1000" rows="2" placeholder="توضیحات حواله (اختیاری)">${esc(t?.notes||'')}</textarea></div></div><div class="sd-submit-bar"><div><strong>بدون تغییر موجودی و حسابداری</strong><small>فی از قیمت محصولات سامانه دریافت نمی‌شود.</small></div><div><button type="submit" class="btn btn-primary"><span data-transfer-submit-text>${t?(customer?'ثبت اصلاح و ارسال به فروش':'ثبت اصلاح و ارسال به مقصد'):'ثبت و ارسال به مقصد'}</span></button>${t?' <button type="button" class="btn btn-secondary" data-transfer-cancel>انصراف</button>':''}</div></div></form>`;
  }
  function list(rows){return `<div class="bt-table-wrap"><table class="bt-table"><thead><tr><th>شماره حواله</th><th>فرستنده</th><th>مقصد</th><th>تاریخ ارسال</th><th>وضعیت</th><th>عملیات</th></tr></thead><tbody>${rows.map(t=>`<tr><td>${esc(fa(t.number))}</td><td>${esc(fa(t.sourceName))}</td><td>${esc(fa(t.destinationName))}</td><td>${esc(dateLabel(t.sendDate))}</td><td>${esc(transferStatus[t.status]||t.status)}</td><td><button type="button" class="btn btn-secondary" data-transfer-open="${esc(t.id)}">جزئیات</button></td></tr>`).join('')||'<tr><td colspan="6">جابجایی برای نمایش وجود ندارد.</td></tr>'}</tbody></table></div>`;}
  function paint(){
   if(role==='store'){
    const incoming=all.filter(t=>t.destinationBranchId&&(!currentId||currentId===t.destinationBranchId)),sent=all.filter(t=>!currentId||currentId===t.sourceBranchId);
    host.innerHTML=`<nav class="store-delivery-tabs transfer-tabs" aria-label="بخش‌های جابجایی">${[['create','ثبت جابجایی'],['incoming','دریافتی'],['sent','ارسال‌شده']].map(([id,label])=>`<button type="button" class="${tab===id?'active':''}" data-transfer-tab="${id}" aria-pressed="${tab===id}">${label}</button>`).join('')}</nav><div data-transfer-body>${editing?form(editing):tab==='create'?form(null):list(tab==='incoming'?incoming:sent)}</div>`;
   }else {
    const approved=all.filter(t=>transferRoleSection(t,role)==='approved');
    const pending=all.filter(t=>t.status===(role==='sales'?'PENDING_SALES':'PENDING_WAREHOUSE'));
    const other=all.filter(t=>transferRoleSection(t,role)==='incoming'&&!pending.includes(t));
    host.innerHTML=`<div class="transfer-role-layout"><nav class="store-delivery-tabs transfer-role-tabs" role="tablist" aria-orientation="horizontal" aria-label="بخش‌های جابجایی">${[['incoming','ورودی',pending.length],['approved','تأیید شده',approved.length]].map(([id,label,count])=>`<button type="button" role="tab" class="${tab===id?'active':''}" data-transfer-tab="${id}" aria-selected="${tab===id}"><span>${label}</span><b>${qty(count)}</b></button>`).join('')}</nav><section class="transfer-role-panel" role="tabpanel"><h2>${tab==='approved'?'جابجایی‌های تأیید شده':'جابجایی‌های ورودی'}</h2><p>${tab==='approved'?'حواله‌های تأییدشده در همین مرحله و وضعیت فعلی آن‌ها.':'حواله‌های در انتظار بررسی این کارتابل.'}</p>${tab==='approved'?list(approved):list(pending)}${tab==='incoming'&&other.length?`<h3>سایر حواله‌های در انتظار اصلاح یا بررسی</h3><p>این موارد فعلاً برای تأیید این کارتابل آماده نیستند.</p>${list(other)}`:''}</section></div>`;
   }
  }
  paint();
  if(role==='sales'||role==='warehouse'){
   let snapshot=JSON.stringify(all),busy=false;
   host._transferRefresh=async()=>{
    if(busy||!host.isConnected||host._transferToken!==token)return;
    busy=true;
    try{
     const data=await api(`/api/${role}/transfers`);
     if(!host.isConnected||host._transferToken!==token)return;
     const next=data.transfers||[],signature=JSON.stringify(next);
     if(signature!==snapshot){all=next;snapshot=signature;paint();}
     host.querySelector('[data-transfer-refresh-warning]')?.remove();
    }catch(err){
     if(!host.isConnected||host._transferToken!==token)return;
     let warning=host.querySelector('[data-transfer-refresh-warning]');
     if(!warning){warning=document.createElement('p');warning.dataset.transferRefreshWarning='1';warning.className='notice';warning.setAttribute('role','alert');host.prepend(warning);}
     warning.textContent='نوسازی جابجایی‌ها ناموفق بود؛ اطلاعات نمایش‌داده‌شده ممکن است قدیمی باشد. تلاش دوباره خودکار انجام می‌شود.';
    }finally{busy=false;}
   };
  }
  host.onclick=async e=>{
   const el=e.target.closest('button');if(!el)return;
   if(el.hasAttribute('data-transfer-pick')){const line=el.closest('[data-transfer-line]'),inp=line.querySelector('[data-transfer-product-search]'),state=productSearchStates.get(inp);if(state){clearTimeout(state.timer);state.seq++;state.pending=false;}line.dataset.productId=el.dataset.productId;inp.value=el.dataset.label;inp.setAttribute('aria-expanded','false');line.querySelector('[data-transfer-suggest]').innerHTML='';line.querySelector('[data-kg]').focus();return;}
   if(el.dataset.transferTab){tab=el.dataset.transferTab;if(role==='store')app.transferStoreTab=tab;else if(role==='sales')app.transferSalesTab=tab;else app.transferWarehouseTab=tab;editing=null;paint();return;}
   if(el.hasAttribute('data-transfer-add')){host.querySelector('[data-transfer-lines]').insertAdjacentHTML('beforeend',rowForm({},host.querySelectorAll('[data-transfer-line]').length));numberLines();return;}
   if(el.hasAttribute('data-transfer-remove')){if(host.querySelectorAll('[data-transfer-line]').length>1){el.closest('[data-transfer-line]').remove();numberLines();}else toast('حداقل یک محصول لازم است.');return;}
   if(el.hasAttribute('data-transfer-cancel')){editing=null;paint();return;}
   const t=all.find(x=>x.id===el.dataset.transferOpen);if(!t)return;
   const canReview=(role==='store'&&t.status==='PENDING_RECEIPT'&&(!currentId||currentId===t.destinationBranchId))||(role==='sales'&&t.status==='PENDING_SALES')||(role==='warehouse'&&t.status==='PENDING_WAREHOUSE');
   const canEdit=role==='store'&&t.status==='RETURNED'&&(!currentId||currentId===t.sourceBranchId);
   openModal('جزئیات جابجایی',transferDetails(t)+`<div class="modal-actions bt-standard-actions">${canEdit?'<button type="button" class="btn btn-primary" data-tr-modal="edit">اصلاح حواله</button>':''}${canReview?`<button type="button" class="btn btn-secondary" data-tr-modal="return">بازگشت برای اصلاح</button><button type="button" class="btn btn-primary" data-tr-modal="approve">${role==='store'?'تأیید دریافت فیزیکی':role==='sales'?'تأیید فروش':'تأیید انبار و چاپ'}</button>`:''}${t.status==='COMPLETED'&&role!=='store'?'<button type="button" class="btn btn-primary" data-tr-modal="print">چاپ حواله</button>':''}<button type="button" class="btn btn-secondary" data-action="close-modal">بستن</button></div>`);
   $('#modal [data-tr-modal="edit"]')?.addEventListener('click',()=>{closeModal();tab=app.transferStoreTab='sent';editing=t;paint();});
   $('#modal [data-tr-modal="print"]')?.addEventListener('click',()=>transferPrint(t));
   for(const action of ['return','approve'])$('#modal [data-tr-modal="'+action+'"]')?.addEventListener('click',async ev=>{
    let reason='';if(action==='return'){reason=prompt('دلیل بازگشت برای اصلاح را وارد کنید:')||'';if(!reason.trim())return toast('دلیل بازگشت الزامی است.');}
    else if(!confirm(role==='store'?'آیا کالاهای این نسخه را واقعاً و به‌صورت فیزیکی دریافت کرده‌اید؟':role==='warehouse'?'حواله تأیید نهایی شود؟':'حواله تأیید و به انبار ارسال شود؟'))return;
    ev.currentTarget.disabled=true;try{const result=await api(`/api/${role}/transfers/${encodeURIComponent(t.id)}/review`,{method:'POST',body:JSON.stringify({revision:t.revision,decision:action==='return'?'RETURN':'APPROVE',reason,physicalReceipt:role==='store'&&action==='approve'})});closeModal();toast(action==='return'?'حواله برای اصلاح برگشت داده شد.':'تأیید ثبت شد.');if(role==='warehouse'&&action==='approve')transferPrint(result.transfer);await transferMount(host,role);await refreshIndicators();}catch(err){ev.currentTarget.disabled=false;toast(err.message);}
   });
  };
  host.oninput=e=>{if(e.isComposing)return;if(e.target.matches('[data-price]')){transferPriceInput(e.target,e);return;}if(e.target.matches('[data-kg]')){const inp=e.target,start=inp.selectionStart,end=inp.selectionEnd;inp.value=fa(en(inp.value)).replace(/\./g,'٫');inp.setSelectionRange(start,end);return;}const inp=e.target.closest('[data-transfer-product-search]');if(!inp)return;if(/^[0-9۰-۹٠-٩]+$/.test(inp.value)){const start=inp.selectionStart,end=inp.selectionEnd;inp.value=fa(en(inp.value));inp.setSelectionRange(start,end);}const line=inp.closest('[data-transfer-line]'),box=line.querySelector('[data-transfer-suggest]');line.dataset.productId='';searchProductOptions(inp,box,inp.value,p=>`<button type="button" class="op-product-option" data-transfer-pick data-product-id="${esc(p.id)}" data-label="${esc(p.name)}"><span><b>${esc(p.name)}</b><small>کد سریع ${esc(fa(p.quickCode||'—'))}</small></span>${icon('check',16)}</button>`);};
  host.onchange=e=>{
   if(e.target.name==='destinationType'){
    const customer=e.target.value==='CUSTOMER',branchField=host.querySelector('[data-transfer-branch-field]'),customerField=host.querySelector('[data-transfer-customer-field]');
    branchField.hidden=customer;customerField.hidden=!customer;
    const dest=branchField.querySelector('[name="destinationBranchId"]'),name=customerField.querySelector('[name="customerName"]');
    if(dest){dest.disabled=customer;dest.required=!customer;}name.disabled=!customer;name.required=customer;
    host.querySelector('[data-transfer-submit-text]').textContent=customer?'ثبت و ارسال به فروش':'ثبت و ارسال به مقصد';
    return;
   }
   if(e.target.name!=='sourceBranchId')return;const dest=host.querySelector('[name="destinationBranchId"]');if(!dest)return;for(const option of dest.options)if(option.value)option.disabled=option.value===e.target.value;if(dest.value===e.target.value)dest.value='';
  };
  host.onsubmit=async e=>{
   if(!e.target.matches('[data-transfer-form]'))return;e.preventDefault();const f=e.target;const values=Object.fromEntries(new FormData(f));const dateInput=f.querySelector('#transferSendDate');const dateVisible=dateInput.previousElementSibling;values.sendDate=dateVisible?.classList.contains('ui-jdate')?jalaliToIso(dateVisible.value):dateInput.value;if(!values.sendDate)return toast('تاریخ ارسال معتبر را وارد کنید.');if(editing)values.revision=editing.revision;values.items=[...f.querySelectorAll('[data-transfer-line]')].map(r=>({productId:r.dataset.productId||'',kg:r.querySelector('[data-kg]').value,price:r.querySelector('[data-price]').value,description:r.querySelector('[data-transfer-description]').value,unit:'کیلوگرم'}));
   if(values.items.some(i=>!i.productId))return toast('برای هر ردیف، محصول را از فهرست جستجو انتخاب کنید.');
   const btn=e.submitter;if(btn)btn.disabled=true;try{await api('/api/store/transfers'+(editing?'/'+encodeURIComponent(editing.id):''),{method:editing?'PUT':'POST',body:JSON.stringify(values)});toast((editing?.destinationType==='CUSTOMER'||values.destinationType==='CUSTOMER')?'حواله برای بررسی فروش ارسال شد؛ دریافت فیزیکی ثبت نشد.':editing?'اصلاح ثبت و برای مقصد ارسال شد.':'حواله برای مقصد ثبت شد.');app.transferStoreTab='sent';await transferMount(host,role);await refreshIndicators();}catch(err){if(btn)btn.disabled=false;toast(err.message);}
  };
 }catch(err){if(host.isConnected&&host._transferToken===token)host.innerHTML=`<p role="alert">خطا در دریافت جابجایی‌ها: ${esc(err.message)}</p>`;}
 finally{if(host._transferToken===token)host._transferLoading=false;}
}
// Each settlement list is independently paged on the server. Never put these
// partial results in salesCache: other sales panes require its complete data.
function salesSettlementNewList(){return {records:[],offset:0,total:0,revision:'',loading:false,error:'',generation:0,loaded:false};}
function salesSettlementStart(){
 const previous=app.salesSettlementPages;
 if(previous)for(const list of Object.values(previous.lists))list.generation++;
 app.salesSettlementPages={lists:{pending:salesSettlementNewList(),'no-goods':salesSettlementNewList(),issued:salesSettlementNewList()}};
 const pane=app.salesV29.panes?.settlement;if(!pane)return;
 for(const [kind,selector] of [['pending','.v26-settlement-list'],['no-goods','.sales-no-goods-list'],['issued','.v26-invoice-list']]){
  const host=pane.querySelector(selector);if(!host)continue;
  let controls=host.nextElementSibling;
  if(!controls||controls.dataset.settlementPages!==kind){controls=document.createElement('div');controls.dataset.settlementPages=kind;controls.style.cssText='padding:8px;text-align:center';host.after(controls);}
  controls.onclick=()=>{if(app.salesSettlementPages?.lists[kind]?.error)salesSettlementReload(kind);else void salesSettlementLoad(kind);};
 }
 if(!app.salesSettlementScrollHandler){
  app.salesSettlementScrollHandler=event=>{
   if(app.page!=='sales'||app.sub.sales!=='settlement')return;
   const pane=app.salesV29.panes?.settlement;if(!pane?.isConnected)return;
   for(const kind of ['pending','no-goods','issued']){
    const list=app.salesSettlementPages?.lists[kind],control=pane.querySelector(`[data-settlement-pages="${kind}"]`);
    const queue=pane.querySelector('.v26-settlement-list');
    if(event.target===queue){
     if(kind==='pending'&&queue.scrollTop+queue.clientHeight>=queue.scrollHeight-40&&list?.loaded&&!list.loading&&!list.error&&list.offset<list.total)void salesSettlementLoad(kind);
     continue;
    }
    if(list?.loaded&&!list.loading&&!list.error&&list.offset<list.total&&control){const box=control.getBoundingClientRect();if(box.top<innerHeight+160&&box.bottom>=0)void salesSettlementLoad(kind);}
   }
  };
  window.addEventListener('scroll',app.salesSettlementScrollHandler,true);
 }
 salesSettlementPaint();
 void salesLineCancellationQueue();
 for(const kind of ['pending','no-goods','issued'])void salesSettlementLoad(kind);
}
function salesSettlementUrl(kind,offset,revision='',limit=10){
 const params=new URLSearchParams({kind,offset:String(offset),limit:String(limit)});
 if(limit>10)params.set('refreshBatch','1');
 if(revision)params.set('revision',revision);
 if(kind==='issued')for(const key of ['q','from','to'])if(app.salesIssuedFilter?.[key])params.set(key,app.salesIssuedFilter[key]);
 return '/api/sales/settlement?'+params;
}
function salesSettlementKey(record){return record.order.id+'|'+(record.transport?'transport':record.paymentId||'order');}
async function salesSettlementLoad(kind){
 const state=app.salesSettlementPages,list=state?.lists[kind];if(!list||list.loading||(list.loaded&&!list.error&&list.offset>=list.total))return;
 const generation=++list.generation,offset=list.offset;list.loading=true;list.error='';salesSettlementPaint();
 try{
  const page=await api(salesSettlementUrl(kind,offset,offset?list.revision:''));
  if(app.salesSettlementPages!==state||list.generation!==generation)return;
  const keys=new Set(list.records.map(salesSettlementKey));
  for(const record of page.records||[]){const key=salesSettlementKey(record);if(!keys.has(key)){keys.add(key);list.records.push(record);}}
  list.offset=offset+(page.records||[]).length;list.total=Number(page.total)||0;list.revision=page.revision||'';list.loaded=true;
  if(!(page.records||[]).length)list.offset=list.total;
 }catch(error){if(app.salesSettlementPages===state&&list.generation===generation)list.error=error.message||'خطا در دریافت اطلاعات';}
 finally{if(app.salesSettlementPages===state&&list.generation===generation){list.loading=false;salesSettlementPaint();}}
}
function salesSettlementReload(kind){
 const state=app.salesSettlementPages;if(!state)return;
 state.lists[kind].generation++;state.lists[kind]=salesSettlementNewList();salesSettlementPaint();void salesSettlementLoad(kind);
}
function salesSettlementReloadIssued(){salesSettlementReload('issued');}
async function salesSettlementRefresh(){
 const state=app.salesSettlementPages;if(!state||state.refreshing)return;
 state.refreshing=true;
 void salesLineCancellationQueue();
 // Refresh only the pages already requested, retaining the old display until
 // the replacement succeeds. User-triggered loading invalidates that refresh.
 const selectedId=stl.orderId;
 const selectedCheck=selectedId?api('/api/orders/'+encodeURIComponent(selectedId)).then(data=>{if(app.salesSettlementPages===state&&stl.orderId===selectedId)clearIssuedTransportSettlement({orders:[data.order]});}).catch(()=>{}):Promise.resolve();
 await Promise.all([selectedCheck,...Object.entries(state.lists).map(async([kind,list])=>{
  if(list.loading||!list.loaded)return;
  const generation=++list.generation,target=Math.ceil(Math.max(10,list.offset)/10)*10,records=[];let offset=0,total=0,revision='';
  try{
   do{const page=await api(salesSettlementUrl(kind,offset,revision,Math.min(50,target-offset)));if(app.salesSettlementPages!==state||list.generation!==generation)return;
    const rows=page.records||[];records.push(...rows);offset+=rows.length;total=Number(page.total)||0;revision=page.revision||'';if(!rows.length)break;
   }while(offset<target&&offset<total);
   if(app.salesSettlementPages!==state||list.generation!==generation)return;
   const seen=new Set();list.records=records.filter(r=>{const key=salesSettlementKey(r);if(seen.has(key))return false;seen.add(key);return true;});list.offset=offset;list.total=total;list.revision=revision;list.error='';
  }catch(error){if(app.salesSettlementPages===state&&list.generation===generation)list.error=error.message||'خطا در تازه‌سازی';}
 })]);
 if(app.salesSettlementPages===state){state.refreshing=false;salesSettlementPaint();}
}
function salesSettlementPaint(){
 const state=app.salesSettlementPages,pane=app.salesV29.panes?.settlement;if(!state||!pane||!pane.isConnected)return;
 const {pending,issued}=state.lists,noGoods=state.lists['no-goods'];
 const p=pane.querySelector('.v26-settlement-list');if(p)p.innerHTML=pending.loaded?settlementPendingRowsV27(pending.records.map(r=>r.order)):'<div role="status">در حال دریافت صف تسویه…</div>';
 const n=pane.querySelector('.sales-no-goods-list');if(n)n.innerHTML=noGoods.loaded?salesNoGoodsRows(noGoods.records.map(r=>r.order)):'';
 const orders=issued.records.map(record=>{
  const order=record.order;if(record.transport)return {...order,payments:[],payment:null};
  const pay=(order.payments||[]).find(p=>p.id===record.paymentId);return {...order,payments:pay?[pay]:[],payment:pay||null};
 });
 const i=pane.querySelector('.v26-invoice-list');if(i)i.innerHTML=issued.loaded?invoiceRowsV27(orders,app.salesIssuedFilter||{}):'<div role="status">در حال دریافت فاکتورها…</div>';
 const count=pane.querySelector('[data-issued-invoice-count]');if(count)count.textContent=qty(issued.total);
 const pendingCount=pane.querySelector('.stl-queue-panel .sd-count strong');if(pendingCount)pendingCount.textContent=qty(pending.total);
 for(const [kind,list] of Object.entries(state.lists)){
  const control=pane.querySelector(`[data-settlement-pages="${kind}"]`);if(!control)continue;
  if(list.loading)control.innerHTML='<span role="status">در حال دریافت…</span>';
  else if(list.error)control.innerHTML=`<span role="alert">دریافت اطلاعات ناموفق بود یا فهرست تغییر کرده است. </span><button type="button" class="btn btn-secondary btn-sm">تلاش دوباره</button>`;
  else if(list.loaded&&list.offset<list.total)control.innerHTML='<button type="button" class="btn btn-secondary btn-sm">دریافت ۱۰ مورد بعدی</button>';
  else control.innerHTML='';
 }
}

async function salesLineCancellationQueue(){
 const pane=app.salesV29.panes?.settlement,host=pane?.querySelector('[data-sales-line-cancellations]');if(!host)return;
 try{const [{requests=[]},settled]=await Promise.all([api('/api/sales/line-cancellations'),api('/api/sales/settled-line-cancellations')]);if(!host.isConnected||app.page!=='sales'||app.sub.sales!=='settlement')return;
  host.innerHTML=requests.length?`<section class="sd-panel"><h3>لغو ردیف — در انتظار تأیید نهایی فروش</h3>${requests.map(r=>`<article class="sd-panel"><b>سفارش ${esc(fa(r.orderNo||'—'))} — ${esc(r.productName)} (${qty(r.deliveredKg)} کیلوگرم)</b><p>سند ${esc(fa(r.warehouseDocumentNo||'—'))} · ${r.physicalHandover?'بازگشت کالا توسط انبار تأیید شد':'انبار نبود تحویل فیزیکی را تأیید کرد'} · ${esc(r.reason)}</p><button type="button" class="btn btn-primary btn-sm" data-line-cancel-final data-order="${esc(r.orderId)}" data-request="${esc(r.requestId)}">تأیید نهایی لغو</button></article>`).join('')}</section>`:'';
  if((settled.requests||[]).length)host.insertAdjacentHTML('beforeend',`<section class="sd-panel"><h3>لغو قلم پس از تسویه — بررسی فروش</h3><p>فاکتور و پرداخت اولیه محفوظ‌اند؛ هیچ بازپرداخت خودکاری انجام نمی‌شود.</p>${settled.requests.map(r=>`<article class="sd-panel"><b>سفارش ${esc(fa(r.orderNo||'—'))} — ${esc(r.productName)} (${qty(r.deliveredKg)} کیلوگرم)</b><p>فاکتور ${esc(fa(r.invoiceNumber||'—'))} · ${r.reasonType==='MISTAKE'?'اشتباه ثبت':'مرجوعی واقعی'} · ${esc(r.reason)}</p><p>${r.status==='PENDING_SALES'?'بازگشت واقعی توسط انبار تأیید شد؛ تأیید نهایی لغو لازم است.':'لغو تأیید شد؛ نتیجه بررسی دستی اختلاف مالی باید ثبت شود.'}</p><button type="button" class="btn btn-primary btn-sm" data-settled-line-action="${r.status==='PENDING_SALES'?'confirm':'financial-review'}" data-order="${esc(r.orderId)}" data-request="${esc(r.requestId)}">${r.status==='PENDING_SALES'?'تأیید لغو':'ثبت نتیجه بررسی مالی'}</button></article>`).join('')}</section>`);
  host.querySelectorAll('[data-settled-line-action]').forEach(button=>button.onclick=async()=>{const financial=button.dataset.settledLineAction==='financial-review';let note='';if(financial){note=prompt('نتیجه بررسی دستی اختلاف مالی را وارد کنید. این ثبت هیچ بازپرداخت یا تراکنش خودکاری انجام نمی‌دهد:');if(!note?.trim())return;}if(!confirm(financial?'نتیجه بررسی دستی ثبت شود؟ هیچ بازپرداختی خودکار انجام نمی‌شود.':'لغو قلم تأیید شود؟ فاکتور و پرداخت تغییر نمی‌کنند.'))return;button.disabled=true;try{await api('/api/sales/settled-line-cancellations/'+encodeURIComponent(button.dataset.order)+'/'+encodeURIComponent(button.dataset.request)+'/'+button.dataset.settledLineAction,{method:'POST',body:JSON.stringify({confirmed:true,...(financial?{note:note.trim()}:{})})});toast(financial?'نتیجه بررسی ثبت شد؛ پرداخت خودکار انجام نشد.':'لغو ثبت شد؛ بررسی مالی جداگانه لازم است.');await salesLineCancellationQueue();await salesSettlementRefresh();await refreshIndicators();}catch(err){button.disabled=false;toast(err.message);}});
  host.querySelectorAll('[data-line-cancel-final]').forEach(button=>button.onclick=async()=>{if(!confirm('لغو این ردیف نهایی و سفارش برای تسویه باز شود؟'))return;button.disabled=true;try{await api('/api/sales/line-cancellations/'+encodeURIComponent(button.dataset.order)+'/'+encodeURIComponent(button.dataset.request)+'/confirm',{method:'POST',body:JSON.stringify({confirmed:true})});toast('لغو نهایی شد؛ سند اصلی و سابقه تحویل محفوظ است.');await salesLineCancellationQueue();await salesSettlementRefresh();await refreshIndicators();}catch(error){button.disabled=false;toast(error.message);}});
 }catch(error){if(host.isConnected)host.innerHTML=`<p role="alert">خطا در دریافت درخواست‌های لغو ردیف: ${esc(error.message)}</p>`;}
}

async function openSettledLineCancellation(id){
 try{const {order:o}=await api('/api/orders/'+encodeURIComponent(id));const done=new Set((o.settledLineCancellations||[]).filter(r=>r.status==='COMPLETED').map(r=>r.itemId)),active=(o.items||[]).filter(i=>i.itemStatus!=='CANCELLED'&&i.itemStatus!=='OUT_OF_STOCK'&&i.warehouseStatus!=='OUT_OF_STOCK'&&Number(i.deliveredKg)>0&&!done.has(i.id)),rows=active;
  if(active.length<=1)return toast('این آخرین قلم است؛ مسیر لغو کل سفارش پس از تسویه هنوز در دسترس نیست.');
  if((o.settledLineCancellations||[]).some(r=>['PENDING_WAREHOUSE','PENDING_SALES','PENDING_FINANCIAL_REVIEW'].includes(r.status)))return toast('ابتدا درخواست قبلی لغو قلم تعیین تکلیف شود.');
  if(!rows.length)return toast('قلم قابل بررسی وجود ندارد.');
  openModal('درخواست لغو قلم پس از تسویه',`<form id="settledLineCancelForm"><p>فاکتور و پرداخت ثبت‌شده تغییر نمی‌کنند. چون تحویل فیزیکی ثبت شده، بازگشت کامل کالا باید توسط انبار تأیید شود. اختلاف مالی جداگانه بررسی می‌شود؛ هیچ بازپرداخت خودکاری انجام نمی‌شود.</p><label>قلم<select name="itemId" required>${rows.map(i=>`<option value="${esc(i.id)}">${esc(i.product?.name||'محصول')} — ${qty(i.deliveredKg)} کیلوگرم</option>`).join('')}</select></label><label>نوع علت<select name="reasonType" required><option value="">انتخاب کنید</option><option value="MISTAKE">اشتباه ثبت</option><option value="REAL_RETURN">مرجوعی واقعی</option></select></label><label>شرح<textarea name="reason" required maxlength="300"></textarea></label><div class="modal-actions"><button type="button" class="btn btn-secondary" data-action="close-modal">بستن</button><button type="submit" class="btn btn-primary">ارجاع به انبار</button></div></form>`);
  const form=$('#settledLineCancelForm');form.onsubmit=async e=>{e.preventDefault();const item=rows.find(i=>i.id===form.elements.itemId.value),button=form.querySelector('[type=submit]');if(!item)return;button.disabled=true;try{await api('/api/sales/orders/'+encodeURIComponent(id)+'/settled-line-cancellations',{method:'POST',body:JSON.stringify({itemId:item.id,reasonType:form.elements.reasonType.value,reason:form.elements.reason.value,expectedUpdatedAt:o.updatedAt,expectedStatus:o.status,expectedDocumentNo:o.warehouseDocumentNo,expectedInvoiceNumber:o.payment?.invoiceNumber,expectedProductId:item.productId,expectedDeliveredKg:Number(item.deliveredKg)})});closeModal();toast('درخواست برای بررسی بازگشت واقعی به انبار ارسال شد.');await salesLineCancellationQueue();await refreshIndicators();}catch(err){button.disabled=false;toast(err.message);}};
 }catch(err){toast(err.message);}
}

async function showSettledLineCancellationHistory(id){
 try{const {order:o}=await api('/api/orders/'+encodeURIComponent(id)),rows=o.settledLineCancellations||[],labels={PENDING_WAREHOUSE:'در انتظار بررسی انبار',PENDING_SALES:'در انتظار تأیید فروش',PENDING_FINANCIAL_REVIEW:'در انتظار بررسی مالی دستی',COMPLETED:'بررسی دستی ثبت شد',REJECTED:'رد شده'};
  openModal('سوابق لغو قلم پس از تسویه',`<p>فاکتور و پرداخت اولیه محفوظ‌اند. این سوابق به‌تنهایی نشان‌دهنده انجام بازپرداخت نیستند.</p>${rows.map(r=>`<article class="sd-panel"><b>${esc(r.productName)} — ${qty(r.deliveredKg)} کیلوگرم</b><p>${r.reasonType==='MISTAKE'?'اشتباه ثبت':'مرجوعی واقعی'} · ${esc(labels[r.status]||r.status)} · ${esc(r.reason)}</p>${r.financialReviewNote?`<p>نتیجه بررسی دستی: ${esc(r.financialReviewNote)}</p>`:''}${r.warehouseReason?`<p>علت رد: ${esc(r.warehouseReason)}</p>`:''}</article>`).join('')||'<p>سابقه‌ای وجود ندارد.</p>'}<div class="modal-actions"><button type="button" class="btn btn-secondary" data-action="close-modal">بستن</button></div>`);
 }catch(err){toast(err.message);}
}
// Independent paged queues; never treat a page as the complete sales cache.
const SALES_PAGED_QUEUES=['onsite','remote','flow','future'];
const SALES_PAGED_SELECTOR={onsite:'#salesOnsiteListV25',remote:'.phone-queue-list-v40',flow:'.v26-flow-list',future:'#futureOrderListV25'};
function salesQueueStart(tab){
 if(!SALES_PAGED_QUEUES.includes(tab))return;
 const pane=app.salesV29.panes?.[tab],host=pane?.querySelector(SALES_PAGED_SELECTOR[tab]);if(!host)return;
 const old=app.salesQueuePage;if(old)old.generation++;
 const state=app.salesQueuePage={tab,q:tab==='onsite'?(pane.querySelector('#salesSearchV25')?.value.trim()||''):'',rows:[],offset:0,total:0,revision:'',loaded:false,loading:false,error:'',generation:0};
 let controls=host.nextElementSibling;if(!controls||controls.dataset.salesQueuePages!==tab){controls=document.createElement('div');controls.dataset.salesQueuePages=tab;controls.style.cssText='padding:8px;text-align:center';host.after(controls);}
 controls.onclick=()=>{if(app.salesQueuePage?.error)salesQueueStart(tab);else void salesQueueLoad();};
 if(!app.salesQueueScrollHandler){
  app.salesQueueScrollHandler=e=>{
   const s=app.salesQueuePage;if(!s||app.page!=='sales'||app.sub.sales!==s.tab||!s.loaded||s.loading||s.error||s.offset>=s.total)return;
   const p=app.salesV29.panes?.[s.tab],list=p?.querySelector(SALES_PAGED_SELECTOR[s.tab]),button=p?.querySelector('[data-sales-queue-pages]');if(!list||!button)return;
   if(e.target===list){if(list.scrollTop+list.clientHeight>=list.scrollHeight-40)void salesQueueLoad();return;}
   const box=button.getBoundingClientRect();if(box.top<innerHeight+160&&box.bottom>=0)void salesQueueLoad();
  };
  window.addEventListener('scroll',app.salesQueueScrollHandler,true);
 }
 salesQueuePaint();void salesQueueLoad();
}
function salesQueueUrl(state,offset,revision='',limit=10){
 const params=new URLSearchParams({kind:state.tab,limit:String(limit),offset:String(offset)});if(limit>10)params.set('refreshBatch','1');if(state.q)params.set('q',state.q);if(revision)params.set('revision',revision);return '/api/sales/cartable-page?'+params;
}
async function salesQueueLoad(){
 const s=app.salesQueuePage;if(!s||s.loading||(s.loaded&&!s.error&&s.offset>=s.total))return;
 const generation=++s.generation,offset=s.offset;s.loading=true;s.error='';salesQueuePaint();
 try{
  const page=await api(salesQueueUrl(s,offset,offset?s.revision:''));if(app.salesQueuePage!==s||s.generation!==generation)return;
  const seen=new Set(s.rows.map(x=>x.id));for(const row of page.rows||[])if(!seen.has(row.id)){seen.add(row.id);s.rows.push(row);}
  s.offset=offset+(page.rows||[]).length;s.total=Number(page.total)||0;s.revision=page.revision||'';s.loaded=true;if(!(page.rows||[]).length)s.offset=s.total;
 }catch(e){if(app.salesQueuePage===s&&s.generation===generation)s.error=e.message||'خطای دریافت';}
 finally{if(app.salesQueuePage===s&&s.generation===generation){s.loading=false;salesQueuePaint();}}
}
async function salesQueueRefresh(){
 const s=app.salesQueuePage;if(!s||s.loading||!s.loaded||s.refreshing)return;
 s.refreshing=true;const generation=++s.generation,target=Math.ceil(Math.max(10,s.offset)/10)*10,rows=[];let offset=0,total=0,revision='';
 try{
  do{const page=await api(salesQueueUrl(s,offset,revision,Math.min(50,target-offset)));if(app.salesQueuePage!==s||s.generation!==generation)return;const batch=page.rows||[];rows.push(...batch);offset+=batch.length;total=Number(page.total)||0;revision=page.revision||'';if(!batch.length)break;}while(offset<target&&offset<total);
  if(app.salesQueuePage!==s||s.generation!==generation)return;
  s.rows=rows;s.offset=offset;s.total=total;s.revision=revision;s.error='';
 }catch(e){if(app.salesQueuePage===s&&s.generation===generation)s.error=e.message||'خطای تازه‌سازی';}
 finally{if(app.salesQueuePage===s){s.refreshing=false;salesQueuePaint();}}
 // An open detail is not necessarily in the loaded page. Re-read it directly.
 const box=document.querySelector('#modal [data-sales-live-order]');
 if(box&&app.salesQueuePage===s&&app.page==='sales'&&app.sub.sales===s.tab){try{const {order}=await api('/api/orders/'+encodeURIComponent(box.dataset.salesLiveOrder));if(box.isConnected)refreshSalesLiveWeightModal({orders:[order]});}catch(_){if(box.isConnected)refreshSalesLiveWeightModal(null,true);}}
}
function salesQueuePaint(){
 const s=app.salesQueuePage,pane=s&&app.salesV29.panes?.[s.tab];if(!pane?.isConnected)return;
 const list=pane.querySelector(SALES_PAGED_SELECTOR[s.tab]);if(!list)return;
 if(!s.loaded)list.innerHTML='<div role="status">در حال دریافت اطلاعات…</div>';
 else if(s.tab==='onsite')list.innerHTML=salesOnsiteRowsV25(s.rows);
 else if(s.tab==='remote')list.innerHTML=remotePhoneQueueRowsV40(s.rows).html;
 else if(s.tab==='flow')list.innerHTML=salesFlowRowsV27(s.rows);
 else list.innerHTML=futureOrderRowsV25(s.rows);
 const counts=s.tab==='onsite'?pane.querySelectorAll('.sd-count strong'):s.tab==='remote'?pane.querySelectorAll('.phone-queue-panel-v40 .sales-section-count strong'):s.tab==='flow'?pane.querySelectorAll('.sd-count strong'):pane.querySelectorAll('.fx-list-count');
 counts.forEach(el=>{el.textContent=s.tab==='future'?qty(s.total)+(el.closest('.fx-future-registered')?' مورد':' برنامه فعال'):qty(s.total);});
 const control=pane.querySelector('[data-sales-queue-pages]');if(!control)return;
 if(s.loading)control.innerHTML='<span role="status">در حال دریافت…</span>';
 else if(s.error)control.innerHTML='<span role="alert">دریافت اطلاعات ناموفق بود یا فهرست تغییر کرده است. </span><button type="button" class="btn btn-secondary btn-sm">تلاش دوباره</button>';
 else if(s.loaded&&s.offset<s.total)control.innerHTML='<button type="button" class="btn btn-secondary btn-sm">دریافت ۱۰ مورد بعدی</button>';
 else control.innerHTML='';
}
