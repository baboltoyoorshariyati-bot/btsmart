'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const http=require('node:http');
const {withBodyDeadline,STANDARD_MS,BACKUP_MS}=require('../lib/request-deadline');
test('ordinary request bodies retain a short deadline while the backup route allows a longer stream',async()=>{
 const server=http.createServer(withBodyDeadline((req,res)=>{req.resume();req.on('end',()=>res.end('ok'));},{standardMs:40,backupMs:400}));
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const port=server.address().port;
 const post=(path,delay)=>new Promise((resolve,reject)=>{
  const req=http.request({host:'127.0.0.1',port,path,method:'POST',headers:{'Content-Length':'2'}},res=>{res.resume();res.on('end',()=>resolve(res.statusCode));});
  req.on('error',reject);req.write('a');setTimeout(()=>{if(!req.destroyed)req.end('b');},delay);
 });
 try{assert.equal(await post('/api/ordinary',100),408);assert.equal(await post('/api/admin/backups/upload',100),200);assert.equal(await post('/api/admin/backups/upload?x=1',500),408);assert.equal(STANDARD_MS,30000);assert.equal(BACKUP_MS,7200000);}
 finally{await new Promise(resolve=>server.close(resolve));}
});
