'use strict';
/* "A new version is available" bar.
   Needs version.js, which Netlify makes at every deploy (see the build command).
   Test links: add #updshow (shows the bar once) or #updtest (checks every 20 seconds) to the end of the link. */
(function(){
 const mine=window.APP_VERSION,test=location.hash==='#updtest',preview=location.hash==='#updshow';
 if(!mine&&!preview)return;
 const EVERY=(test?20:15*60)*1000,AWAY=5*60*1000;
 let shown=false,hiddenAt=0,snooze=0,busy=false;
 function show(){
  if(shown)return;
  shown=true;
  const b=document.createElement('div');
  b.id='updbar';
  b.style.cssText='position:fixed;left:0;right:0;top:0;z-index:150;background:#fff4dd;color:#8a5300;border-bottom:1px solid #f0d9a8;padding:calc(8px + env(safe-area-inset-top,0px)) 12px 8px;display:flex;gap:8px;align-items:center;flex-wrap:wrap;font:13px/1.4 system-ui,sans-serif';
  b.innerHTML='<span style="flex:1;min-width:200px"><b>A new version of RetailPro is available.</b> Finish what you are doing and save it first, then reload.</span>'
   +'<button class="btn sm primary" id="upd_go">Reload now</button><button class="btn sm" id="upd_later">Later</button>';
  document.body.appendChild(b);
  document.getElementById('upd_go').onclick=()=>location.reload();
  document.getElementById('upd_later').onclick=()=>{b.remove();shown=false;snooze=Date.now()+30*60*1000}}
 async function check(){
  if(busy||shown||Date.now()<snooze||!mine)return;
  busy=true;
  try{
   const r=await fetch('/version.js?_='+Date.now(),{cache:'no-store'});
   if(!r.ok)return;
   const m=/APP_VERSION\s*=\s*'([^']*)'/.exec(await r.text());
   if(m&&m[1]&&m[1]!==mine)show()
  }catch(e){}
  finally{busy=false}}
 if(preview){setTimeout(show,800);return}
 setInterval(()=>{if(document.visibilityState==='visible')check()},EVERY);
 document.addEventListener('visibilitychange',()=>{
  if(document.visibilityState==='hidden')hiddenAt=Date.now();
  else if(hiddenAt&&Date.now()-hiddenAt>AWAY){hiddenAt=0;check()}});
 window.addEventListener('online',check);
})();
