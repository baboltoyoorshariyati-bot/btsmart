'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {notificationDayScope}=require('../lib/notification-day'),core=fs.readFileSync('lib/routes/core.js','utf8');
test('inbox selects current business-day notices and orders read and unread chronologically',()=>{
 const user={id:'one',roleCode:'sales'},notifications=[
  {id:'old-unread',createdAt:'2020-01-01T00:00:00Z'},
  {id:'tie-b',createdAt:'2026-11-18T09:00:00'},
  {id:'new-read',createdAt:'2026-11-18T11:00:00',readBy:['one']},
  {id:'invalid',createdAt:'invalid'},
  {id:'tie-a',createdAt:'2026-11-18T09:00:00',readBy:['one']},
  {id:'mid-unread',createdAt:'2026-11-18T10:00:00'},
  {id:'no-date'}
 ].map(x=>({targetRole:'sales',type:'TEST',...x}));
 const db={notifications,meta:{businessDayActivatedAt:'2020-01-01T00:00:00Z'}};
 const context={store:{get:()=>db},normalizeRole:x=>x,notificationSection:()=>null,notificationDayScope:d=>notificationDayScope(d,new Date(2026,10,18,12))};vm.createContext(context);
 vm.runInContext(core.slice(core.indexOf('const roleOf'),core.indexOf('// Map each recorded event')),context);
 vm.runInContext(core.slice(core.indexOf('const notifReadFor'),core.indexOf("route('GET', '/api/notifications'")),context);
 const get=()=>context.notificationSnapshot(user);
 assert.deepEqual(Array.from(get().notifications,n=>n.id),['new-read','mid-unread','tie-a','tie-b']);assert.equal(get().unread,2);
 notifications.reverse();assert.deepEqual(Array.from(get().notifications,n=>n.id),['new-read','mid-unread','tie-a','tie-b']);
 notifications.push(...Array.from({length:90},(_,i)=>({id:`read-${i}`,targetRole:'sales',isRead:true,createdAt:new Date(2026,10,18,12,i).toISOString()})));
 let snap=get();assert.equal(snap.notifications.length,80);assert.equal(snap.unread,2);assert(!snap.notifications.some(n=>n.id==='old-unread'));assert(!snap.notifications.some(n=>n.id==='read-0'));assert(snap.notifications.some(n=>n.id==='read-89'));
 notifications.push(...Array.from({length:81},(_,i)=>({id:`unread-${i}`,targetRole:'sales',createdAt:new Date(2026,10,18,14,0,i).toISOString()})));
 snap=get();assert.equal(snap.notifications.length,83);assert.equal(snap.unread,83);assert(snap.notifications.every(n=>!n.isRead));
});
