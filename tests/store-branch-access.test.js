'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {owns}=require('../lib/store-access');
test('store access follows the recorded branch; unknown legacy orders are not guessed',()=>{
 const a={roleCode:'store',id:'a',branchNo:3},b={roleCode:'store',id:'b',branchNo:3},c={roleCode:'store',id:'c',branchNo:4};
 const order={orderType:'STORE',storeId:'a',branchNo:3};
 assert(owns(a,order));assert(owns(b,order));assert(!owns(c,order));assert(!owns({roleCode:'sales',id:'a',branchNo:3},order));
 assert(!owns({...a,branchNo:4},order),'the old owner cannot take another branch history when moving');
 assert(owns(b,{...order,branchNo:'03'}));assert(!owns(b,{...order,branchNo:4}));
 assert(owns(a,{...order,branchNo:null}));assert(!owns(b,{...order,branchNo:null}));
 for(const invalid of [false,'garbage',0,60])assert(!owns(a,{...order,branchNo:invalid}));
 assert(!owns({roleCode:'store',id:'a'},order));assert(!owns(b,{...order,orderType:'REMOTE'}));
});
