'use strict';
// Validate a request's explicit selection separately from warehouse weights.
// `original` is always one service's complete, version-checked document.
const {fail}=require('./http');
const clone=x=>JSON.parse(JSON.stringify(x));
function proposal(original,selection,products){
 if(!Array.isArray(selection)||!selection.length||selection.length>100)fail(400,'حداقل یک محصول از همین سرویس انتخاب کنید.');
 const originals=new Map(original.map(row=>[row?.itemId,row])),seen=new Map();
 if(originals.size!==original.length||original.some(row=>!row||typeof row.itemId!=='string'||!row.itemId))fail(409,'شناسه ردیف‌های سند معتبر نیست؛ بررسی مدیر لازم است.');
 for(const row of selection){
  if(!row||typeof row!=='object'||Array.isArray(row)||Object.keys(row).some(k=>!['itemId','productId'].includes(k)))fail(400,'در درخواست فقط محصول قابل انتخاب است؛ وزن را انبار تعیین می‌کند.');
  const itemId=String(row.itemId||''),old=originals.get(itemId);if(!old||seen.has(itemId))fail(400,'محصول تکراری یا خارج از سند سرویس است.');
  const productId=String(row.productId||old.productId||''),product=products.find(p=>p.id===productId&&(p.isActive||productId===old.productId));
  if(!product&&productId!==old.productId)fail(400,'محصول انتخاب‌شده معتبر یا فعال نیست.');
  if((old.outOfStock||old.deferred)&&productId!==old.productId)fail(409,'قلم تعیین‌تکلیف‌شده نیاز به بررسی مدیر دارد.');
  seen.set(itemId,{...clone(old),productId,productName:productId===old.productId?old.productName:product.name});
 }
 return {selectedItemIds:[...seen.keys()],proposedItems:original.map(row=>seen.get(row.itemId)||clone(row))};
}
// Merge warehouse results into the full versioned document. Product choices
// are fixed by the requester and only selected rows may be supplied here.
function mergeWarehouse(original,proposed,selectedItemIds,updates){
 if(!Array.isArray(selectedItemIds)||!selectedItemIds.length||new Set(selectedItemIds).size!==selectedItemIds.length)fail(409,'انتخاب محصولات درخواست معتبر نیست؛ بررسی مدیر لازم است.');
 if(!Array.isArray(original)||!Array.isArray(proposed)||original.length!==proposed.length)fail(409,'نسخه سند درخواست معتبر نیست؛ بررسی مدیر لازم است.');
 const originals=new Map(original.map(row=>[row.itemId,row])),selected=new Set(selectedItemIds),proposedById=new Map(proposed.map(row=>[row.itemId,row]));
 if(originals.size!==original.length||proposedById.size!==proposed.length||selectedItemIds.some(id=>!originals.has(id)||!proposedById.has(id)))fail(409,'ردیف‌های سند درخواست معتبر نیست؛ بررسی مدیر لازم است.');
 if(!Array.isArray(updates)||updates.length!==selected.size)fail(400,'وزن تمام محصولات انتخاب‌شده را وارد کنید.');
 const byId=new Map();for(const row of updates){
  if(!row||typeof row!=='object'||Array.isArray(row)||Object.keys(row).some(k=>!['itemId','deliveredKg','weighings'].includes(k)))fail(400,'انبار فقط وزن محصولات انتخاب‌شده را تعیین می‌کند.');
  const id=String(row.itemId||'');if(!selected.has(id)||byId.has(id))fail(400,'محصول تکراری یا خارج از درخواست است.');
  const old=originals.get(id),current=proposedById.get(id);
  if(current.itemId!==old.itemId)fail(409,'ردیف درخواست تغییر کرده است.');
  if(row.deliveredKg==null||String(row.deliveredKg).trim()==='')fail(400,'وزن هر محصول الزامی است.');
  const kg=require('./validate').number(row.deliveredKg,{field:'وزن خالص',min:(old.outOfStock||old.deferred||Number(old.deliveredKg)===0)?0:0.001,max:require('./validate').MAX_QTY});
  if((old.outOfStock||old.deferred||Number(old.deliveredKg)===0)&&kg!==0)fail(409,'قلم تعیین‌تکلیف‌شده نیاز به بررسی مدیر دارد.');
  if(Math.abs(kg*1000-Math.round(kg*1000))>1e-7)fail(400,'وزن حداکثر سه رقم اعشار دارد.');
  const weighing=row.weighings===undefined?null:require('./warehouse-weighing').weighingsFor(row.weighings);
  if(weighing&&weighing.netKg!==kg)fail(400,'جمع نوبت‌های وزن‌کشی با وزن اصلاحی یکسان نیست.');
  byId.set(id,{...clone(current),deliveredKg:kg,...(weighing?{weighings:weighing.rows,missingWeighings:false}:kg!==Number(old.deliveredKg)?{weighings:null,missingWeighings:true}:{})});
 }
 return original.map(row=>selected.has(row.itemId)?byId.get(row.itemId):clone(row));
}
module.exports={proposal,mergeWarehouse};
