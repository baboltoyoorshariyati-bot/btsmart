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
