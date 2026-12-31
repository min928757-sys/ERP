'use strict';
/* Stage 13: lean data loading.
   - every query asks only for the columns the screens use (no select('*'))
   - shop reference data (products, customers, suppliers, locations, expenses, categories, print settings)
     is reused for a few minutes, so saving an invoice no longer downloads all of it again
   - if a column or table is missing (SQL not run yet), the old full select is used so nothing breaks */
const LN_COLS={
 locations:'id,code,name',
 products:'id,code,description,purchase_price,sale_price,unit,min_stock,category_id,item_type',
 customers:'id,code,name,phone,address',
 suppliers:'id,code,name,phone,address',
 expenses:'id,expense_date,description,amount,category,location_id,method',
 product_categories:'id,name',
 expense_categories:'id,name',
 documents:'id,doc_type,doc_no,doc_date,partner,location_id,to_location_id,note,reason,created_at,document_lines(product_code,description,qty,price,cost),payments(id,pay_date,amount,method,note,receipt_id)',
 receipts:'id,document_id,recv_date,note,created_at,receipt_lines(product_code,qty)',
 deliveries:'id,document_id,deliver_date,note,created_at,delivery_lines(product_code,qty)'};
const LN_FULL={documents:'*,document_lines(*),payments(*)',receipts:'*,receipt_lines(*)',deliveries:'*,delivery_lines(*)'};
const LN_REFT=['locations','products','customers','suppliers','expenses','product_categories','expense_categories'];
const LN_OK={},LN_MISS={},LN_REF={t:'',at:0,force:false},LN_TTL=10*60*1000;   /* 10 minutes */
const lnMissing=e=>!!e&&(e.code==='PGRST205'||e.code==='42P01'||/schema cache|does not exist/i.test(e.message||''));
const lnName=(a,b)=>String(a.name||'').localeCompare(String(b.name||''));

async function lnPage(t){
 if(LN_MISS[t])return{error:{message:t+' is not set up',code:'PGRST205'}};
 if(LN_OK[t]!==false){
  const r=await pageAll(t,LN_COLS[t]);
  if(!r.error){LN_OK[t]=true;return r}
  const f=await pageAll(t,LN_FULL[t]||'*');
  if(!f.error)LN_OK[t]=false;                 /* a column is missing: use the full select from now on */
  else if(lnMissing(f.error))LN_MISS[t]=true; /* the table is missing */
  return f}
 return pageAll(t,LN_FULL[t]||'*')}

load=async function(){
 const full=LN_REF.force||LN_REF.t!==T||Date.now()-LN_REF.at>LN_TTL,
  names=['documents','receipts','deliveries',...(full?LN_REFT:[])],
  settings=full?sb.from('shop_settings').select('data').eq('tenant_id',T).maybeSingle():null,
  res=await Promise.all([...names.map(lnPage),settings]),R={};
 names.forEach((n,i)=>R[n]=res[i]);
 const st=res[names.length];
 for(const n of ['documents',...(full?['locations','products','customers','suppliers','expenses']:[])])
  if(R[n].error){toast(R[n].error.message);return false}

 /* invoices (always fresh) */
 S.docs=R.documents.data.map(d=>({...d,
  lines:d.document_lines.map(l=>({code:l.product_code,desc:l.description,qty:+l.qty,price:+l.price,cost:+l.cost})),
  payments:d.payments,paid:d.payments.reduce((a,p)=>a+ +p.amount,0)}));
 if(R.receipts.error){
  S.grOff=true;S.docs.forEach(d=>{d.receipts=null});
  if(!S.grWarned){S.grWarned=1;toast('Goods Received is not set up yet (run the SQL). Purchases count as received.')}
 }else{
  S.grOff=false;const by={};
  R.receipts.data.forEach(x=>(by[x.document_id]=by[x.document_id]||[]).push({id:x.id,recv_date:x.recv_date,note:x.note,created_at:x.created_at,lines:x.receipt_lines.map(l=>({code:l.product_code,qty:+l.qty}))}));
  S.docs.forEach(d=>{if(d.doc_type==='purchase')d.receipts=by[d.id]||[]})}
 if(R.deliveries.error){
  S.dlOff=true;S.docs.forEach(d=>{if(d.doc_type==='sale')d.deliveries=null});
  if(!S.dlWarned){S.dlWarned=1;toast('Sale deliveries are not set up yet (run the SQL). Sales count as delivered.')}
 }else{
  S.dlOff=false;const by={};
  R.deliveries.data.forEach(x=>(by[x.document_id]=by[x.document_id]||[]).push({id:x.id,deliver_date:x.deliver_date,note:x.note,created_at:x.created_at,lines:x.delivery_lines.map(l=>({code:l.product_code,qty:+l.qty}))}));
  S.docs.forEach(d=>{if(d.doc_type==='sale')d.deliveries=by[d.id]||[]})}

 /* reference data (reused for up to 10 minutes) */
 if(full){
  S.locations=R.locations.data;S.products=R.products.data;S.customers=R.customers.data;S.suppliers=R.suppliers.data;S.expenses=R.expenses.data;
  if(R.product_categories.error){
   S.catOff=true;S.pcats=[];
   if(!S.catWarned){S.catWarned=1;toast('Product categories are not set up yet (run the SQL).')}
  }else{S.catOff=false;S.pcats=R.product_categories.data.slice().sort(lnName)}
  S.xcats=R.expense_categories.error?[]:R.expense_categories.data.slice().sort(lnName);
  if(LN_OK.products===false){
   const p0=S.products[0];
   if(p0)S.nsOff=!('item_type' in p0);
   else{const q=await sb.from('products').select('item_type').limit(1);S.nsOff=!!q.error}
  }else S.nsOff=false;
  if(S.nsOff&&!S.nsWarned){S.nsWarned=1;toast('Non-stock items are not set up yet (run the SQL).')}
  S.pset=(st&&!st.error&&st.data&&st.data.data)||{};
  LN_REF.t=T;LN_REF.at=Date.now()}

 RS=null;const A=ALW();
 if(A){const x=await sb.rpc('location_stock',{p_tenant:T});if(x.error){toast(x.error.message);return false}RS=x.data.filter(r=>!A.has(r.r_loc))}
 if(LF&&!vLocs().some(l=>l.id===LF))LF='';
 return true};

/* a restore changes the reference data, so every load during a restore is a full one */
const _rs14=rsRun;
rsRun=async function(){LN_REF.force=true;try{return await _rs14()}finally{LN_REF.force=false;LN_REF.t=''}};

/* refresh button (a Home Screen app has no browser reload button) */
const LN_SAFE=['dash','products','customers','suppliers','locations','stock','sale-r','sret-r','purchase-r','pret-r','transfer-r','adj-r','recv','pay','sdel','pending','pl','expenses','daily','shops','export'];
async function lnRefresh(){
 const b=document.querySelector('.si.on'),id=b&&b.dataset.id;
 LN_REF.force=true;
 try{
  if(!await load())return;
  if(id&&LN_SAFE.includes(id)){go(id);toast('Data refreshed')}
  else toast('Data refreshed. Open the page again to see it.')
 }finally{LN_REF.force=false}}
(function(){const lo=$('#lo');if(lo&&!$('#lnrf'))lo.insertAdjacentHTML('beforebegin','<button class="btn sm" id="lnrf" aria-label="Reload the latest data" title="Reload the latest data" onclick="lnRefresh()">&#8635;</button>')})();
