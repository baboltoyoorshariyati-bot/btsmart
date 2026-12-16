// The production cartable consumes only its server-side nonfinancial projection.
const productionState=app.productionState={query:'',from:'',to:'',all:false,offset:0,limit:10,sequence:0,rows:[],total:0,revision:'',loaded:false,loading:false,error:''};
const productionStatus={WAREHOUSE_PENDING:'در صف انبار',WAREHOUSE_PREPARING:'در حال آماده‌سازی',RETURNED:'ارجاع برای اصلاح',FINISHED:'کار انبار پایان یافته',EXITED:'خروج یا تحویل ثبت شد',OUT_OF_STOCK:'عدم موجودی',CANCELLATION_PENDING:'در انتظار بررسی انصراف',CANCELLED:'لغوشده'};
function productionReset(){Object.assign(productionState,{offset:0,rows:[],total:0,revision:'',loaded:false,loading:false,error:'',refreshing:false});productionState.sequence++;}
async function renderProductionOrders(){
 if(app.timer){clearInterval(app.timer);app.timer=null;}
 productionReset();const content=$('#content');
 content.innerHTML=`<section class="card" aria-label="سفارش‌های تولید"><form id="productionSearch" class="toolbar"><label for="productionQuery">جستجوی شماره یا نام سفارش‌دهنده</label><input id="productionQuery" type="search" maxlength="80" value="${esc(productionState.query)}"><button class="btn btn-primary" type="submit">جستجو</button><div class="field"><label for="productionFrom">از روز کاری</label><input id="productionFrom" class="jalali-date-input" data-target="from" value="${esc(isoToJalali(productionState.from))}" placeholder="۱۴۰۵/۰۷/۱۴" inputmode="numeric"><input type="hidden" name="from" value="${esc(productionState.from)}"></div><div class="field"><label for="productionTo">تا روز کاری</label><input id="productionTo" class="jalali-date-input" data-target="to" value="${esc(isoToJalali(productionState.to))}" placeholder="۱۴۰۵/۰۷/۱۴" inputmode="numeric"><input type="hidden" name="to" value="${esc(productionState.to)}"></div><button class="btn btn-secondary btn-sm" type="button" data-production-all>همه سوابق</button><button class="btn btn-secondary btn-sm" type="button" data-production-today>روز کاری جاری</button></form><p class="subtle">کارهای باز از روزهای گذشته و سفارش‌های تکمیل‌شدهٔ روز کاری جاری نمایش داده می‌شوند. برای سوابق جستجو یا بازه تاریخ را انتخاب کنید؛ سفارش‌های آتی پس از ورود به صف انبار دیده می‌شوند.</p><div id="productionResults" aria-live="polite">در حال دریافت سفارش‌ها…</div><div id="productionPages" class="toolbar"></div></section>`;
 bindJalaliDates(content);const form=$('#productionSearch');form.addEventListener('submit',e=>{e.preventDefault();const f=new FormData(form),from=String(f.get('from')||''),to=String(f.get('to')||'');if(from&&to&&from>to)return toast('بازه تاریخ معتبر نیست.');Object.assign(productionState,{query:$('#productionQuery').value.trim(),from,to,all:false});productionReset();productionPaint();void loadProductionOrders();});
 for(const [selector,all] of [['[data-production-all]',true],['[data-production-today]',false]])form.querySelector(selector).onclick=()=>{Object.assign(productionState,{query:'',from:'',to:'',all});productionReset();void renderProductionOrders();};
 const results=$('#productionResults'),pages=$('#productionPages');pages.onclick=()=>{if(productionState.error)productionReset();void loadProductionOrders();};
 if(!app.productionScrollHandler){app.productionScrollHandler=()=>{if(app.page!=='production'||app.sub.production!=='orders'||!productionState.loaded||productionState.loading||productionState.error||productionState.offset>=productionState.total)return;const el=$('#productionPages');if(el){const box=el.getBoundingClientRect();if(box.top<innerHeight+160&&box.bottom>=0)void loadProductionOrders();}};window.addEventListener('scroll',app.productionScrollHandler,true);}
 await loadProductionOrders();
 if(results.isConnected&&app.page==='production'&&app.sub.production==='orders')app.timer=setInterval(productionRefresh,15000);
}
function productionUrl(offset,revision='',limit=10){const p=new URLSearchParams({view:'daily',q:productionState.query,offset:String(offset),limit:String(limit)});for(const k of ['from','to'])if(productionState[k])p.set(k,productionState[k]);if(productionState.all)p.set('all','1');if(revision)p.set('revision',revision);return '/api/production/orders?'+p;}
async function loadProductionOrders(){
 const s=productionState,host=$('#productionResults');if(!host||s.loading||s.refreshing||(s.loaded&&!s.error&&s.offset>=s.total))return;
 const seq=++s.sequence,offset=s.offset;s.loading=true;s.error='';productionPaint();
 try{const data=await api(productionUrl(offset,offset?s.revision:''));if(seq!==s.sequence||!host.isConnected||app.page!=='production'||app.sub.production!=='orders')return;
  const seen=new Set(s.rows.map(o=>o.id));for(const row of data.orders||[])if(!seen.has(row.id)){seen.add(row.id);s.rows.push(row);}
  s.offset=offset+(data.orders||[]).length;s.total=Number(data.total)||0;s.revision=data.revision||'';s.loaded=true;if(!(data.orders||[]).length)s.offset=s.total;
 }catch(err){if(seq===s.sequence&&host.isConnected)s.error=err.message||'خطای دریافت';}
 finally{if(seq===s.sequence){s.loading=false;productionPaint();}}
}
async function productionRefresh(){
 const s=productionState,host=$('#productionResults');if(!host||s.loading||!s.loaded||s.refreshing||s.error)return;
 const seq=++s.sequence;s.refreshing=seq;const target=Math.ceil(Math.max(10,s.offset)/10)*10,rows=[];let offset=0,total=0,revision='';
 try{do{const d=await api(productionUrl(offset,revision,Math.min(100,target-offset)));if(seq!==s.sequence||!host.isConnected)return;const batch=d.orders||[];rows.push(...batch);offset+=batch.length;total=Number(d.total)||0;revision=d.revision||'';if(!batch.length)break;}while(offset<target&&offset<total);
  if(seq!==s.sequence||!host.isConnected)return;Object.assign(s,{rows,offset,total,revision,error:''});
 }catch(err){if(seq===s.sequence&&host.isConnected)s.error=err.message||'خطای دریافت';}
 finally{if(s.refreshing===seq)s.refreshing=false;if(seq===s.sequence)productionPaint();}
}
function productionPaint(){
 const s=productionState,host=$('#productionResults'),pages=$('#productionPages');if(!host||!pages||app.page!=='production'||app.sub.production!=='orders')return;
 if(!s.loaded)host.textContent='در حال دریافت سفارش‌ها…';
 else host.innerHTML=s.rows.map(o=>{
  const name=o.orderType==='STORE'?[o.storeName,o.customerName].filter(Boolean).join(' ـ '):(o.customerName||'نامشخص');
  const type=o.orderType==='STORE'?(o.storeOrderKind==='PARTIAL'?'فروشگاه ـ جزئی':'فروشگاه'):o.orderType==='ONSITE'?'مشتری حضوری':'مشتری غیرحضوری';
  const items=o.items.map(i=>`<li>${esc(i.productName)}: ${qty(i.requestedQty)} ${esc(i.requestedUnit)}</li>`).join('');
  return `<article class="card"><h3>سفارش ${esc(fa(o.orderNo||'—'))} ـ ${esc(name)}</h3><p>${esc(type)} · ${esc(productionStatus[o.status]||'نامشخص')}</p><p>تاریخ ثبت: ${esc(formatDateTime24(o.createdAt))}${o.warehouseEntryByDeliveryDay?' · روز کاری ورود به انبار: '+esc(dateLabel(o.deliveryDate)):o.scheduledAt?' · زمان ورود به انبار: '+esc(formatDateTime24(o.scheduledAt)):''}</p><strong>اقلام و مقدار درخواستی</strong>${items?`<ul>${items}</ul>`:'<p>قلمی ثبت نشده است.</p>'}</article>`;
 }).join('')||'<p>سفارشی یافت نشد.</p>';
 pages.innerHTML=`<span>تعداد: ${qty(s.total)}</span> `+(s.loading?'<span role="status">در حال دریافت…</span>':s.error?'<span role="alert">دریافت اطلاعات ناموفق بود یا فهرست تغییر کرده است. </span><button type="button" class="btn btn-secondary btn-sm">تلاش دوباره</button>':s.loaded&&s.offset<s.total?'<button type="button" class="btn btn-secondary btn-sm">دریافت ۱۰ مورد بعدی</button>':'');
}

// Same business-day and quantity rules as the warehouse incoming dashboard;
// this screen has its own nonfinancial API and no warehouse-action links.
function productionDashboardBody(data){
 const t=data.totals||{},products=data.byProduct||[];
 const rows=products.map((p,i)=>`<tr><td class="wh-dash-rank-cell">${fa(i+1)}</td><td>${whDashProductLabelHtml(p)}</td><td>${whDashUnitsText(p.units)}</td><td>${qty(p.orders)}</td><td>${qty(p.lines)}</td></tr>`).join('');
 return `<div class="wh-dash-totals"><div class="wh-dash-total"><span>سفارش‌های ورودی امروز</span><b data-production-total-orders>${qty(t.orders)}</b></div><div class="wh-dash-total"><span>ردیف کالا</span><b>${qty(t.items)}</b></div><div class="wh-dash-total"><span>محصول متمایز</span><b>${qty(t.products)}</b></div><div class="wh-dash-total is-wide"><span>مجموع مقدار سفارش</span><b>${whDashUnitsText(t.units)}</b></div></div>
 <div class="wh-dash-status"><span class="wh-dash-chip">روز کاری: ${dateLabel(data.date)}</span><span class="wh-dash-chip is-pending">در صف انبار: <b>${qty(t.pending)}</b></span><span class="wh-dash-chip is-preparing">در حال آماده‌سازی: <b>${qty(t.preparing)}</b></span><span class="wh-dash-chip is-done">سایر وضعیت‌ها: <b>${qty(t.done)}</b></span><span class="wh-dash-updated">آخرین به‌روزرسانی: ${esc(serverNow().toLocaleTimeString('fa-IR'))}</span></div>
 <section class="wh-dash-table-card" aria-label="سفارش‌های امروز به تفکیک محصول"><header class="wh-dash-table-heading"><div><h4>سفارش‌های امروز به تفکیک محصول</h4><p>همهٔ محصولات؛ مقادیر هر واحد جداگانه جمع شده‌اند.</p></div><span>${qty(products.length)} محصول</span></header><div class="wh-dash-table-wrap"><table class="wh-dash-table"><thead><tr><th>#</th><th>محصول</th><th>مقدار سفارش</th><th>تعداد سفارش</th><th>ردیف کالا</th></tr></thead><tbody data-production-products>${rows||'<tr class="wh-dash-empty-row"><td colspan="5">امروز هنوز سفارشی وارد انبار نشده است.</td></tr>'}</tbody></table></div></section>`;
}
async function refreshProductionDashboard(host,warning){
 if(host.dataset.busy)return;host.dataset.busy='1';
 try{const data=await api('/api/production/today-stats');if(host.isConnected){host.innerHTML=productionDashboardBody(data);warning.hidden=true;}}
 catch{if(host.isConnected){warning.textContent='دریافت آمار تازه ممکن نشد؛ دوباره تلاش می‌شود.';warning.hidden=false;if(!host.dataset.loaded)host.textContent='آمار فعلاً در دسترس نیست.';}}
 finally{if(host.querySelector('[data-production-total-orders]'))host.dataset.loaded='1';delete host.dataset.busy;}
}
async function renderProductionDashboard(){
 $('#content').innerHTML=`<section class="wh-dash-live tone-red" aria-label="داشبورد سفارش‌های تولید"><div class="wh-dash-head"><span class="wh-dash-ico">${icon('package',22)}</span><div class="wh-dash-title"><h3>سفارش‌های ورودی امروز انبار</h3><p>جمع سفارش‌های فروشگاهی و مشتریان در روز کاری جاری؛ سفارش‌های لغوشده و آتیِ ارسال‌نشده محاسبه نمی‌شوند.</p></div><span class="role-dash-live"><i></i> زنده</span><button type="button" class="btn btn-primary btn-sm" data-cartable="orders" data-role-page="production">مشاهدهٔ سفارش‌ها ←</button></div><div id="productionDashboard" aria-live="polite">در حال دریافت آمار…</div><p id="productionDashboardError" class="subtle" hidden></p></section>`;
 const host=$('#productionDashboard'),warning=$('#productionDashboardError');
 const refresh=()=>refreshProductionDashboard(host,warning);
 await refresh();
 if(host.isConnected&&app.page==='production'&&app.sub.production==='dashboard')app.timer=setInterval(refresh,15000);
}
