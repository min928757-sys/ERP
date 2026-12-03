'use strict';
/* Self-test for the Netlify route, the direct route (CORS) and the login.
   Open the app with #selftest at the end of the link, sign in, then tap "Run self-test".
   It only reads data. It never shows the token. */
(function(){
 if(location.hash!=='#selftest')return;
 const DIRECT='https://xlkafqqiiacnzqhixebu.supabase.co',PROXY=location.origin+'/sb',
  KEY='sb_publishable_aLwnGUpyhaxJqBqmOIy6dw_3pG_Lkwg',
  COL={PASS:'#0f9d58',FAIL:'#d92d20',WARN:'#c77700',INFO:'#667085'};
 const rows=[];let box=null,busy=false;
 const wait=(p,ms)=>Promise.race([p,new Promise((_,no)=>setTimeout(()=>no(new Error('no answer after '+Math.round(ms/1000)+' s')),ms))]);
 const mask=e=>String(e||'').replace(/^(.{2}).*(@.*)$/,'$1***$2');
 const add=(s,name,detail)=>{rows.push([s,name,detail]);draw()};
 async function hit(input,init){
  const t=performance.now();
  try{const r=await wait(fetch(input,init),12000);return{r,ms:Math.round(performance.now()-t)}}
  catch(e){return{e,ms:Math.round(performance.now()-t)}}}
 function show(name,x,ok,hint){
  const good=!x.e&&ok(x.r),what=x.e?('failed: '+x.e.message):('HTTP '+x.r.status);
  add(good?(x.ms>4000?'WARN':'PASS'):'FAIL',name,what+' · '+x.ms+' ms'+(good&&x.ms>4000?' (slow)':'')+(!good&&hint?' · '+hint:''));
  return good}
 function draw(msg){
  if(!box){
   box=document.createElement('div');
   box.style.cssText='position:fixed;inset:0;z-index:1000;background:#fff;overflow:auto;padding:16px;font:13px/1.5 system-ui,sans-serif;color:#1a2233';
   document.body.appendChild(box)}
  const n=s=>rows.filter(r=>r[0]===s).length;
  box.innerHTML='<div style="max-width:720px;margin:0 auto"><h2 style="font-size:18px">Self-test: login, Netlify route and CORS</h2>'
   +'<p style="color:#667085;margin:4px 0 12px">Read-only: nothing is saved or changed.'+(msg?' <b>'+esc(msg)+'</b>':'')+'</p>'
   +'<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px"><button class="btn primary" onclick="stRun()">Run again</button><button class="btn" onclick="stRefresh()">Test token renewal</button><button class="btn" onclick="stCopy()">Copy results</button><button class="btn" onclick="stClose()">Close</button></div>'
   +'<p><b>'+n('PASS')+'</b> passed · <b>'+n('WARN')+'</b> warnings · <b>'+n('FAIL')+'</b> failed</p>'
   +rows.map(r=>'<div style="border-bottom:1px solid #e3e8ef;padding:8px 0"><span style="display:inline-block;min-width:48px;font-weight:700;color:'+COL[r[0]]+'">'+r[0]+'</span> <b>'+esc(r[1])+'</b><div style="color:#667085;margin-left:52px;word-break:break-word">'+esc(r[2])+'</div></div>').join('')+'</div>'}

 async function run(){
  if(busy)return;
  busy=true;rows.length=0;draw('Running the tests...');
  try{
   const standalone=!!(navigator.standalone||(window.matchMedia&&matchMedia('(display-mode: standalone)').matches));
   add('INFO','Where this runs',location.origin+' · '+(standalone?'Home Screen app':'browser tab'));
   let st=false;
   try{localStorage.setItem('rp_t','1');st=localStorage.getItem('rp_t')==='1';localStorage.removeItem('rp_t')}catch(e){}
   add(st?'PASS':'FAIL','Browser storage',st?'works (the login is kept here)':'blocked: the login cannot be kept (private mode?)');
   let keys=[],nck=0;
   try{keys=Object.keys(localStorage).filter(k=>/^sb-.+-auth-token/.test(k))}catch(e){}
   try{nck=document.cookie.split(';').filter(c=>c.trim()).length}catch(e){}
   add('INFO','Where the login is kept',(keys.length?'localStorage key '+keys.join(', '):'no login key found')+' · cookies visible on this site: '+nck+' (the app does not use cookies for login)');

   const {data:{session}}=await sb.auth.getSession();
   if(!session){add('FAIL','Signed in','Not signed in. Sign in first, then press Run again.');return}
   const left=Math.round((session.expires_at*1000-Date.now())/60000);
   add('PASS','Signed in',mask(session.user&&session.user.email)+' · the access token is valid for about '+left+' more minutes and renews itself');
   const H={apikey:KEY,Authorization:'Bearer '+session.access_token},JH={...H,'Content-Type':'application/json'},
    px=(path,init)=>hit(new Request(PROXY+path,{cache:'no-store',...init})),
    cnt='/rest/v1/documents?select=id&tenant_id=eq.'+encodeURIComponent(T);

   add('INFO','Netlify route (/sb, same address as the app)','The browser sees one address here, so no CORS check applies.');
   show('Netlify: login check',await px('/auth/v1/user',{headers:H}),r=>r.status===200,'the token was not passed on, or it is no longer valid (sign in again)');
   show('Netlify: read data',await px('/rest/v1/tenants?select=id&limit=1',{headers:H}),r=>r.status===200);
   show('Netlify: function call (POST)',await px('/rest/v1/rpc/is_super',{method:'POST',headers:JH,body:'{}'}),r=>r.status===200);
   const pc=await px(cnt,{method:'HEAD',headers:{...H,Prefer:'count=exact'}}),pcr=pc.r&&pc.r.headers.get('content-range');
   add(pcr&&/\/\d+$/.test(pcr)?'PASS':'FAIL','Netlify: invoice count header',pc.e?('failed: '+pc.e.message):('Content-Range: '+(pcr||'missing')+' · '+pc.ms+' ms'));

   add('INFO','Direct route (supabase.co)','A different address from the app, so the browser applies CORS rules.');
   const reach=await hit(DIRECT+'/auth/v1/health?_='+Date.now(),{mode:'no-cors',cache:'no-store'});
   if(reach.e){
    add('WARN','Direct: reachable','No: '+reach.e.message+'. This network blocks Supabase or is too slow, so the app uses the Netlify route here. That is normal. Run the test again on another network (mobile data or VPN) to check CORS.')
   }else{
    add('PASS','Direct: reachable',reach.ms+' ms');
    show('Direct: login check (CORS with token)',await hit(DIRECT+'/auth/v1/user',{headers:H}),r=>r.status===200,'Supabase answered but the browser refused to read it: a CORS problem');
    show('Direct: read data with Range header',await hit(DIRECT+'/rest/v1/tenants?select=id',{headers:{...H,Range:'0-0','Range-Unit':'items'}}),r=>r.ok);
    show('Direct: function call (POST, preflight)',await hit(DIRECT+'/rest/v1/rpc/is_super',{method:'POST',headers:JH,body:'{}'}),r=>r.status===200);
    const dc=await hit(DIRECT+cnt,{method:'HEAD',headers:{...H,Prefer:'count=exact'}}),dcr=dc.r&&dc.r.headers.get('content-range');
    add(dcr&&/\/\d+$/.test(dcr)?'PASS':'WARN','Direct: invoice count header',dc.e?('failed: '+dc.e.message):('Content-Range: '+(dcr||'not readable')+' · '+dc.ms+' ms'+(dcr?'':' · the "changed invoices only" sync will do full downloads on this route')))}

   const t0=performance.now(),e2e=await wait(sb.rpc('is_super'),12000).then(r=>({r}),e=>({e}));
   const msg=e2e.e?e2e.e.message:(e2e.r.error?e2e.r.error.message:'works');
   add(e2e.e||e2e.r.error?'FAIL':'PASS','App request (as the app really sends it)',msg+' · route used: '+(window.sbRoute?window.sbRoute():'unknown')+' · '+Math.round(performance.now()-t0)+' ms');

   add('INFO','Email links return to',location.origin+location.pathname+'. This exact address must be listed in Supabase, Authentication, URL Configuration, Redirect URLs. The link inside the email opens supabase.co directly (not through Netlify).');
   if(!standalone)add('INFO','Safari storage rule','As I understand it, Safari may erase the saved login of a website that has not been opened for about 7 days. A Home Screen app is said to be exempt. This was not tested here.');
  }catch(e){add('FAIL','The test itself stopped',e.message||String(e))}
  finally{busy=false;draw()}}

 window.stRefresh=async function(){
  if(busy)return;
  busy=true;draw('Renewing the token...');
  const t=performance.now();
  try{
   const x=await wait(sb.auth.refreshSession(),15000);
   if(x.error||!x.data||!x.data.session)add('FAIL','Token renewal',(x.error&&x.error.message)||'no new session came back');
   else add('PASS','Token renewal','a new token was issued · route: '+(window.sbRoute?window.sbRoute():'?')+' · '+Math.round(performance.now()-t)+' ms');
  }catch(e){add('FAIL','Token renewal',e.message)}
  finally{busy=false;draw()}};

 const fab=document.createElement('button');
 fab.className='btn primary';fab.textContent='Run self-test';
 fab.style.cssText='position:fixed;right:12px;bottom:12px;z-index:999';
 fab.onclick=()=>{fab.style.display='none';run()};
 document.body.appendChild(fab);
 window.stRun=run;
 window.stClose=()=>{if(box){box.remove();box=null}fab.style.display=''};
 window.stCopy=async function(){
  const txt=['Self-test '+new Date().toISOString(),'Page: '+location.origin,'Browser: '+navigator.userAgent,...rows.map(r=>r[0]+' | '+r[1]+' | '+r[2])].join('\n');
  try{await navigator.clipboard.writeText(txt);draw('Copied. Paste it into the chat.')}
  catch(e){draw('Could not copy. Please take a screenshot instead.')}};
})();
