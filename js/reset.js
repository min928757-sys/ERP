'use strict';
/* Forgot password with a 6-digit code.
   Everything goes through the app's own route (Netlify or direct), so it also works on networks that block supabase.co.
   Needs: custom SMTP, and the "Reset Password" email template that shows {{ .Token }}. */
(function(){
 const link=document.getElementById('fp');
 if(!link)return;
 const st={step:1,email:'',verified:false,busy:false,until:0,tick:null};
 const box=document.createElement('div');
 box.style.cssText='position:fixed;inset:0;z-index:160;background:rgba(15,23,42,.55);display:none;place-items:center;padding:16px;overflow:auto';
 document.body.appendChild(box);
 const $$=id=>document.getElementById(id),
  valid=em=>/^\S+@\S+\.\S+$/.test(em),
  readEmail=()=>($$('fp_e')?$$('fp_e').value:st.email).trim().toLowerCase(),
  say=(t,bad)=>{const m=$$('fp_m');if(m){m.textContent=t||'';m.style.color=bad?'#d92d20':'#0f9d58'}};

 function human(e){
  const m=String((e&&e.message)||e||''),c=String((e&&e.code)||'');
  if(c==='over_email_send_rate_limit'||c==='over_request_rate_limit'||(e&&e.status===429)||/rate limit|security purposes|only request this after/i.test(m))return'Too many requests. Please wait a few minutes and try again.';
  if(c==='email_address_not_authorized'||/not authorized/i.test(m))return'Emails cannot be sent to this address yet. Please contact your service provider.';
  if(c==='otp_expired'||(/expired|invalid/i.test(m)&&/token|otp|code/i.test(m)))return'The code is wrong or has expired. Ask for a new code.';
  if(c==='same_password'||/different from the old/i.test(m))return'Choose a password that is different from the old one.';
  if(c==='weak_password'||/weak|at least/i.test(m))return'This password is too weak. Use a longer one.';
  if(/failed to fetch|network|load failed/i.test(m))return'Could not reach the server. Check your connection and try again.';
  return m||'Something went wrong.'}

 function draw(){
  const secs=Math.max(0,Math.ceil((st.until-Date.now())/1000)),
   go='style="width:100%;justify-content:center;padding:11px"',
   msg='<p id="fp_m" role="alert" style="font-size:12px;margin-top:10px;min-height:16px"></p>',
   lk='style="color:var(--pr)"';
  let h='<div class="lc" style="max-width:380px">';
  if(st.step===1){
   h+='<h2>Reset your password</h2><p class="s">Enter your email. We will send you a 6-digit code.</p>'
    +'<div class="field"><label>Email</label><input class="input" id="fp_e" type="email" autocomplete="username" value="'+esc(st.email)+'"></div>'
    +'<button class="btn primary" '+go+' id="fp_send">Send code</button>'+msg
    +'<p style="margin-top:8px;font-size:13px"><a href="#" id="fp_have" '+lk+'>I already have a code</a> &nbsp;&middot;&nbsp; <a href="#" id="fp_x" '+lk+'>Back to sign in</a></p>'}
  else{
   h+='<h2>Enter the code</h2><p class="s">We sent a 6-digit code to <b>'+esc(st.email)+'</b>. It can take a minute. Check the Spam folder too.</p>'
    +'<div class="field" id="fp_cw"'+(st.verified?' style="display:none"':'')+'><label>Code from the email</label><input class="input" id="fp_c" inputmode="numeric" autocomplete="one-time-code" maxlength="10" placeholder="123456"></div>'
    +(st.verified?'<p style="color:#0f9d58;margin-bottom:10px">Code accepted. Now choose a new password.</p>':'')
    +'<div class="field"><label>New password (min 6 characters)</label><input class="input" id="fp_p1" type="password" autocomplete="new-password"></div>'
    +'<div class="field"><label>Repeat new password</label><input class="input" id="fp_p2" type="password" autocomplete="new-password"></div>'
    +'<button class="btn primary" '+go+' id="fp_go">Change password</button>'+msg
    +'<p style="margin-top:8px;font-size:13px">'+(st.verified?'':'<button class="btn sm" id="fp_re"'+(secs>0?' disabled':'')+'>'+(secs>0?'Send a new code ('+secs+'s)':'Send a new code')+'</button> &nbsp; ')
    +'<a href="#" id="fp_back" '+lk+'>Use another email</a> &nbsp;&middot;&nbsp; <a href="#" id="fp_x" '+lk+'>Back to sign in</a></p>'}
  box.innerHTML=h+'</div>';
  if(st.step===2&&secs>0&&!st.verified)tickStart()}

 function tickStart(){
  clearInterval(st.tick);
  st.tick=setInterval(()=>{
   const b=$$('fp_re');
   if(!b||box.style.display==='none'){clearInterval(st.tick);return}
   const s=Math.ceil((st.until-Date.now())/1000);
   if(s>0){b.disabled=true;b.textContent='Send a new code ('+s+'s)'}
   else{b.disabled=false;b.textContent='Send a new code';clearInterval(st.tick)}},500)}
 function close(){box.style.display='none';clearInterval(st.tick)}

 async function send(){
  if(st.busy)return;
  const em=readEmail();
  if(!valid(em))return say('Enter a valid email address.',1);
  if(st.step===2&&Date.now()<st.until)return;
  st.busy=true;say('Sending the code...');
  try{
   const {error}=await sb.auth.resetPasswordForEmail(em);
   if(error)throw error;
   st.email=em;st.step=2;st.verified=false;st.until=Date.now()+60000;
   draw();say('Code sent. Check your email.');
  }catch(e){say(human(e),1)}
  finally{st.busy=false}}

 async function change(){
  if(st.busy)return;
  const code=($$('fp_c')?$$('fp_c').value:'').replace(/\s/g,''),p1=$$('fp_p1').value,p2=$$('fp_p2').value;
  if(!st.verified&&!/^\d{6,10}$/.test(code))return say('Enter the code from the email (digits only).',1);
  if(p1.length<6)return say('The password needs at least 6 characters.',1);
  if(p1!==p2)return say('The two passwords do not match.',1);
  st.busy=true;say('Please wait...');
  try{
   if(!st.verified){                          /* a code works only once, so it is not sent again after it was accepted */
    const {error}=await sb.auth.verifyOtp({email:st.email,token:code,type:'recovery'});
    if(error)throw error;
    st.verified=true;const cw=$$('fp_cw');if(cw)cw.style.display='none'}
   const {error:e2}=await sb.auth.updateUser({password:p1});
   if(e2)throw e2;
   close();
   if(typeof mclose==='function')mclose();    /* the older "set a new password" window, if it opened */
   toast('Password changed. Signing you in...');
   start();
  }catch(e){say(human(e),1)}
  finally{st.busy=false}}

 box.addEventListener('click',e=>{
  const id=e.target.id;
  if(id==='fp_send'||id==='fp_re')return send();
  if(id==='fp_go')return change();
  if(id==='fp_x'){e.preventDefault();return close()}
  if(id==='fp_back'){e.preventDefault();st.step=1;st.verified=false;return draw()}
  if(id==='fp_have'){
   e.preventDefault();
   const em=readEmail();
   if(!valid(em))return say('Enter your email address first.',1);
   st.email=em;st.step=2;st.verified=false;return draw()}});
 box.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();st.step===1?send():change()}});

 link.onclick=e=>{                              /* replaces the older link-based reset */
  e.preventDefault();
  const em=document.getElementById('em');
  st.email=(em&&em.value.trim().toLowerCase())||st.email;
  st.step=1;st.verified=false;draw();box.style.display='grid'};
})();
