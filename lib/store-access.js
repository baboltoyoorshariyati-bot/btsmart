'use strict';
const admin=user=>user?.roleCode==='admin';
// Branch numbers on orders are historical snapshots: never infer them from the
// owner's current account, which may have since been moved to another branch.
function branchNumber(value){
 if(value===null||value===undefined||value===''||typeof value==='boolean')return null;
 const s=String(value).trim();
 if(!/^\d+$/.test(s))return null;
 const n=Number(s);return Number.isSafeInteger(n)&&n>=1&&n<=59?n:null;
}
function owns(user,order){
 if(admin(user))return true;
 if(user?.roleCode!=='store'||order?.orderType!=='STORE')return false;
 const branch=branchNumber(user.branchNo),orderBranch=branchNumber(order.branchNo);
 if(orderBranch!==null)return branch!==null&&branch===orderBranch;
 // For genuinely unassigned legacy orders, preserve the original owner's
 // access, but never guess a branch from a name or a now-moved account.
 if(order.branchNo!==null&&order.branchNo!==undefined&&String(order.branchNo).trim()!=='')return false;
 return !!user.id&&order.storeId===user.id;
}
module.exports={admin,owns};
