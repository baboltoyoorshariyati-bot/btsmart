'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
test('reused upserts preserve rollback, triggers, external commits, restore and connection lifecycle',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'bt-upsert-cache-'));process.env.DATA_DIR=dir;process.env.ADMIN_INITIAL_PASSWORD='Initial!2345';
 const store=require('../lib/store'),transaction=require('../lib/transport-transaction'),{DatabaseSync}=require('node:sqlite');
 try{
  store.init();const db=()=>store.get(),sql=store.sql;
  transaction(()=>db().orders.push({id:'cached',orderType:'REMOTE',status:'WAREHOUSE_PENDING',orderNo:'10',createdAt:'2025-01-01T12:00:00Z'}));
  transaction(()=>{db().orders.find(o=>o.id==='cached').status='WAREHOUSE_PREPARING';});
  assert.throws(()=>transaction(()=>{db().orders.find(o=>o.id==='cached').status='SETTLEMENT_PENDING';throw Error('rollback');}),/rollback/);
  assert.equal(db().orders.find(o=>o.id==='cached').status,'WAREHOUSE_PREPARING');
  const raw=sql.init();raw.exec("CREATE TRIGGER reject_cached BEFORE UPDATE ON orders WHEN NEW.id='cached' BEGIN SELECT RAISE(ABORT,'reject cached update'); END");
  assert.throws(()=>transaction(()=>{db().orders.find(o=>o.id==='cached').status='CLOSED';}),/reject cached update/);
  assert.equal(db().orders.find(o=>o.id==='cached').status,'WAREHOUSE_PREPARING');raw.exec('DROP TRIGGER reject_cached');
  transaction(()=>{db().orders.find(o=>o.id==='cached').status='SETTLEMENT_PENDING';});
  assert.equal(sql.get("SELECT status FROM orders WHERE id='cached'").status,'SETTLEMENT_PENDING');
  const external=new DatabaseSync(sql.dbFile());try{const row=external.prepare('SELECT payload FROM orders WHERE id=?').get('cached'),record=JSON.parse(row.payload);record.status='SETTLED';external.prepare('UPDATE orders SET status=?,payload=? WHERE id=?').run(record.status,JSON.stringify(record),'cached');}finally{external.close();}
  transaction(()=>{const current=db().orders.find(o=>o.id==='cached');assert.equal(current.status,'SETTLED');current.orderNo='11';});
  const backup=path.join(dir,'snapshot.db');sql.vacuumInto(backup);transaction(()=>{db().orders.find(o=>o.id==='cached').orderNo='12';});sql.restoreSnapshot(backup);store.reloadFromSql();
  assert.equal(db().orders.find(o=>o.id==='cached').orderNo,'11');transaction(()=>{db().orders.find(o=>o.id==='cached').orderNo='13';});
  assert.equal(sql.get("SELECT order_no FROM orders WHERE id='cached'").order_no,'13');sql.close();sql.init();sql.put('orders',{id:'after-reopen',status:'WAREHOUSE_PENDING',orderNo:'20'},true);assert.equal(sql.get("SELECT order_no FROM orders WHERE id='after-reopen'").order_no,'20');
 }finally{store.sql.close();fs.rmSync(dir,{recursive:true,force:true});}
});
