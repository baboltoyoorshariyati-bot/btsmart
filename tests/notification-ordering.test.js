'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const core=fs.readFileSync('lib/routes/core.js','utf8');
test('chronological inbox mixes unread and latest read, with deterministic ties and undated legacy last',()=>{
 const user={id:'one',roleCode:'sales'},notifications=[
  {id:'old-unread',createdAt:'2020-01-01T00:00:00Z'},
  {id:'tie-b',createdAt:'2026-01-01T00:00:00Z'},
  {id:'new-read',createdAt:'2026-01-03T00:00:00+02:00',readBy:['one']},
  {id:'invalid',createdAt:'invalid'},
  {id:'tie-a',createdAt:'2026-01-01T00:00:00Z',readBy:['one']},
  {id:'mid-unread',createdAt:'2026-01-02T00:00:00Z'},
  {id:'no-date'}
 ].map(x=>({targetRole:'sales',type:'TEST',...x}));
 const context={store:{get:()=>({notifications})},normalizeRole:x=>x,notificationSection:()=>null};vm.createContext(context);
 vm.runInContext(core.slice(core.indexOf('const roleOf'),core.indexOf('// Map each recorded event')),context);
 vm.runInContext(core.slice(core.indexOf('const notifReadFor'),core.indexOf("route('GET', '/api/notifications'")),context);
 const get=()=>context.notificationSnapshot(user);
 assert.deepEqual(Array.from(get().notifications,n=>n.id),['new-read','mid-unread','tie-a','tie-b','old-unread','invalid','no-date']);assert.equal(get().unread,5);
 notifications.reverse();assert.deepEqual(Array.from(get().notifications,n=>n.id),['new-read','mid-unread','tie-a','tie-b','old-unread','invalid','no-date']);
 notifications.push(...Array.from({length:90},(_,i)=>({id:`read-${i}`,targetRole:'sales',isRead:true,createdAt:new Date(Date.UTC(2025,0,1+i)).toISOString()})));
 let snap=get();assert.equal(snap.notifications.length,80);assert.equal(snap.unread,5);assert(snap.notifications.some(n=>n.id==='old-unread'));assert(!snap.notifications.some(n=>n.id==='read-0'));assert(snap.notifications.some(n=>n.id==='read-89'));
 notifications.push(...Array.from({length:81},(_,i)=>({id:`unread-${i}`,targetRole:'sales',createdAt:new Date(Date.UTC(2024,0,1+i)).toISOString()})));
 snap=get();assert.equal(snap.notifications.length,86);assert.equal(snap.unread,86);assert(snap.notifications.every(n=>!n.isRead));
});
