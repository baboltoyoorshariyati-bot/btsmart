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
