'use strict';
/* Shows whether the app opens any WebSocket (Supabase Realtime). Add #ws to the end of the link. */
(function(){
 if(location.hash!=='#ws'||!window.WebSocket)return;
 const Native=window.WebSocket,opened=[];
 function Counted(url,protocols){
  opened.push(String(url).replace(/(apikey=)[^&]+/i,'$1...'));
  return protocols===undefined?new Native(url):new Native(url,protocols)}
 Counted.prototype=Native.prototype;
 ['CONNECTING','OPEN','CLOSING','CLOSED'].forEach(k=>{Counted[k]=Native[k]});
 window.WebSocket=Counted;
 const box=document.createElement('div');
 box.style.cssText='position:fixed;left:8px;bottom:8px;z-index:998;background:#101a30;color:#fff;font:12px/1.5 system-ui,sans-serif;padding:8px 10px;border-radius:8px;max-width:86%;white-space:pre-wrap;word-break:break-all';
 box.onclick=()=>box.remove();
 document.body.appendChild(box);
 const draw=()=>{
  let ch='unknown';
  try{if(typeof sb!=='undefined'&&sb.getChannels)ch=sb.getChannels().length}catch(e){}
  box.textContent='WebSocket connections opened by the app: '+opened.length
   +'\nSupabase Realtime channels: '+ch
   +(opened.length?'\n'+opened.join('\n'):'\nThe app has not opened any WebSocket.')
   +'\n(tap to hide)'};
 draw();setInterval(draw,2000);
})();
