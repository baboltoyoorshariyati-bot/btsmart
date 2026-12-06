'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {EDIT_WINDOW_MS,documentEditExpiry,withinDocumentEditWindow}=require('../lib/document-edit-window');
test('document deadline is seven elapsed days, inclusive at the last millisecond',()=>{
 const base='2026-11-01T12:00:00.000Z',start=Date.parse(base);
 assert.equal(EDIT_WINDOW_MS,168*60*60*1000);
 assert.equal(documentEditExpiry(base),'2026-11-08T12:00:00.000Z');
 for(const delta of [4*24*60*60*1000,EDIT_WINDOW_MS-1,EDIT_WINDOW_MS])assert(withinDocumentEditWindow(base,start+delta));
 assert.equal(withinDocumentEditWindow(base,start+EDIT_WINDOW_MS+1),false);
 for(const value of ['',null,'invalid']){assert.equal(documentEditExpiry(value),null);assert.equal(withinDocumentEditWindow(value,start),false);}
});
test('warehouse queue uses the API effective expiry and has an equivalent seven-day fallback',()=>{
 const src=fs.readFileSync(path.join(__dirname,'../public/ui2.js'),'utf8');
 let now=Date.parse('2026-11-05T12:00:00Z');const ctx={serverEpoch:()=>now};vm.createContext(ctx);
 vm.runInContext(src.slice(src.indexOf('function whDocumentEditExpired('),src.indexOf('function whDocumentEditQueueRow(')),ctx);
 const baseAt='2026-11-01T12:00:00.000Z',expiresAt=documentEditExpiry(baseAt);
 assert.equal(ctx.whDocumentEditExpired({baseAt,expiresAt}),false);assert.equal(ctx.whDocumentEditExpired({baseAt}),false);
 now=Date.parse(expiresAt);assert.equal(ctx.whDocumentEditExpired({baseAt,expiresAt}),false);assert.equal(ctx.whDocumentEditExpired({baseAt}),false);
 now++;assert.equal(ctx.whDocumentEditExpired({baseAt,expiresAt}),true);assert.equal(ctx.whDocumentEditExpired({baseAt}),true);
 assert.equal(ctx.whDocumentEditExpired({baseAt:'invalid'}),true);
});
