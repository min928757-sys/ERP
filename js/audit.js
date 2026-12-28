'use strict';
/* Write audit. Add #audit to the end of the link, then use the app as usual.
   It lists every direct write to the invoice tables. Step 4b switches those direct writes off, so this list must stay empty. */
(function(){
 if(location.hash!=='#audit'||typeof sb==='undefined')return;
 const PROT=new Set(['documents','document_lines','payments','receipts','receipt_lines','deliveries','delivery_lines']),hits={};
 const from=sb.from.bind(sb);
 sb.from=function(t){
  const q=from(t);
  if(PROT.has(t))['insert','update','upsert','delete'].forEach(m=>{
   const f=q[m];
   if(typeof f==='function')q[m]=function(){const k=t+' ('+m+')';hits[k]=(hits[k]||0)+1;return f.apply(this,arguments)}});
  return q};
 const box=document.createElement('div');
 box.style.cssText='position:fixed;left:8px;bottom:8px;z-index:998;background:#101a30;color:#fff;font:12px/1.6 system-ui,sans-serif;padding:8px 10px;border-radius:8px;max-width:92%;white-space:pre-wrap';
 box.onclick=()=>box.remove();
 document.body.appendChild(box);
 const draw=()=>{
  const k=Object.keys(hits);
  box.textContent='Direct writes to the invoice tables since this page opened:\n'
   +(k.length?k.map(x=>'  '+x+' x '+hits[x]).join('\n')+'\nThese would stop working after step 4b. Tell your assistant what you did just before.':'  none')
   +'\n(tap to hide)'};
 draw();setInterval(draw,1000);
})();
