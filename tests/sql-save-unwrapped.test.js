'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
test('unwrapped live records retain exact serialized values and save reconciliation semantics',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'bt-save-raw-'));process.env.DATA_DIR=dir;process.env.ADMIN_INITIAL_PASSWORD='Initial!2345';
 const s=require('../lib/store'),live=require('../lib/live-collections'),{DatabaseSync}=require('node:sqlite');
 try{
  s.init();const db=s.get();db.orders.push({id:'r',orderType:'REMOTE',orderNo:'001',status:'WAREHOUSE_PENDING',name:'فارسی',nested:{flag:false,n:null,items:[{kg:2.5,text:'الف'},'x']}});
  const row=db.orders.find(o=>o.id==='r');assert.equal(JSON.stringify(row),JSON.stringify(live.unwrap(row)));
  let before=s.sql.writeStats();s.save();let after=s.sql.writeStats();assert.equal(after.upserts-before.upserts,0);assert.equal(s.sql.get("SELECT payload FROM orders WHERE id='r'").payload,JSON.stringify(row));
  row.nested.items[0].kg=5;row.nested.items.push({text:'جدید',zero:0});delete row.nested.flag;s.save();assert.equal(s.sql.get("SELECT payload FROM orders WHERE id='r'").payload,JSON.stringify(row));
  const external=new DatabaseSync(s.sql.dbFile());try{const newRow={...JSON.parse(JSON.stringify(row)),status:'SETTLED'};external.prepare('UPDATE orders SET status=?,payload=? WHERE id=?').run(newRow.status,JSON.stringify(newRow),'r');}finally{external.close();}
  s.refresh();assert.equal(s.get().orders.find(o=>o.id==='r').status,'SETTLED');s.save();assert.equal(s.sql.get("SELECT status FROM orders WHERE id='r'").status,'SETTLED');
  const ordinary=s.sql.load();ordinary.orders.push({id:'plain',orderNo:'002',status:'NEW',nested:{v:[1,2]}});s.sql.save(ordinary);s.reloadFromSql();assert.equal(s.get().orders.find(o=>o.id==='plain').nested.v[1],2);
 }finally{s.sql.close();fs.rmSync(dir,{recursive:true,force:true});}
});
