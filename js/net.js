'use strict';
/* Stage 14a: go straight to Supabase; use the Netlify proxy (/sb) only when the network blocks it.
   The app still creates its client with location.origin+'/sb', so the saved login keeps working. */
(function(){
 const DIRECT='https://xlkafqqiiacnzqhixebu.supabase.co',PROXY=location.origin+'/sb',KEY='rp_route',HOLD=30*60*1000,WAIT=6000;
 const real=window.fetch.bind(window),stat={direct:0,proxy:0},testing=location.hash==='#route';
 let mode='direct',ready=null;
 window.sbWhy='not checked yet';
 try{const s=JSON.parse(localStorage.getItem(KEY)||'null');
  if(!testing&&s&&s.m==='proxy'&&s.until>Date.now()){mode='proxy';ready=Promise.resolve();window.sbWhy='remembered: this network blocked Supabase earlier (kept for 30 minutes)'}}catch(e){}
 const save=()=>{try{localStorage.setItem(KEY,JSON.stringify({m:'proxy',until:Date.now()+HOLD}))}catch(e){}};
 const clear=()=>{try{localStorage.removeItem(KEY)}catch(e){}};
 /* one small check per page load: can this network reach Supabase? (any reply counts, even an error page) */
 const probe=()=>new Promise(done=>{
  const c=new AbortController(),t=setTimeout(()=>{c.abort();done(false)},WAIT);
  real(DIRECT+'/auth/v1/health?_='+Date.now(),{mode:'no-cors',cache:'no-store',signal:c.signal})
   .then(()=>{clearTimeout(t);done(true)},()=>{clearTimeout(t);done(false)})});
 const decide=()=>ready||(ready=probe().then(ok=>{
  if(ok){mode='direct';clear();window.sbWhy='Supabase is reachable directly'}
  else{mode='proxy';save();window.sbWhy='Supabase is blocked or too slow on this network'}}));
 window.sbStats=stat;window.sbRoute=()=>mode;
 window.fetch=function(input,init){
  if(typeof input!=='string'&&!(input instanceof URL))return real(input,init);
  const u=typeof input==='string'?input:input.href;
  if(u.indexOf(PROXY+'/')!==0)return real(input,init);
  const path=u.slice(PROXY.length);
  return decide().then(()=>{
   if(mode!=='direct'){stat.proxy++;return real(PROXY+path,init)}
   stat.direct++;
   return real(DIRECT+path,init).catch(e=>{
    if(e&&e.name==='AbortError')throw e;
    const m=String((init&&init.method)||'GET').toUpperCase();
    ready=null;                                   /* check again on the next request */
    if(m==='GET'||m==='HEAD'){mode='proxy';save();ready=Promise.resolve();window.sbWhy='a direct request failed, so Netlify is used now';stat.proxy++;return real(PROXY+path,init)}
    throw e})})};   /* saves are never repeated automatically */
})();
