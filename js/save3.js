'use strict';
/* Stage 15, step 3a: taking and making payments is done by one database function (receive_payment).
   - the database works out what is unpaid right now and spreads the money over the oldest invoices
   - if somebody changed the amounts after you opened the window, the payment is refused
   - a payment sent twice is taken once (every payment has a key)
   If the SQL has not been run yet, the older way is used, so nothing breaks. */
const _rcvSave18=rcvSave;
rcvSave=async function(){
 if(PBUSY)return;
 const p=rcvPlan();if(p.error)return toast(p.error);
 const type=RC.type,name=RC.name,key=RC.key||(RC.key=ssUuid()),
  date=$('#rc_d').value||today(),method=$('#rc_m').value,note=$('#rc_n').value.trim()||null;
 PBUSY=true;const b=$('#rc_s');if(b)b.disabled=true;
 let fb=false,res=null;
 try{
  const r=await sb.rpc('receive_payment',{
   p_tenant:T,p_type:type,p_partner:name||'',p_date:date,p_cash:p.cash,p_method:method,p_note:note,
   p_use_credit:p.credit>0.004,p_expected:p.x.tot,p_expected_credit:p.x.credit,p_key:key});
  if(r.error){
   const m=String(r.error.message||'');
   if(r.error.code==='PGRST202'||/could not find the function/i.test(m))fb=true;
   else if(/CHANGED_BY_OTHER/.test(m))res='conflict';
   else throw r.error}
  else res=r.data;
 }catch(e){toast(dErr(e))}   /* the key stays in RC, so pressing Save again can never take the money twice */
 finally{PBUSY=false;const b2=$('#rc_s');if(b2)b2.disabled=false}
 if(fb){
  if(!S.ss3Warned){S.ss3Warned=1;toast('Safer payments are not set up yet (run the SQL). The older way is used.')}
  return _rcvSave18()}
 if(res==='conflict'){
  await load();mclose();
  toast('The amounts owed changed after you opened this window (somebody else may have taken a payment). The latest figures are loaded. Please check and try again.');
  if(typeof RDRAW==='function')RDRAW();
  return}
 if(!res)return;
 await load();
 toast(res.duplicate?'Already saved':'Saved');
 stmtShow(type,name,false)};
