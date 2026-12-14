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
