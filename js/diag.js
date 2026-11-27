'use strict';
/* diagnostics: add #route to the end of the link to see how the app loads its data */
(function(){
 if(location.hash!=='#route')return;
 const box=document.createElement('div');
 box.style.cssText='position:fixed;left:8px;bottom:8px;z-index:998;background:#101a30;color:#fff;font:12px/1.5 system-ui,sans-serif;padding:8px 10px;border-radius:8px;max-width:78%;white-space:pre-wrap';
 box.textContent='Waiting for the first load...';
 box.onclick=()=>box.remove();
 document.body.appendChild(box);
 let n=0,ms=0;
 const show=()=>{
  const s=window.sbStats||{direct:0,proxy:0};
  box.textContent='Route now: '+(window.sbRoute?window.sbRoute():'?')+'\nWhy: '+(window.sbWhy||'?')
   +'\nDirect requests: '+s.direct+'\nVia Netlify: '+s.proxy
   +'\nInvoices on last load: '+(typeof LD!=='undefined'?LD.last:'?')
   +'\nLoads: '+n+' (last '+ms+' ms)\n(tap to hide)'};
 const _l=load;
 load=async function(){const t=performance.now(),ok=await _l();n++;ms=Math.round(performance.now()-t);show();return ok};
})();
