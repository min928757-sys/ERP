'use strict';
/* Stage 15, step 4a: changing a payment and Restore are done by database functions, so that direct writing to the
   invoice tables can be switched off at the end (step 4b). Without the SQL, the older way is used. */
const _payUpd20=payUpd,_rsRun20=rsRun;
const ss5Missing=e=>!!e&&(e.code==='PGRST202'||/could not find the function/i.test(String(e.message||'')));

/* ---------- change the date, method or note of a payment ---------- */
payUpd=async function(i){
 const g=PGR[i],d=$('#pe_d')?$('#pe_d').value:'';
 if(!g||!d)return toast('Choose a date');
 try{
  const r=await sb.rpc('update_payments',{p_tenant:T,p_cash_ids:g.cashIds,p_credit_ids:g.credIds,p_date:d,
   p_method:$('#pe_m').value||null,p_note:$('#pe_n').value.trim()||null});
  if(r.error){
   if(ss5Missing(r.error)){
    if(!S.ss5Warned){S.ss5Warned=1;toast('Safer payment changes are not set up yet (run the SQL). The older way is used.')}
    return _payUpd20(i)}
   throw r.error}
  await load();toast('Saved');stmtShow(CURP.type,CURP.name,true)
 }catch(e){toast(dErr(e))}};

/* ---------- Restore ---------- */
rsRun=async function(){
 if(RBUSY||!RB||!canRestore())return;
 const {b,loc,prod,cust,supp,cats,exp,docs,n}=RB;
 /* is the safer restore installed? (an empty call only checks that the function exists) */
 const pr=await sb.rpc('restore_documents',{p_tenant:T,p_docs:[]});
 if(pr.error){
  if(ss5Missing(pr.error)){
   if(!S.ss5Warned){S.ss5Warned=1;toast('Safer restore is not set up yet (run the SQL). The older way is used.')}
   return _rsRun20()}
  return toast(dErr(pr.error))}
 if(b.shop!==me().name&&!confirm('This backup is from "'+b.shop+'" but you are in "'+me().name+'". Continue?'))return;
 if(!confirm('Add '+n+' missing records to "'+me().name+'"? Existing records will not be changed.'))return;
 RBUSY=true;LN_REF.force=true;
 const btn=$('#rs_go');if(btn){btn.disabled=true;btn.textContent='Restoring...'}
 const ins=async(t,rows)=>{
  for(let i=0;i<rows.length;i+=300){
   const r=await sb.from(t).insert(rows.slice(i,i+300));
   if(r.error)throw new Error(t+': '+dErr(r.error))}};
 let skipped=0;
 try{
  await ins('locations',loc.map(r=>({tenant_id:T,code:r.code,name:r.name})));
  await ins('products',prod.map(r=>({tenant_id:T,code:r.code,description:r.description,purchase_price:r.purchase_price,sale_price:r.sale_price,unit:r.unit,min_stock:r.min_stock})));
  await ins('customers',cust.map(r=>({tenant_id:T,code:r.code,name:r.name,phone:r.phone,address:r.address})));
  await ins('suppliers',supp.map(r=>({tenant_id:T,code:r.code,name:r.name,phone:r.phone,address:r.address})));
  await ins('expense_categories',cats.map(c=>({tenant_id:T,name:c.name})));

  /* product categories and non-stock types go back before the documents */
  if(!S.catOff){
   const names=new Set();
   (b.product_categories||[]).forEach(c=>{if(c&&c.name)names.add(c.name)});
   prod.forEach(p=>{if(p.category)names.add(p.category)});
   if(names.size){
    const have=new Set(S.pcats.map(c=>c.name.toLowerCase()));
    await ins('product_categories',[...names].filter(x=>!have.has(x.toLowerCase())).map(x=>({tenant_id:T,name:x})));
    const cr=await sb.from('product_categories').select('id,name').eq('tenant_id',T);if(cr.error)throw cr.error;
    const by=Object.fromEntries(cr.data.map(c=>[c.name.toLowerCase(),c.id])),groups={};
    prod.forEach(p=>{const id=p.category&&by[p.category.toLowerCase()];if(id)(groups[id]=groups[id]||[]).push(p.code)});
    for(const id in groups)for(let i=0;i<groups[id].length;i+=100){
     const r=await sb.from('products').update({category_id:id}).eq('tenant_id',T).in('code',groups[id].slice(i,i+100));
     if(r.error)throw r.error}}}
  if(!S.nsOff){
   const codes=prod.filter(p=>p.item_type==='nonstock').map(p=>p.code);
   if(codes.length){const r=await sb.rpc('restore_item_types',{p_tenant:T,p_codes:codes});if(r.error)throw r.error}}

  const lr=await sb.from('locations').select('id,code').eq('tenant_id',T);if(lr.error)throw lr.error;
  const byCode=Object.fromEntries(lr.data.map(l=>[String(l.code).toLowerCase(),l.id])),map={};
  b.locations.forEach(l=>map[l.id]=byCode[String(l.code).toLowerCase()]);
  await ins('expenses',exp.map(e=>({tenant_id:T,expense_date:e.expense_date,description:e.description,amount:e.amount,category:e.category||'Other',method:e.method||null,location_id:e.location_id?(map[e.location_id]||null):null})));

  /* the documents: the database puts back each one with its items, payments, goods received and delivered */
  const ok=docs.filter(d=>map[d.location_id]&&(!d.to_location_id||map[d.to_location_id]));
  skipped=docs.length-ok.length;
  const payload=ok.map(d=>({
   doc_type:d.doc_type,doc_no:d.doc_no,doc_date:d.doc_date,partner:d.partner||null,
   location_id:map[d.location_id],to_location_id:d.to_location_id?map[d.to_location_id]:null,
   note:d.note||null,reason:d.reason||null,
   lines:(d.lines||[]).map(l=>({code:l.code,desc:l.desc,qty:l.qty,price:l.price,cost:l.cost||0})),
   payments:Array.isArray(d.payments)?d.payments.map(p=>({pay_date:p.pay_date,amount:p.amount,method:p.method,note:p.note,receipt_id:p.receipt_id})):null,
   receipts:Array.isArray(d.receipts)?d.receipts.map(r=>({recv_date:r.recv_date,note:r.note,lines:r.lines})):null,
   deliveries:Array.isArray(d.deliveries)?d.deliveries.map(r=>({deliver_date:r.deliver_date,note:r.note,lines:r.lines})):null}));
  for(let i=0;i<payload.length;i+=40){
   const r=await sb.rpc('restore_documents',{p_tenant:T,p_docs:payload.slice(i,i+40)});
   if(r.error)throw new Error('documents '+(i+1)+' to '+Math.min(i+40,payload.length)+': '+dErr(r.error))}
 }catch(e){
  try{await load()}catch(x){}
  RBUSY=false;LN_REF.force=false;LN_REF.t='';
  if(btn){btn.disabled=false;btn.textContent='Restore '+n+' missing records'}
  return toast('Restore stopped: '+e.message+'. Press Check file again, then Restore: what is already done is not repeated.')}
 RBUSY=false;RB=null;LN_REF.force=false;LN_REF.t='';
 await load();
 $('#rs_out').innerHTML='<p style="margin-top:14px"><b>Done.</b> '+(n-skipped)+' records restored.'+(skipped?' '+skipped+' documents were skipped because their location is not in the file.':'')+'</p>';
 toast('Restore finished')};
