'use strict';
/* Stage 15, step 3b: goods received / delivered, Stock In / Out and every delete are done by database functions.
   - the database checks the stock, the quantities still pending and your permission
   - a save sent twice is done once (every save has a key)
   - a delete is refused if somebody changed the document after you opened the list
   If the SQL has not been run yet, the older way is used, so nothing breaks. */
const _grSave19=grSave,_grDel19=grDel,_dlSave19=dlSave,_dlDel19=dlDel,_adjSave19=adjSave,_adjDel19=adjDel,_docDel19=docDel,_payDel19=payDel;

async function ss4Rpc(fn,args){
 const r=await sb.rpc(fn,args);
 if(r.error){
  const m=String(r.error.message||'');
  if(r.error.code==='PGRST202'||/could not find the function/i.test(m)){
   if(!S.ss4Warned){S.ss4Warned=1;toast('Safer goods, stock and delete are not set up yet (run the SQL). The older way is used.')}
   return{fb:true}}
  if(/CHANGED_BY_OTHER/.test(m))return{conflict:true};
  throw r.error}
 return{res:r.data}}
const ss4Del=e=>{const m=String(dErr(e)||'');return/^Not enough stock/i.test(m)?'Cannot delete. '+m:m};

/* ---------- goods received (purchase) ---------- */
grSave=async function(all){
 if(GRB||!GR)return;
 const d=S.docs.find(x=>x.id===GR.id);if(!d)return;
 if(!grCan())return toast('You do not have permission to receive goods.');
 const date=($('#gr_d')?$('#gr_d').value:'')||today(),note=$('#gr_n')?$('#gr_n').value.trim():'',lines=[];
 if(!all){
  for(let i=0;i<GR.items.length;i++){
   const x=GR.items[i];if(x.pend<=0.0001)continue;
   const q=R2(($('#gr_q'+i)||{}).value);
   if(!(q>=0))return toast('Check the quantity of '+x.code);
   if(q>x.pend+0.0001)return toast(x.code+': only '+fmt(x.pend)+' is still pending');
   if(q>0)lines.push({code:x.code,qty:q})}
  if(!lines.length)return toast('Enter the quantity received')}
 else if(!confirm('Mark all remaining goods of '+d.doc_no+' as received?'))return;
 const key=GR.key||(GR.key=ssUuid());
 GRB=true;let fb=false,res=null;
 try{
  const o=await ss4Rpc('save_receipt',{p_tenant:T,p_doc:d.id,p_date:date,p_note:note||null,p_lines:lines,p_all:!!all,p_key:key});
  if(o.fb)fb=true;else res=o.res;
 }catch(e){toast(dErr(e))}
 finally{GRB=false}
 if(fb)return _grSave19(all);
 if(!res)return;
 await load();toast(res.duplicate?'Already saved':'Saved');grOpen(d.id)};

grDel=async function(did,rid){
 const d=S.docs.find(x=>x.id===did);if(!d||!canEd()||!grCan())return;
 if(!confirm('Delete this receipt? Stock will go down by the quantities received.'))return;
 try{
  const o=await ss4Rpc('delete_receipt',{p_tenant:T,p_receipt:rid});
  if(o.fb)return _grDel19(did,rid);
  await load();toast(o.res&&o.res.already?'Already deleted':'Deleted');grOpen(did)
 }catch(e){toast(ss4Del(e))}};

/* ---------- goods delivered (sale) ---------- */
dlSave=async function(all){
 if(DLB||!DL)return;
 const d=S.docs.find(x=>x.id===DL.id);if(!d)return;
 if(!dlCan())return toast('You do not have permission to deliver goods.');
 const date=($('#dl_d')?$('#dl_d').value:'')||today(),note=$('#dl_n')?$('#dl_n').value.trim():'',lines=[];
 if(!all){
  for(let i=0;i<DL.items.length;i++){
   const x=DL.items[i];if(x.pend<=0.0001)continue;
   const q=R2(($('#dl_q'+i)||{}).value);
   if(!(q>=0))return toast('Check the quantity of '+x.code);
   if(q>x.pend+0.0001)return toast(x.code+': only '+fmt(x.pend)+' is still pending');
   if(q>0)lines.push({code:x.code,qty:q})}
  if(!lines.length)return toast('Enter the quantity delivered')}
 else if(!confirm('Mark all remaining goods of '+d.doc_no+' as delivered?'))return;
 const key=DL.key||(DL.key=ssUuid());
 DLB=true;let fb=false,res=null;
 try{
  const o=await ss4Rpc('save_delivery',{p_tenant:T,p_doc:d.id,p_date:date,p_note:note||null,p_lines:lines,p_all:!!all,p_key:key});
  if(o.fb)fb=true;else res=o.res;
 }catch(e){toast(dErr(e))}
 finally{DLB=false}
 if(fb)return _dlSave19(all);
 if(!res)return;
 await load();toast(res.duplicate?'Already saved':'Saved');dlOpen(d.id)};

dlDel=async function(did,rid){
 const d=S.docs.find(x=>x.id===did);if(!d||!canEd()||!dlCan())return;
 if(!confirm('Delete this delivery? Stock will go back up by the quantities delivered.'))return;
 try{
  const o=await ss4Rpc('delete_delivery',{p_tenant:T,p_delivery:rid});
  if(o.fb)return _dlDel19(did,rid);
  await load();toast(o.res&&o.res.already?'Already deleted':'Deleted');dlOpen(did)
 }catch(e){toast(ss4Del(e))}};

/* ---------- Stock In / Stock Out ---------- */
adjSave=async function(){
 if(ABUSY)return;
 if(!canAdj())return toast('Only the owner or a manager can do this.');
 if(!ADJ.loc)return toast('Choose a location');
 if(!ADJ.lines.length)return toast('Add at least one item');
 const key=ADJ.key||(ADJ.key=ssUuid());
 ABUSY=true;const b=$('#ad_save');if(b)b.disabled=true;
 let fb=false,res=null;
 try{
  const o=await ss4Rpc('save_adjustment',{p_tenant:T,p_key:key,p_doc:{
   kind:ADJ.kind,date:ADJ.date,location_id:ADJ.loc,reason:ADJ.reason,note:ADJ.note||null,
   lines:ADJ.lines.map(l=>({code:l.code,qty:+l.qty,cost:+l.cost||0}))}});
  if(o.fb)fb=true;else res=o.res;
 }catch(e){toast(dErr(e))}
 finally{ABUSY=false;const b2=$('#ad_save');if(b2)b2.disabled=false}
 if(fb)return _adjSave19();
 if(!res)return;
 await load();toast((res.duplicate?'Already saved ':'Saved ')+res.doc_no);go('adj-r')};

adjDel=async function(id){
 const d=S.docs.find(x=>x.id===id);if(!d)return;
 if(!canEd()||!canAdj())return toast('You do not have permission to delete.');
 if(!confirm('Delete this record? Stock will change back.'))return;
 try{
  const o=await ss4Rpc('delete_document',{p_tenant:T,p_doc:id,p_expected:d.updated_at||null});
  if(o.fb)return _adjDel19(id);
  if(o.conflict){await load();adjDraw();return toast('This record was changed by someone else. The latest version is loaded. Please check and try again.')}
  await load();toast(o.res&&o.res.already?'Already deleted':'Deleted');adjDraw()
 }catch(e){toast(ss4Del(e))}};

/* ---------- delete an invoice, return or transfer ---------- */
docDel=async function(id){
 const d=S.docs.find(x=>x.id===id);if(!d)return;
 if(!canEd())return toast('You do not have permission to delete.');
 if(!confirm('Delete '+d.doc_no+'? Its items, payments and goods records are deleted too, and the stock changes back. This cannot be undone.'))return;
 try{
  const o=await ss4Rpc('delete_document',{p_tenant:T,p_doc:id,p_expected:d.updated_at||null});
  if(o.fb)return _docDel19(id);
  if(o.conflict){
   await load();if(typeof RDRAW==='function')RDRAW();
   return toast('This document was changed by someone else after you opened the list. The latest version is loaded. Please check it and try again.')}
  await load();toast(o.res&&o.res.already?'Already deleted':'Deleted');if(typeof RDRAW==='function')RDRAW()
 }catch(e){toast(ss4Del(e))}};

/* ---------- delete a payment (Statement) ---------- */
payDel=async function(i){
 const g=PGR[i];if(!g)return;
 if(!confirm('Delete this payment ('+fmt(g.cash)+' Ks)? The invoices will show as unpaid again.'))return;
 const ids=g.cashIds.concat(g.credIds);
 try{
  const o=await ss4Rpc('delete_payments',{p_tenant:T,p_ids:ids});
  if(o.fb)return _payDel19(i);
  await load();toast('Deleted');stmtShow(CURP.type,CURP.name,true)
 }catch(e){toast(dErr(e))}};
