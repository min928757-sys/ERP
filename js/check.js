'use strict';
/* Data check (shop owner only). Add #check to the end of the link, sign in, then tap "Run data check".
   It compares the stock the app works out with the stock the database works out, and looks for broken records.
   It only reads data. It never changes anything. */
(function(){
 if(location.hash!=='#check')return;
 const COL={PASS:'#0f9d58',FAIL:'#d92d20',WARN:'#c77700',INFO:'#667085'},SEP='\u0001',rows=[];
 let box=null,busy=false;
 const add=(s,name,detail)=>{rows.push([s,name,detail]);draw()},r4=n=>Math.round(n*10000)/10000;

 async function pageRpc(fn,args){
  const out=[];
  for(let a=0;;a+=1000){
   const r=await sb.rpc(fn,args).range(a,a+999);
   if(r.error)return{error:r.error};
   out.push(...r.data);
   if(r.data.length<1000)break}
  return{data:out}}

 function draw(msg){
  if(!box){
   box=document.createElement('div');
   box.style.cssText='position:fixed;inset:0;z-index:1000;background:#fff;overflow:auto;padding:16px;font:13px/1.5 system-ui,sans-serif;color:#1a2233';
   document.body.appendChild(box)}
  const n=s=>rows.filter(r=>r[0]===s).length;
  box.innerHTML='<div style="max-width:760px;margin:0 auto"><h2 style="font-size:18px">Data check: stock and records</h2>'
   +'<p style="color:#667085;margin:4px 0 12px">Read-only: nothing is saved or changed.'+(msg?' <b>'+esc(msg)+'</b>':'')+'</p>'
   +'<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px"><button class="btn primary" onclick="ckRun()">Run again</button><button class="btn" onclick="ckCopy()">Copy results</button><button class="btn" onclick="ckClose()">Close</button></div>'
   +'<p><b>'+n('PASS')+'</b> passed · <b>'+n('WARN')+'</b> warnings · <b>'+n('FAIL')+'</b> failed</p>'
   +rows.map(r=>'<div style="border-bottom:1px solid #e3e8ef;padding:8px 0"><span style="display:inline-block;min-width:48px;font-weight:700;color:'+COL[r[0]]+'">'+r[0]+'</span> <b>'+esc(r[1])+'</b><div style="color:#667085;margin-left:52px;word-break:break-word">'+esc(r[2])+'</div></div>').join('')+'</div>'}

 async function run(){
  if(busy)return;
  busy=true;rows.length=0;draw('Running the checks...');
  try{
   const m=me();
   if(!(m.role==='owner'||(typeof SUP!=='undefined'&&SUP===true))){
    add('FAIL','Who can run this','Only the shop owner (or the super admin) can run the data check.');return}
   LN_REF.force=true;
   let ok=false;
   try{ok=await load()}finally{LN_REF.force=false}
   if(!ok){add('FAIL','Loading the shop data','The data could not be loaded. Please try again.');return}
   add('INFO','Shop',(m.name||'')+' · '+S.docs.length+' documents · '+S.products.length+' products · '+S.locations.length+' locations');

   /* 1. stock: the app against the database */
   const mine={},s=stock();
   for(const c in s)for(const l in s[c]){const q=r4(+s[c][l]||0);if(q!==0)mine[c+SEP+l]=q}
   const sv=await pageRpc('stock_map',{p_tenant:T});
   if(sv.error){
    add('FAIL','Stock worked out by the database',sv.error.message+(/function|schema cache|exist/i.test(sv.error.message)?' · run the SQL of this stage first':''))
   }else{
    const theirs={};
    sv.data.forEach(x=>{theirs[x.r_code+SEP+x.r_loc]=r4(+x.r_qty)});
    const diffs=[];let same=0;
    new Set([...Object.keys(mine),...Object.keys(theirs)]).forEach(k=>{
     const a=mine[k]||0,b=theirs[k]||0,d=r4(a-b);
     if(Math.abs(d)>0.0001)diffs.push({k,a,b,d});else same++});
    diffs.sort((x,y)=>Math.abs(y.d)-Math.abs(x.d));
    add(diffs.length?'FAIL':'PASS','Stock: app against database',same+' product/location pairs agree'+(diffs.length?' · '+diffs.length+' differ':' · nothing differs')+'.');
    diffs.slice(0,15).forEach(x=>{
     const p=x.k.split(SEP);
     add('FAIL','Differs: '+p[0]+' at '+ln(p[1]),(P(p[0]).description||'')+' · app '+fmt(x.a)+' · database '+fmt(x.b)+' · difference '+fmt(x.d))});
    if(diffs.length>15)add('INFO','More differences',(diffs.length-15)+' more are not shown.')}

   /* 2. below zero */
   const ng=await pageRpc('stock_problems',{p_tenant:T});
   if(ng.error)add('WARN','Stock below zero',ng.error.message);
   else{
    add(ng.data.length?'WARN':'PASS','Stock below zero',ng.data.length?ng.data.length+' product/location pair(s) are below zero.':'No product is below zero.');
    ng.data.slice(0,15).forEach(x=>add('WARN',x.r_code+' at '+(x.r_loc_name||'?'),(x.r_desc||'')+' · '+fmt(x.r_qty)))}

   /* 3. paid more than the invoice total */
   const over=S.docs.filter(d=>(d.doc_type==='sale'||d.doc_type==='purchase')&&R2((d.paid||0)-dt(d))>0.005);
   add(over.length?'WARN':'PASS','Paid more than the invoice total',over.length?over.length+' invoice(s).':'None.');
   over.slice(0,15).forEach(d=>add('WARN',d.doc_no+' · '+d.doc_date+' · '+(d.partner||''),'total '+fmt(dt(d))+' · paid '+fmt(d.paid||0)+' · too much '+fmt(R2((d.paid||0)-dt(d)))));

   /* 4. received or delivered more than was ordered */
   const oz=[];
   S.docs.forEach(d=>{
    if(d.doc_type==='purchase'&&!S.grOff)grInfo(d).items.forEach(x=>{if(x.got>x.ord+0.0001)oz.push(d.doc_no+' · '+x.code+' · received '+fmt(x.got)+' of '+fmt(x.ord))});
    if(d.doc_type==='sale'&&!S.dlOff)dlInfo(d).items.forEach(x=>{if(x.got>x.ord+0.0001)oz.push(d.doc_no+' · '+x.code+' · delivered '+fmt(x.got)+' of '+fmt(x.ord))})});
   add(oz.length?'WARN':'PASS','Received or delivered more than ordered',oz.length?oz.length+' line(s).':'None.');
   oz.slice(0,15).forEach(t=>add('WARN','Over the ordered quantity',t));

   /* 5. documents without any items (a save that stopped halfway) */
   const empty=S.docs.filter(d=>!d.lines.length);
   add(empty.length?'WARN':'PASS','Documents with no items',empty.length?empty.length+' document(s). They are leftovers of a save that stopped halfway.':'None.');
   empty.slice(0,15).forEach(d=>add('WARN',d.doc_no+' · '+d.doc_type+' · '+d.doc_date,(d.partner||'')+' · '+ln(d.location_id)));
  }catch(e){add('FAIL','The check itself stopped',e.message||String(e))}
  finally{busy=false;draw()}}

 const fab=document.createElement('button');
 fab.className='btn primary';fab.textContent='Run data check';
 fab.style.cssText='position:fixed;right:12px;bottom:12px;z-index:999';
 fab.onclick=()=>{fab.style.display='none';run()};
 document.body.appendChild(fab);
 window.ckRun=run;
 window.ckClose=()=>{if(box){box.remove();box=null}fab.style.display=''};
 window.ckCopy=async function(){
  const txt=['Data check '+new Date().toISOString(),'Page: '+location.origin,...rows.map(r=>r[0]+' | '+r[1]+' | '+r[2])].join('\n');
  try{await navigator.clipboard.writeText(txt);draw('Copied. Paste it into the chat.')}
  catch(e){draw('Could not copy. Please take a screenshot instead.')}};
})();
