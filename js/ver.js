'use strict';
/* Shows which stages of the code are really running in this browser. Add #ver to the end of the link. */
(function(){
 if(location.hash!=='#ver')return;
 const has=(name,word)=>{try{return typeof window[name]==='function'&&String(window[name]).indexOf(word)>=0}catch(e){return false}};
 const yn=v=>v?'YES':'NO';
 const box=document.createElement('div');
 box.style.cssText='position:fixed;left:8px;bottom:8px;z-index:998;background:#101a30;color:#fff;font:12px/1.6 system-ui,sans-serif;padding:8px 10px;border-radius:8px;max-width:92%;white-space:pre-wrap;word-break:break-all';
 box.onclick=()=>box.remove();
 document.body.appendChild(box);
 const draw=()=>{
  box.textContent=
   'Version: '+(window.APP_VERSION?String(window.APP_VERSION).slice(0,10):'(no version.js)')
   +'\nInvoices by the database (save2): '+yn(has('docSave','save_document'))
   +'\nPayments by the database (save3): '+yn(has('rcvSave','receive_payment'))
   +'\nGoods, Stock In/Out, delete (save4): '+yn(has('grSave','save_receipt')&&has('adjSave','save_adjustment')&&has('docDel','delete_document'))
   +'\nFell back to the older way: invoices '+yn(S.ssWarned)+' · payments '+yn(S.ss3Warned)+' · goods/delete '+yn(S.ss4Warned)
   +'\n(tap to hide)'};
 draw();setInterval(draw,1000);
})();
