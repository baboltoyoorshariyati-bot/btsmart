// The production cartable consumes only its server-side nonfinancial projection.
const productionState=app.productionState={query:'',offset:0,limit:25,sequence:0};
const productionStatus={WAREHOUSE_PENDING:'در صف انبار',WAREHOUSE_PREPARING:'در حال آماده‌سازی',RETURNED:'ارجاع برای اصلاح',FINISHED:'کار انبار پایان یافته',EXITED:'خروج یا تحویل ثبت شد',OUT_OF_STOCK:'عدم موجودی',CANCELLATION_PENDING:'در انتظار بررسی انصراف',CANCELLED:'لغوشده'};
async function renderProductionOrders(){
 const content=$('#content');
 content.innerHTML=`<section class="card" aria-label="سفارش‌های تولید"><form id="productionSearch" class="toolbar"><label for="productionQuery">جستجوی شماره یا نام سفارش‌دهنده</label><input id="productionQuery" type="search" maxlength="80" value="${esc(productionState.query)}"><button class="btn btn-primary" type="submit">جستجو</button></form><p class="subtle">فقط سفارش‌های ارسال‌شده به انبار نمایش داده می‌شوند. سفارش‌های آتی پس از ورود به صف انبار قابل مشاهده‌اند.</p><div id="productionResults" aria-live="polite">در حال دریافت سفارش‌ها…</div><div id="productionPages" class="toolbar"></div></section>`;
 $('#productionSearch').addEventListener('submit',e=>{e.preventDefault();productionState.query=$('#productionQuery').value.trim();productionState.offset=0;loadProductionOrders();});
 const results=$('#productionResults');
 await loadProductionOrders();
 if(results.isConnected&&app.page==='production'&&app.sub.production==='orders')app.timer=setInterval(loadProductionOrders,15000);
}
async function loadProductionOrders(){
 const seq=++productionState.sequence;
 try{
  const params=new URLSearchParams({q:productionState.query,offset:String(productionState.offset),limit:String(productionState.limit)});
  const data=await api('/api/production/orders?'+params);
  if(seq!==productionState.sequence||app.page!=='production'||!$('#productionResults'))return;
  if(productionState.offset>=data.total&&productionState.offset>0){productionState.offset=Math.max(0,Math.ceil(data.total/productionState.limit)-1)*productionState.limit;return loadProductionOrders();}
  const orders=data.orders.map(o=>{
   const name=o.orderType==='STORE'?[o.storeName,o.customerName].filter(Boolean).join(' ـ '):(o.customerName||'نامشخص');
   const type=o.orderType==='STORE'?(o.storeOrderKind==='PARTIAL'?'فروشگاه ـ جزئی':'فروشگاه'):o.orderType==='ONSITE'?'مشتری حضوری':'مشتری غیرحضوری';
   const items=o.items.map(i=>`<li>${esc(i.productName)}: ${qty(i.requestedQty)} ${esc(i.requestedUnit)}</li>`).join('');
   return `<article class="card"><h3>سفارش ${esc(fa(o.orderNo||'—'))} ـ ${esc(name)}</h3><p>${esc(type)} · ${esc(productionStatus[o.status]||'نامشخص')}</p><p>تاریخ ثبت: ${esc(formatDateTime24(o.createdAt))}${o.scheduledAt?' · زمان ورود به انبار: '+esc(formatDateTime24(o.scheduledAt)):''}</p><strong>اقلام و مقدار درخواستی</strong>${items?`<ul>${items}</ul>`:'<p>قلمی ثبت نشده است.</p>'}</article>`;
  }).join('');
  $('#productionResults').innerHTML=orders||'<p>سفارشی یافت نشد.</p>';
  const pages=$('#productionPages');pages.innerHTML=`<span>تعداد: ${qty(data.total)}</span> <button type="button" class="btn btn-secondary btn-sm" data-prod-prev ${data.offset===0?'disabled':''}>صفحه قبل</button> <button type="button" class="btn btn-secondary btn-sm" data-prod-next ${data.offset+data.limit>=data.total?'disabled':''}>صفحه بعد</button>`;
  pages.querySelector('[data-prod-prev]').onclick=()=>{productionState.offset=Math.max(0,productionState.offset-productionState.limit);loadProductionOrders();};
  pages.querySelector('[data-prod-next]').onclick=()=>{productionState.offset+=productionState.limit;loadProductionOrders();};
 }catch(err){if(seq===productionState.sequence&&app.page==='production'&&$('#productionResults'))$('#productionResults').textContent='دریافت سفارش‌ها ناموفق بود: '+err.message;}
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
