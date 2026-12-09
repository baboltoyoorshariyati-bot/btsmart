'use strict';
const assert=require('node:assert/strict');
// Check real rendered groups without changing their handlers or tab order.
module.exports=async function assertActionLayout(page,selector,{minButtons=2,widths=[320,390,768,1024,1440]}={}){
 const original=page.viewportSize();
 try{
  for(const width of widths){
   await page.setViewportSize({width,height:900});
   const result=await page.locator(selector).first().evaluate(group=>{
    const box=group.getBoundingClientRect(),buttons=[...group.querySelectorAll(':scope > button')].filter(b=>{const r=b.getBoundingClientRect();return r.width&&r.height&&getComputedStyle(b).visibility!=='hidden';});
    const rects=buttons.map(b=>b.getBoundingClientRect());
    return {display:getComputedStyle(group).display,pageOverflow:document.documentElement.scrollWidth-innerWidth,
     buttons:buttons.map((b,i)=>({text:b.innerText.trim(),left:rects[i].left-box.left,right:box.right-rects[i].right,top:rects[i].top-box.top,bottom:box.bottom-rects[i].bottom,width:rects[i].width,height:rects[i].height,scrollX:b.scrollWidth-b.clientWidth,scrollY:b.scrollHeight-b.clientHeight,order:getComputedStyle(b).order})),
     overlaps:rects.some((a,i)=>rects.some((b,j)=>j>i&&Math.min(a.right,b.right)-Math.max(a.left,b.left)>2&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>2))};
   });
   const tag=`${selector} @ ${width}: ${JSON.stringify(result)}`;
   assert.equal(result.display,'grid',tag);assert(result.buttons.length>=minButtons,tag);assert(result.pageOverflow<=1,tag);assert(!result.overlaps,tag);
   for(const b of result.buttons){assert(b.left>=-2&&b.right>=-2&&b.top>=-2&&b.bottom>=-2,tag);assert(b.height>=43&&b.scrollX<=2&&b.scrollY<=2,tag);assert.equal(b.order,'0',tag);}
   if(width<=480){const first=result.buttons[0].width;assert(result.buttons.every(b=>Math.abs(b.width-first)<2),tag);}
  }
  const keyboard=page.locator(selector).first().locator(':scope > button:not([disabled])');
  if(await keyboard.count()>=2){await keyboard.nth(0).focus();await page.keyboard.press('Tab');assert.equal(await keyboard.nth(1).evaluate(el=>document.activeElement===el),true,`${selector}: keyboard focus follows source order`);}
 }finally{if(original)await page.setViewportSize(original);}
};
