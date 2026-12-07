'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const escape=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
for(const [file,end] of [['public/app.js','function printCss('],['public/ui2.js','async function printInvoice(']]){
 const text=fs.readFileSync(file,'utf8');const start=text.indexOf('function invoiceHtml(o,paySel){');const stop=text.indexOf(end,start);
 const ctx={esc:escape,fa:String,qty:String,money:String,dt:String,n:Number,dateLabel:String,settlementMethodLabel:m=>m.type,storeRunInvoiceLines:()=>[],transportDeliverySignatureHtml:()=>''};vm.createContext(ctx);vm.runInContext(text.slice(start,stop),ctx);
 const base={orderType:'REMOTE',customer:{name:'مشتری'},items:[],payment:{totalAmount:0}};
 test(`${file}: sales invoice includes confirmed seals and escapes them, never drafts`,()=>{
  const doc=ctx.invoiceHtml({...base,warehouseCompletedAt:'now',warehouseSealNumbers:['A-01','<B>'],warehouseWeightDraft:{sealNumbers:['DRAFT']}});
  assert.match(doc,/شماره پلمپ/);assert.match(doc,/A-01/);assert.match(doc,/&lt;B&gt;/);assert.doesNotMatch(doc,/<B>|DRAFT/);
  assert.doesNotMatch(ctx.invoiceHtml({...base,warehouseWeightDraft:{sealNumbers:['DRAFT']},warehouseSealNumbers:['NOT-FINAL']}),/پلمپ|DRAFT|NOT-FINAL/);
  assert.doesNotMatch(ctx.invoiceHtml({...base,warehouseCompletedAt:'now',warehouseSealNumbers:[]}),/شماره پلمپ/);
  assert.match(ctx.invoiceHtml({...base,pickupHandover:{document:{sealNumbers:['SNAPSHOT']}}}),/SNAPSHOT/);
  assert.match(ctx.invoiceHtml({...base,transportHandovers:{'0':{document:{sealNumbers:['TRANSPORT']}}}}),/TRANSPORT/);
 });
 test(`${file}: store service invoices use only the selected service`,()=>{
  const order={...base,orderType:'STORE',storeRunOps:{r1Shipment:{sealNumbers:['RUN-1']},r2Shipment:{sealNumbers:['RUN-2']}},transportHandovers:{'1':{document:{sealNumbers:['PHYSICAL-1']}}},storeSealDrafts:{'2':{sealNumbers:['DRAFT']}}};
  const first=ctx.invoiceHtml(order,{deliveryRun:1}),second=ctx.invoiceHtml(order,{deliveryRun:2}),unknown=ctx.invoiceHtml(order,{});
  assert.match(first,/PHYSICAL-1/);assert.doesNotMatch(first,/RUN-1|RUN-2|DRAFT/);assert.match(second,/RUN-2/);assert.doesNotMatch(second,/PHYSICAL-1|RUN-1|DRAFT/);assert.doesNotMatch(unknown,/شماره پلمپ|RUN-1|RUN-2|DRAFT/);
 });
}
test('distribution draft invoice prints only supplied final seals',()=>{
 const text=fs.readFileSync('public/ui2.js','utf8'),ctx={esc:escape,fa:String,qty:String,money:String,dt:String,dateLabel:String,transportDeliverySignatureHtml:()=>''};vm.createContext(ctx);
 vm.runInContext(text.slice(text.indexOf('function transportDraftInvoiceHtml('),text.indexOf('async function transportDraftPreview(')),ctx);
 const html=ctx.transportDraftInvoiceHtml({sealNumbers:['X-1','<seal>']},{priceLines:[]});assert.match(html,/X-1/);assert.match(html,/&lt;seal&gt;/);assert.doesNotMatch(ctx.transportDraftInvoiceHtml({}, {priceLines:[]}),/شماره پلمپ/);
});
