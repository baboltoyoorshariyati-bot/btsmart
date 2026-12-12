'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),{spawn}=require('node:child_process'),http=require('node:http'),zlib=require('node:zlib'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),net=require('node:net');
test('static compression, validators and API no-store on real HTTP', {timeout:45000},async()=>{
 const port=await new Promise(resolve=>{const s=net.createServer().listen(0,'127.0.0.1',()=>{const p=s.address().port;s.close(()=>resolve(p));});});
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'bt-static-'));const proc=spawn(process.execPath,['server.js'],{cwd:path.join(__dirname,'..'),env:{...process.env,PORT:String(port),HOST:'127.0.0.1',DATA_DIR:dir,ADMIN_INITIAL_PASSWORD:'Initial!2345'},stdio:['ignore','pipe','pipe']});
 const get=(url,headers={},method='GET')=>new Promise((resolve,reject)=>{const q=http.request({host:'127.0.0.1',port,path:url,method,headers},r=>{const chunks=[];r.on('data',c=>chunks.push(c));r.on('end',()=>resolve({status:r.statusCode,headers:r.headers,body:Buffer.concat(chunks)}));});q.on('error',reject);q.end();});
 try{
  await new Promise((resolve,reject)=>{const t=setTimeout(()=>reject(Error('startup timeout')),15000);proc.stdout.on('data',d=>{if(String(d).includes('"listening"')){clearTimeout(t);resolve();}});proc.once('exit',c=>reject(Error('exit '+c)));});
  const original=await get('/app.js');assert.equal(original.status,200);assert.equal(original.headers['content-encoding'],undefined);assert.equal(original.headers['cache-control'],'no-cache');assert.match(original.headers.vary,/Accept-Encoding/i);assert(original.headers.etag);
  const zipped=await get('/app.js',{'accept-encoding':'br, gzip'});assert.equal(zipped.headers['content-encoding'],'gzip');assert.equal(Number(zipped.headers['content-length']),zipped.body.length);assert(zipped.body.length<original.body.length*0.5);assert.deepEqual(zlib.gunzipSync(zipped.body),original.body);assert.equal(zipped.headers.etag,original.headers.etag);
  const no=await get('/app.js',{'accept-encoding':'*;q=1, gzip;q=0'});assert.equal(no.headers['content-encoding'],undefined);assert.deepEqual(no.body,original.body);
  const notModified=await get('/app.js',{'accept-encoding':'gzip','if-none-match':original.headers.etag});assert.equal(notModified.status,304);assert.equal(notModified.body.length,0);assert.equal(notModified.headers.etag,original.headers.etag);assert.match(notModified.headers.vary,/Accept-Encoding/i);
  const head=await get('/app.js',{'accept-encoding':'gzip'},'HEAD');assert.equal(head.status,200);assert.equal(head.headers['content-encoding'],'gzip');assert.equal(Number(head.headers['content-length']),zipped.body.length);assert.equal(head.body.length,0);
  const api=await get('/api/health',{'accept-encoding':'gzip','if-none-match':original.headers.etag});assert.equal(api.status,200);assert.equal(api.headers['cache-control'],'no-store');assert.equal(api.headers['content-encoding'],undefined);assert.equal(api.headers.etag,undefined);
  const index=await get('/',{'accept-encoding':'gzip'});assert.equal(index.status,200);assert.equal(index.headers['cache-control'],'no-cache');
 }finally{if(proc.exitCode===null&&proc.signalCode===null){const done=new Promise(r=>proc.once('exit',r));proc.kill('SIGTERM');await done;}fs.rmSync(dir,{recursive:true,force:true});}
});
