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
 try{const {requests=[]}=await api('/api/sales/line-cancellations');if(!host.isConnected||app.page!=='sales'||app.sub.sales!=='settlement')return;
  host.innerHTML=requests.length?`<section class="sd-panel"><h3>لغو ردیف — در انتظار تأیید نهایی فروش</h3>${requests.map(r=>`<article class="sd-panel"><b>سفارش ${esc(fa(r.orderNo||'—'))} — ${esc(r.productName)} (${qty(r.deliveredKg)} کیلوگرم)</b><p>سند ${esc(fa(r.warehouseDocumentNo||'—'))} · ${r.physicalHandover?'بازگشت کالا توسط انبار تأیید شد':'انبار نبود تحویل فیزیکی را تأیید کرد'} · ${esc(r.reason)}</p><button type="button" class="btn btn-primary btn-sm" data-line-cancel-final data-order="${esc(r.orderId)}" data-request="${esc(r.requestId)}">تأیید نهایی لغو</button></article>`).join('')}</section>`:'';
  host.querySelectorAll('[data-line-cancel-final]').forEach(button=>button.onclick=async()=>{if(!confirm('لغو این ردیف نهایی و سفارش برای تسویه باز شود؟'))return;button.disabled=true;try{await api('/api/sales/line-cancellations/'+encodeURIComponent(button.dataset.order)+'/'+encodeURIComponent(button.dataset.request)+'/confirm',{method:'POST',body:JSON.stringify({confirmed:true})});toast('لغو نهایی شد؛ سند اصلی و سابقه تحویل محفوظ است.');await salesLineCancellationQueue();await salesSettlementRefresh();await refreshIndicators();}catch(error){button.disabled=false;toast(error.message);}});
 }catch(error){if(host.isConnected)host.innerHTML=`<p role="alert">خطا در دریافت درخواست‌های لغو ردیف: ${esc(error.message)}</p>`;}
}
