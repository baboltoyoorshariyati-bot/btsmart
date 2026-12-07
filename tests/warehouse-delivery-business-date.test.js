'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('public/ui2.js','utf8');
const code=source.slice(source.indexOf('function wh38OrdersTable('),source.indexOf('function wh38Tabs('));
const ctx={dateLabel:String,formatDateTime24:String,fa:String,esc:String,storeAwareOrderName:()=> 'مشتری',icon:()=>'',app:{features:{}}};
vm.createContext(ctx);vm.runInContext(code,ctx);
test('warehouse lists show business due and registration without inventing a delivery date',()=>{
 const o={id:'1',createdAt:'2026-12-05T13:00:00Z',scheduledBusinessDay:'2026-12-07',scheduledDate:'2026-12-05',deliveryDate:'2026-12-05'};
 const original=JSON.stringify(o);
 for(const kind of ['incoming','preparing']){
  const html=ctx.wh38OrdersTable([o],kind);
  assert.match(html,/data-label="موعد کاری"[^]*?2026-12-07/);
  assert.match(html,/data-label="تاریخ ثبت"[^]*?2026-12-05T13:00:00Z/);
  assert.doesNotMatch(html,/تاریخ تحویل/);
 }
 assert.equal(JSON.stringify(o),original);
});
