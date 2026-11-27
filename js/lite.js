'use strict';
/* Stage 14b: after a save, download only the invoices that changed.
   Needs the SQL that adds documents.updated_at. Without it every load is a full load, as before. */
LN_COLS.documents=LN_COLS.documents.replace('created_at,','created_at,updated_at,');
const LD={t:'',docs:new Map(),rec:new Map(),del:new Map(),cur:'',fullAt:0,delta:false,err:{rec:null,del:null},p:null,last:'full'};
const LD_OVERLAP=2*60*1000;               /* look 2 minutes back, so a save that finished late is not missed */
const _lnPage14=lnPage;
const ldTime=s=>Date.parse(String(s).replace(/(\.\d{3})\d+/,'$1'));
const ldGroup=(rows,m)=>rows.forEach(x=>{const a=m.get(x.document_id);if(a)a.push(x);else m.set(x.document_id,[x])});
function ldNewest(){let best='',bt=0;for(const d of LD.docs.values()){if(!d.updated_at)continue;const t=ldTime(d.updated_at);if(t>bt){bt=t;best=d.updated_at}}return best}
async function ldPaged(mk){const out=[];for(let f=0;;f+=1000){const r=await mk(f,f+999);if(r.error)return{error:r.error};out.push(...r.data);if(r.data.length<1000)break}return{data:out}}

/* everything (login, shop switch, refresh button, every 10 minutes, or when anything does not add up) */
async function ldFull(){
 const [d,r,v]=await Promise.all([_lnPage14('documents'),_lnPage14('receipts'),_lnPage14('deliveries')]);
 if(d.error)return d;
 LD.docs=new Map(d.data.map(x=>[x.id,x]));LD.rec=new Map();LD.del=new Map();
 LD.err={rec:r.error||null,del:v.error||null};
 if(!r.error)ldGroup(r.data,LD.rec);
 if(!v.error)ldGroup(v.data,LD.del);
 LD.cur=ldNewest();
 LD.delta=!!LD.cur&&d.data.length>0&&d.data.every(x=>x.updated_at);   /* false while the SQL has not been run */
 LD.t=T;LD.fullAt=Date.now();LD.last='full';
 return{}}

/* only what changed since the last load */
async function ldDelta(){
 const live=new Set(S.docs.map(d=>d.id));      /* invoices deleted on this device */
 for(const id of [...LD.docs.keys()])if(!live.has(id)){LD.docs.delete(id);LD.rec.delete(id);LD.del.delete(id)}
 const since=new Date(ldTime(LD.cur)-LD_OVERLAP).toISOString();
 const [cnt,dd]=await Promise.all([
  sb.from('documents').select('id',{count:'exact',head:true}).eq('tenant_id',T),
  ldPaged((a,b)=>sb.from('documents').select(LN_COLS.documents).eq('tenant_id',T).gt('updated_at',since).order('id',{ascending:true}).range(a,b))]);
 if(cnt.error||dd.error)return false;
 const pu=dd.data.filter(x=>x.doc_type==='purchase').map(x=>x.id),sa=dd.data.filter(x=>x.doc_type==='sale').map(x=>x.id);
 const child=async(t,ids)=>{const out=[];
  for(let i=0;i<ids.length;i+=40){
   const part=ids.slice(i,i+40),r=await ldPaged((a,b)=>sb.from(t).select(LN_COLS[t]).eq('tenant_id',T).in('document_id',part).order('id',{ascending:true}).range(a,b));
   if(r.error)return r;out.push(...r.data)}
  return{data:out}};
 const [rr,vv]=await Promise.all([
  LD.err.rec||!pu.length?{data:[]}:child('receipts',pu),
  LD.err.del||!sa.length?{data:[]}:child('deliveries',sa)]);
 if(rr.error||vv.error)return false;
 dd.data.forEach(x=>LD.docs.set(x.id,x));
 pu.forEach(id=>LD.rec.delete(id));sa.forEach(id=>LD.del.delete(id));
 ldGroup(rr.data,LD.rec);ldGroup(vv.data,LD.del);
 LD.cur=ldNewest();
 if(LD.docs.size!==cnt.count)return false;     /* something was deleted or missed: do a full load */
 LD.last='changed '+dd.data.length;
 return true}

async function ldRun(){
 if(LD.t===T&&LD.delta&&!LN_REF.force&&Date.now()-LD.fullAt<=LN_TTL){
  try{if(await ldDelta())return null}catch(e){}}
 const d=await ldFull();
 return d.error?d:null}

/* the loader asks for documents, receipts and deliveries together; serve all three from one sync */
lnPage=function(t){
 if(t==='documents'){LD.p=ldRun();return LD.p.then(e=>e?{error:e.error}:{data:[...LD.docs.values()]})}
 if(t==='receipts'||t==='deliveries'){
  const isR=t==='receipts';
  return(LD.p||Promise.resolve(null)).then(e=>{
   if(e)return{error:e.error};
   const err=isR?LD.err.rec:LD.err.del;if(err)return{error:err};
   return{data:[...(isR?LD.rec:LD.del).values()].flat()}})}
 return _lnPage14(t)};

/* test helper: open the app with #route at the end of the link */
const _load15=load;
load=async function(){
 const ok=await _load15();
 if(ok&&location.hash==='#route'){
  const s=window.sbStats||{direct:0,proxy:0};
  toast('Direct '+s.direct+' · via Netlify '+s.proxy+' · invoices: '+LD.last)}
 return ok};

/* Excel library: cdnjs first (no Netlify traffic), the Netlify copy only as a fallback */
xlLoad=function(){
 return window.XLSX?Promise.resolve():new Promise((ok,no)=>{
  const u=['https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js','/lib/xlsx/0.18.5/xlsx.full.min.js'];let i=0;
  const t=()=>{
   if(i>=u.length)return no();
   const s=document.createElement('script');let done=false;
   const next=()=>{if(done)return;done=true;clearTimeout(tm);s.onload=s.onerror=null;s.remove();t()},
    tm=setTimeout(next,8000);
   s.onload=()=>{if(done)return;done=true;clearTimeout(tm);ok()};
   s.onerror=next;s.src=u[i++];document.head.appendChild(s)};
  t()})};
