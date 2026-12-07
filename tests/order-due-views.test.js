'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const day=require('../lib/business-day'),gateView=require('../lib/gate-order-view');
test('order due projection respects activation, date-only and missing appointments',()=>{
 const o={createdAt:'2026-11-18T12:00:00Z',scheduledAt:'2026-11-18T20:00'};
 const prev=process.env.TZ;process.env.TZ='UTC';try{
 assert.equal(day.orderScheduledDay(o,'2026-11-18T11:00:00Z'),'2026-11-19');
 assert.equal(day.orderScheduledDay(o,'2026-11-18T13:00:00Z'),'2026-11-18');
 assert.equal(day.orderScheduledDay({...o,scheduledAt:'2026-11-18'},'2026-11-18T11:00:00Z'),'2026-11-18');
 assert.equal(day.orderScheduledDay({...o,scheduledAt:null},'2026-11-18T11:00:00Z'),null);
 }finally{if(prev===undefined)delete process.env.TZ;else process.env.TZ=prev;}
 const gate=gateView({...o,scheduledBusinessDay:'2026-11-19',payment:{total:99},items:[]});assert.equal(gate.scheduledBusinessDay,'2026-11-19');assert.equal(gate.createdAt,o.createdAt);assert.equal(gate.scheduledAt,o.scheduledAt);assert(!JSON.stringify(gate).includes('payment'));
});
test('gate rows use server due day rather than created or entry timestamps',()=>{
 const src=fs.readFileSync('ui-src/ui2/04-gate.js','utf8');const start=src.indexOf('function gateExitRow('),end=src.indexOf('function renderGateExit(',start);
 const c={esc:v=>String(v??''),fa:String,dateLabel:String,formatDateTime24:v=>v||'—',storeAwareOrderPhone:()=>'',storeAwareOrderName:()=>'',plateViewHtml:()=>'',activeItemsOf:()=>[],qty:String,icon:()=>''};vm.createContext(c);vm.runInContext(src.slice(start,end),c);
 const o={id:'order',orderNo:'1',createdAt:'2026-11-18T10:00',enteredAt:'2026-11-18T15:00',scheduledBusinessDay:'2026-11-19'};
 for(const row of [c.gateExitRow(o),c.gatePickupExitRow(o),c.gateCancelledVisitRow({id:'v',order:o,createdAt:'2026-11-18T15:00'})]){assert.match(row,/تاریخ/);assert.match(row,/>2026-11-19<\/span>/);assert.match(row,/تاریخ ثبت سفارش: 2026-11-18T10:00/);assert.doesNotMatch(row,/>2026-11-18T15:00</);}
 assert.match(c.gateExitRow({...o,scheduledBusinessDay:null}),/>تعیین نشده<\/span>/);
});

test('CSV separates the server business day from the original timestamp',async()=>{
 const {streamCsv}=require('../lib/csv'),out=[];
 const report={columns:[{key:'createdAt',label:'تاریخ ثبت'},{key:'orderNo',label:'سفارش'}],rows:[{createdAt:'2026-11-18T20:00',orderNo:'1'},{createdAt:'2026-11-17T20:00',orderNo:'2'}],displayDays:[{createdAt:{kind:'due',day:'2026-11-19'}},{createdAt:{kind:'due',day:''}}]};
 await streamCsv({destroyed:false,write:s=>(out.push(s),true)},report);
 assert.match(out.join(''),/تاریخ,تاریخ ثبت واقعی,سفارش/);assert.match(out.join(''),/2026-11-19,2026-11-18T20:00,1/);assert.match(out.join(''),/\r\n,2026-11-17T20:00,2/);
});

test('due-date label is consistently named تاریخ in application assets and report exports',()=>{
 const paths=['ui-src','lib','public'];
 function files(dir){return fs.readdirSync(dir,{withFileTypes:true}).flatMap(entry=>{const name=dir+'/'+entry.name;return entry.isDirectory()?files(name):/\.(js|html)$/.test(name)?[name]:[];});}
 for(const file of paths.flatMap(files))assert.doesNotMatch(fs.readFileSync(file,'utf8'),/روز کاری موعد/,file);
});
