'use strict';
(async function(){
  const params=new URLSearchParams(window.frameElement?.dataset.printQuery || location.search),id=params.get('id'),run=Number(params.get('run'));
  const message=document.getElementById('service-message');
  const set=(id,value)=>{document.getElementById(id).textContent=value||'—';};
  const qty=v=>new Intl.NumberFormat('fa-IR',{maximumFractionDigits:3}).format(Number(v||0));
  const fa=v=>String(v).replace(/\d/g,d=>'۰۱۲۳۴۵۶۷۸۹'[d]);
  const date=v=>{if(!v)return '—';const d=new Date(v);if(Number.isNaN(d.getTime()))return String(v);const parts=Object.fromEntries(new Intl.DateTimeFormat('fa-IR-u-ca-persian',{year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(d).map(x=>[x.type,x.value]));return `${parts.year}/${parts.month}/${parts.day} • ${parts.hour}:${parts.minute}`;};
  const day=v=>{if(!v)return 'تعیین نشده';const match=/^(\d{4})-(\d{2})-(\d{2})$/.exec(v);if(!match)return 'تعیین نشده';const d=new Date(Date.UTC(Number(match[1]),Number(match[2])-1,Number(match[3]),12));return new Intl.DateTimeFormat('fa-IR-u-ca-persian',{year:'numeric',month:'2-digit',day:'2-digit',timeZone:'UTC'}).format(d);};
  try{
    if(!id || ![1,2].includes(run)) throw Error('شناسهٔ سفارش یا شمارهٔ سرویس معتبر نیست.');
    const response=await fetch('/api/orders/'+encodeURIComponent(id)+'/store-run/print/'+run,{credentials:'same-origin'});
    const data=await response.json();if(!response.ok)throw Error(data.error||'دریافت اطلاعات سرویس ناموفق بود.');
    const d=data.document,partial=d.storeOrderKind==='PARTIAL',label=partial?'سفارش جزئی':run===2?'دوم':'اول';document.title=partial?'برگه وزنی سفارش جزئی':'برگه سرویس '+label;
    if(partial)document.querySelector('#service-run').previousElementSibling.textContent='نوع سفارش';
    if(d.correctedDocument){
      document.querySelector('.service-table thead th:nth-child(5)').textContent='وزن اصلاح‌شده انبار (کیلوگرم)';
      document.querySelector('.service-table thead th:nth-child(8)').textContent='خالص تحویل ثبت‌شده قبلی (کیلوگرم)';
      document.querySelector('.service-total span').textContent='جمع وزن اصلاح‌شده انبار';
      document.querySelector('.service-note').textContent='نسخه اصلاح‌شده وزنی یا محصول؛ مرجوعی، کسری و خالص تحویل بر اساس سابقه تحویل قبلی هستند و تغییر نکرده‌اند. این برگه جایگزین سند امضاشده تحویل فیزیکی نیست.';
      document.querySelector('.service-signatures').hidden=true;
    }
    set('service-heading',partial?'برگه وزنی سفارش جزئی':'برگه وزنی سرویس '+label);set('service-order',fa(d.orderNo||'—'));set('service-store',d.storeName);set('service-date',day(d.scheduledBusinessDay));set('service-sent',date(d.sentAt));set('service-destination',d.dispatchPlace);set('service-run',label);
    const orderNote=document.getElementById('service-order-note'),warehouseNote=document.getElementById('service-document-note');
    if(d.notes)orderNote.textContent='توضیحات کلی سفارش: '+d.notes;
    if(d.documentNote)warehouseNote.textContent='توضیحات کلی انبار: '+d.documentNote;
    const orderChoice=document.getElementById('service-print-order'),warehouseChoice=document.getElementById('service-print-warehouse');
    orderChoice.checked=params.get('orderNote')==='1';warehouseChoice.checked=params.get('warehouseNote')==='1';
    const syncNotes=()=>{orderNote.hidden=!(d.notes&&orderChoice.checked);warehouseNote.hidden=!(d.documentNote&&warehouseChoice.checked);};
    orderChoice.addEventListener('change',syncNotes);warehouseChoice.addEventListener('change',syncNotes);syncNotes();
    if(Array.isArray(d.requestRows)&&d.requestRows.some(r=>r.source==='ADDITION')){
      const rows=d.requestRows.filter(r=>String(r.description||'').trim());
      if(rows.length){const box=document.getElementById('service-request-notes'),heading=document.createElement('b'),explanation=document.createElement('p'),list=document.createElement('ul');heading.textContent='توضیحات ردیف‌های اولیه و افزوده‌شده:';explanation.textContent='وزن سند به ردیف‌های درخواست تفکیک نشده است.';for(const row of rows){const li=document.createElement('li');li.textContent=(row.productName||'محصول')+' — '+(row.requestedQty==null?'مقدار نامشخص':qty(row.requestedQty)+' '+(row.requestedUnit||''))+' — '+(row.source==='ADDITION'?'درخواست افزوده‌شده':'سفارش اولیه')+': '+row.description;list.append(li);}box.append(heading,explanation,list);box.hidden=false;}
    }
    if(Array.isArray(d.sealNumbers)&&d.sealNumbers.length){const seals=document.getElementById('service-seals');seals.textContent='شماره پلمپ: '+d.sealNumbers.map(fa).join('، ');seals.hidden=false;}
    const tbody=document.querySelector('.service-table tbody');
    const lines=params.get('merge')==='0'?(Array.isArray(d.lines)?d.lines.filter(x=>x&&!x.outOfStock):[]):groupStorePrintLines(d.lines);
    for(const [i,x] of lines.entries()){
      const tr=document.createElement('tr');
      for(const [column,value] of [fa(i+1),x.productName||'—',x.warehouseNote||'—',x.description||'—',...['deliveredKg','returnKg','shortageKg','netKg'].map(key=>x[key]==null?'—':qty(x[key]))].entries()){const td=document.createElement('td');td.textContent=value;tr.append(td);}
      tbody.append(tr);
    }
    set('service-total',lines.some(x=>x.deliveredKg==null)?'نامشخص':qty(lines.reduce((sum,x)=>sum+Number(x.deliveredKg||0),0))+' کیلوگرم');
    BTPrintDigits.convert(document.querySelector('.service-sheet'));
    document.title=BTPrintDigits.persian(document.title);
    message.hidden=true;document.querySelector('.service-sheet').hidden=false;
    if(document.fonts?.ready)await document.fonts.ready;
    await Promise.all([...document.images].map(img=>img.complete?Promise.resolve():new Promise(resolve=>{img.addEventListener('load',resolve,{once:true});img.addEventListener('error',resolve,{once:true});})));
    if(window.frameElement && window.parent.BTPrintFrame){window.parent.BTPrintFrame.ready(window);return;}
    document.querySelector('.service-tools').hidden=false;
    document.getElementById('service-print-button').addEventListener('click',()=>window.print());
  }catch(e){message.textContent=e.message||'دریافت اطلاعات سرویس ناموفق بود.';if(window.frameElement && window.parent.BTPrintFrame)window.parent.BTPrintFrame.fail(window,message.textContent);}
})();
