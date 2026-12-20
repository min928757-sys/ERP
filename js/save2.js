'use strict';
/* Stage 15, step 2: invoices, returns and transfers are saved by one database function (save_document).
   - all or nothing: no half-saved invoices
   - a save sent twice makes one document (every save has a key)
   - an edit is refused if somebody else changed the document after you opened it
   - the database checks the stock, the payment limit and the goods already received / delivered
   If the SQL has not been run yet, the older way of saving is used, so nothing breaks. */
const _docForm17=docForm,_docSave17=docSave;
const ssUuid=()=>crypto.randomUUID?crypto.randomUUID():'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g,c=>{const r=Math.random()*16|0;return(c==='x'?r:(r&3|8)).toString(16)});

/* remember which version of the document the form was made from, and start a new save key */
docForm=function(type,id){
 const r=_docForm17(type,id);
 if(typeof CUR==='object'&&CUR){
  const d0=id?S.docs.find(x=>x.id===id):null;
  CUR.expected=d0?(d0.updated_at||null):null;
  CUR.key=null}
 return r};

docSave=async function(){
 if(SAVING)return;
 const t=CUR.doc_type,c=DT[t],isT=t==='transfer',isP=!!c.pay,isPu=t==='purchase'&&!S.grOff,isSa=t==='sale'&&!S.dlOff;
 if(!CUR.lines.length)return toast('Add at least one item');
 if(!CUR.doc_date)return toast('Choose a date');
 if(!CUR.location_id)return toast('Choose a location');
 if(isT){
  if(!CUR.to_location_id)return toast('Choose the destination');
  if(CUR.to_location_id===CUR.location_id)return toast('From and To must be different')}
 else if(!CUR.partner)return toast('Choose a '+c.pl.toLowerCase()+' (add one first if the list is empty)');
 const total=R2(dt(CUR)),old=CUR.id?S.docs.find(d=>d.id===CUR.id):null;
 if(CUR.id&&!old)return toast('This document is no longer in the list. Please reload.');
 if(CUR.id&&isP&&R2(CUR.paid)>total+0.005)return toast('The total is less than the amount already paid ('+fmt(CUR.paid)+' Ks). Change the payment first.');
 /* quick checks for the person at the screen; the database checks them again */
 if(isPu&&old){
  const gi=grInfo(old);
  if(gi.tg>0){
   if(CUR.location_id!==old.location_id)return toast('Goods have already been received on this purchase, so its location cannot be changed.');
   const now={};CUR.lines.forEach(l=>{now[l.code]=R2((now[l.code]||0)+l.qty)});
   for(const x of gi.items)if(x.got>0&&(now[x.code]||0)<x.got-0.0001)
    return toast(x.code+': '+fmt(x.got)+' already received, so the quantity cannot go below that. Delete the receipt first.')}}
 if(isSa&&old){
  const di=dlInfo(old);
  if(di.tg>0){
   if(CUR.location_id!==old.location_id)return toast('Goods have already been delivered on this sale, so its location cannot be changed.');
   const now={};CUR.lines.forEach(l=>{now[l.code]=R2((now[l.code]||0)+l.qty)});
   for(const x of di.items)if(x.got>0&&(now[x.code]||0)<x.got-0.0001)
    return toast(x.code+': '+fmt(x.got)+' already delivered, so the quantity cannot go below that. Delete the delivery first.')}}

 const key=CUR.key||(CUR.key=ssUuid()),
  payload={
   id:CUR.id||null,
   expected:CUR.id?(CUR.expected!==undefined?CUR.expected:(old&&old.updated_at)||null):null,
   doc_type:t,doc_date:CUR.doc_date,partner:isT?null:CUR.partner,
   location_id:CUR.location_id,to_location_id:isT?CUR.to_location_id:null,note:CUR.note||null,
   pay:(!CUR.id&&isP)?(CUR.pay||null):null,
   receive_all:!CUR.id&&isPu&&CUR.recvAll!==false,
   deliver_all:!CUR.id&&isSa&&CUR.deliverAll!==false,
   lines:CUR.lines.map(l=>({code:l.code,desc:l.desc,qty:+l.qty,price:isT?0:+l.price,cost:+l.cost||0}))};

 SAVING=true;const btn=$('#dsave');if(btn)btn.disabled=true;
 let fb=false,res=null;
 try{
  const r=await sb.rpc('save_document',{p_tenant:T,p_doc:payload,p_key:key});
  if(r.error){
   const m=String(r.error.message||'');
   if(r.error.code==='PGRST202'||/could not find the function/i.test(m))fb=true;
   else if(/CHANGED_BY_OTHER/.test(m)){
    await load();
    toast('This document was changed by someone else after you opened it. The latest version is loaded. Please open it again.');
    go(t+'-r');res='conflict'}
   else throw r.error}
  else res=r.data;
 }catch(e){toast(dErr(e))}   /* the key stays in CUR, so pressing Save again can never make a second copy */
 finally{SAVING=false;const b=$('#dsave');if(b)b.disabled=false}
 if(fb){
  if(!S.ssWarned){S.ssWarned=1;toast('Safer saving is not set up yet (run the SQL). The older way is used.')}
  return _docSave17()}
 if(!res||res==='conflict')return;

 if(!await load())return toast('Saved, but the data could not be reloaded. Please refresh.');
 const no=res.doc_no,doc=S.docs.find(d=>d.id===res.id);
 toast((res.duplicate?'Already saved: ':'Saved ')+no);
 if(doc&&confirm('Saved '+no+'. Print now?'))printDoc(doc);
 go(t+'-r')};
