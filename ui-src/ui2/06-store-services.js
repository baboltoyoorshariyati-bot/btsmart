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
  return `<tr class="sr318-table-row" ${closed?'':'data-sr318-row="1"'}><td data-label="ردیف">${fa(k+1)}</td><td data-label="محصول"><strong class="sr318-product">${esc(it.product?.name||'—')}</strong>${sr38ProductCorrectionLabels(o,it)}</td><td data-label="توضیحات سفارش"><span class="sr318-order-description" dir="auto">${it.description?esc(it.description):'—'}</span></td><td data-label="وضعیت">${closed?(it.runCompleted?'تکمیل‌شده':'عدم موجودی / کسری'):'در حال آماده‌سازی'}</td><td data-label="درخواست">${qty(it.requestedQty)} ${esc(it.requestedUnit||'')}</td><td data-label="وزن و سوابق">وزن ثبت‌شده: ${qty(weight)} کیلوگرم ${history}</td><td data-label="توضیحات انبار">${sr38NoteInput(o,it,1)}</td><td data-label="عملیات" class="bt-col-actions">${operations}</td></tr>`;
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
    const head=`<td data-label="ردیف">${fa(String(k+1))}</td><td data-label="محصول"><strong class="sr318-product" title="${esc(it.product?.name||'—')}">${esc(it.product?.name||'—')}</strong>${sr38ProductCorrectionLabels(o,it)}</td><td data-label="توضیحات سفارش"><span class="sr318-order-description" dir="auto">${it.description?esc(it.description):'—'}</span></td><td data-label="وضعیت"><span class="st-run-chip st-run-${esc(v.runStatus||'AWAITING_R1')}">${esc(SR38_STATUS_LABEL[v.runStatus]||'')}</span></td><td data-label="درخواست">${qty(it.requestedQty)} ${esc(it.requestedUnit||'')}</td><td data-label="وزن و سوابق">${wts}</td><td data-label="توضیحات انبار">${sr38NoteInput(o,it,run)}</td>`;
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
  const actions=`<button type="button" class="btn btn-secondary btn-sm" data-action="store-order-details" data-id="${esc(o.id)}">${icon('eye',13)} جزئیات سفارش</button><button type="button" class="btn btn-secondary btn-sm" data-action="edit-store-order" data-id="${esc(o.id)}"${orderActionAttributes(storeEditReason(o))}>${icon('edit',13)} ویرایش</button><button type="button" class="btn btn-ghost btn-sm danger-text" data-action="cancel-store-order" data-id="${esc(o.id)}"${orderActionAttributes(storeCancelReason(o))}>${icon('trash',13)} لغو</button>${o.status==='RETURNED_TO_STORE'?`<button type="button" class="btn btn-primary btn-sm" data-action="store-return-to-sales" data-id="${esc(o.id)}">ارسال به فروش</button>`:''}${orderActionHint(storeEditReason(o))}${orderActionHint(storeCancelReason(o))}${additionLabel?`<span class="badge ${additionLabel[0]}">${additionLabel[1]}${pendingAdditions.length>1?` · ${qty(pendingAdditions.length)} درخواست باز`: ''}</span>`:''}`;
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
 for(const input of form.querySelectorAll('[data-weight-item]')){
  const old=(r.originalItems||[]).find(x=>x.itemId===input.dataset.weightItem),corrected=(r.correctedItems||[]).find(x=>x.itemId===input.dataset.weightItem);
  if(corrected&&!corrected.missingWeighings&&Array.isArray(corrected.weighings)&&JSON.stringify(corrected.weighings)!==JSON.stringify(old?.weighings)){whWeighingDrafts.set(input,corrected.weighings.map(x=>({...x})));input.readOnly=true;}
  input.addEventListener('input',()=>{if(!input.readOnly)whWeighingDrafts.delete(input);});
 }
 form.addEventListener('click',ev=>{
  const button=ev.target.closest('[data-selected-weighing]');if(!button)return;
  const input=button.closest('tr').querySelector('[data-weight-item]'),modal=$('#modal'),children=[...modal.childNodes];children.forEach(x=>x.remove());let restored=false;
  const restore=()=>{if(restored)return;restored=true;modal.removeEventListener('click',cancel,true);modal.replaceChildren(...children);modal.classList.add('open');};
  const cancel=e=>{if(e.target.closest('[data-action=close-modal]')){e.preventDefault();e.stopImmediatePropagation();closeModal();restore();}};
  modal.addEventListener('click',cancel,true);whOpenWeighing(input,restore);
 });
}
function selectedWarehouseFormItems(form){return [...form.querySelectorAll('[data-weight-item]')].map(input=>({itemId:input.dataset.weightItem,deliveredKg:input.value,...(whWeighingDrafts.has(input)?{weighings:whWeightPayload(input)}:{})}));}
function storeCorrectionInputs(original,values,products,kind='DOCUMENT',proposal=false,editableItemId=''){
 return `<div class="bt-table-wrap"><table class="bt-table"><thead><tr><th>محصول و وزن فعلی</th><th>محصول ${proposal?'پیشنهادی':'صحیح'}</th><th>وزن ${proposal?'پیشنهادی':'اصلاح‌شده'} (کیلوگرم)</th></tr></thead><tbody>${original.map((line,i)=>{const val=values?.[i]||line;return `<tr data-correction-row="${esc(line.itemId)}"><td>${esc(line.productName||'—')} · ${qty(line.deliveredKg)} کیلوگرم</td><td>${kind==='WEIGHT'?esc(line.productName||'—'):`<select data-correction-product ${editableItemId&&line.itemId!==editableItemId?'disabled title="فقط قلم مشکل‌دار قابل تغییر است"':''} aria-label="محصول ${proposal?'پیشنهادی':'صحیح'} ${esc(line.productName||'محصول')}">${!products.some(p=>p.id===val.productId)?`<option value="${esc(val.productId)}">${esc(val.productName||'محصول قبلی')}</option>`:''}${products.map(p=>`<option value="${esc(p.id)}" ${p.id===val.productId?'selected':''}>${esc(p.name)}${p.quickCode?' — '+esc(p.quickCode):''}</option>`).join('')}</select>`}</td><td>${kind==='PRODUCT'?qty(line.deliveredKg):`<input required type="text" inputmode="decimal" ${editableItemId&&line.itemId!==editableItemId?'readonly title="فقط قلم مشکل‌دار قابل تغییر است"':''} data-weight-item="${esc(line.itemId)}" value="${esc(String(val.deliveredKg))}" aria-label="وزن ${proposal?'پیشنهادی':'اصلاح‌شده'} ${esc(line.productName||'محصول')}">`}</td></tr>`;}).join('')}</tbody></table></div>`;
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
   const f=$('#warehouseWeightCorrection'),getWeighings=order?storeBindCorrectionSheet(f,order,r):()=>null;if(r.selectionVersion===1)bindSelectedWeighings(f,r);if(r.selectionVersion===1&&f.elements.itemAction){const sync=()=>{const whole=f.elements.itemScope.querySelector('option[value=WHOLE]');whole.disabled=f.elements.itemAction.value==='COMPLETE';if(whole.disabled)f.elements.itemScope.value='REMAINDER';};f.elements.itemAction.addEventListener('change',sync);sync();}f.querySelector('[data-weight-reject-warehouse]').onclick=async ev=>{const reason=prompt('علت رد درخواست توسط انبار را وارد کنید:');if(!reason?.trim())return;ev.currentTarget.disabled=true;try{await api(`/api/warehouse/store-weight-corrections/${encodeURIComponent(r.orderId)}/${encodeURIComponent(r.id)}/reject`,{method:'POST',body:JSON.stringify({reason:reason.trim()})});closeModal();toast('درخواست رد و نتیجه به فروشگاه اعلام شد.');await whDocumentEditsPaint($('#wh38Body'));}catch(err){ev.currentTarget.disabled=false;toast(err.message);}};f.onsubmit=async ev=>{ev.preventDefault();if([...f.querySelectorAll('[data-correction-sheet] [data-sr38-weight]')].some(x=>x.value.trim()))return toast('ابتدا وزن واردشده را ذخیره یا پاک کنید.');const btn=f.querySelector('[type=submit]');btn.disabled=true;try{await api(`/api/warehouse/store-weight-corrections/${encodeURIComponent(r.orderId)}/${encodeURIComponent(r.id)}`,{method:'POST',body:JSON.stringify({items:r.selectionVersion===1?selectedWarehouseFormItems(f):storeCorrectionFormItems(f,kind).map(x=>x.itemId===r.editableItemId&&getWeighings()?{...x,weighings:getWeighings()}:x),...(useSheet?(()=>{const {productName,...expectedEditable}=(r.decisionTargets||[]).find(t=>t.itemId===r.editableItemId);return {expectedEditable};})():{}),...(f.elements.itemAction?.value?(()=>{const {productName,...expectedTarget}=(r.decisionTargets||[]).find(t=>t.itemId===f.elements.itemTarget.value);return {itemDecision:{itemId:expectedTarget.itemId,action:f.elements.itemAction.value,scope:f.elements.itemScope.value},expectedTarget};})():{})})});closeModal();toast(r.beforeHandover&&r.selectionVersion!==1?'وزن سرویس پیش از تحویل اصلاح شد.':r.requestedByRole&&!r.storeReviewFlow?'اصلاح انبار ثبت شد.':'اصلاح ثبت و برای بررسی نهایی به فروش ارسال شد.');await whDocumentEditsPaint($('#wh38Body'));}catch(err){btn.disabled=false;toast(err.message);}};
  }catch(err){toast(err.message);}
 }
});
