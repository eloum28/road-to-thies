// The server decides whether the signed-in account is protected. Nothing in
// browser storage, the URL or an exported desktop copy can unlock an account.
window.tmPin=(()=>{
 const dialog=$('#pinDialog');
 // Standalone desktop exports and local files keep their offline behavior.
 if(!dialog||location.protocol==='file:')return null;
 const defaultMinutes=15,channel='tm-home-lock';
 let account=null,blocked=true,mode='',busy=false,checkPending=false,checking=0;
 const minutes=()=>account?.idleMinutes??defaultMinutes;
 const duration=()=>minutes()*60000;
 const intervalLabel=()=>minutes()+' minute'+(minutes()===1?'':'s');
 const validMinutes=n=>Number.isInteger(n)&&n>=1&&n<=120;
 function useTimeout(a,data){
  if(!validMinutes(data.idle_minutes))return;
  a.idleMinutes=data.idle_minutes;
  const label=$('#tmIdleLabel');
  if(label)label.textContent=intervalLabel();
 }
 function timeoutControls(){
  return '<label>Minutes of inactivity<input type="number" id="pinMinutes" inputmode="numeric" min="1" max="120" step="1" required value="'+minutes()+'" aria-describedby="pinRange"></label>'+
   '<div class="pinPresets" role="group" aria-label="Quick choices">'+[1,5,10,15,30,60].map(n=>
    '<button type="button" data-minutes="'+n+'" aria-pressed="'+(minutes()===n)+'">'+n+' min</button>').join('')+'</div>'+
   '<p class="pinHint" id="pinRange">Choose a shortcut or enter 1 to 120 minutes. The default is 15 minutes.</p>';
 }
 function markPreset(){
  const value=Number($('#pinMinutes').value);
  for(const el of dialog.querySelectorAll('[data-minutes]'))el.setAttribute('aria-pressed',String(Number(el.dataset.minutes)===value));
 }
 function curtain(on){
  document.documentElement.toggleAttribute('data-tm-locked',on);
 }
 curtain(true);
 function dismiss(){
  mode='';
  if(dialog.open)dialog.close();
  dialog.replaceChildren();
 }
 const input=(id,label,code=false)=>'<label>'+label+'<input type="password" id="'+id+'" autocomplete="off" autocapitalize="none" spellcheck="false" required '+
  (code?'maxlength="64"':'inputmode="numeric" minlength="4" maxlength="12" pattern="[0-9]{4,12}" title="Use 4 to 12 digits"')+'></label>';
 const button=(action,label)=>'<button type="button" data-pin="'+action+'">'+label+'</button>';
 function show(next,code){
  mode=next;
  dialog.setAttribute('closedby',blocked||mode==='saved'?'none':'closerequest');
  const current=input('pinCurrent',next==='unlock'?'PIN':'Current PIN');
  const fields=input('pinNew','New PIN')+input('pinConfirm','Confirm new PIN');
  const cancel=button('cancel','Cancel'),back=button('unlock','Back to unlock');
  const info='<p class="pinHint">Use 4 to 12 digits. Keep this PIN separate from your banking PIN. Save the recovery code you’ll see next.</p>';
  const signout=button('signout','Sign out');
  const forms={
   signin:['Sign in to TM Home','Use the same TM Home account you use on your other devices.',
    '<label>Email<input type="email" id="tmEmail" autocomplete="username" autocapitalize="none" spellcheck="false" required></label>'+
    '<label>Password<input type="password" id="tmPassword" autocomplete="current-password" required></label>'+
    '<p class="pinHint">If you have a PIN, you’ll enter it after signing in. This browser will remember your account until you sign out.</p>','Sign in',''],
   unavailable:['TM Home is locked','Sign-in could not load. Check your connection and reload the page.','','Reload',''],
   enable:['Set up your PIN','Protect your synced TM Home on every device. Unlock online when you open it or after '+intervalLabel()+' of inactivity. You can adjust this under Customize.',fields+info+
    '<p class="pinHint">Guest data, exported copies and separate sites keep their own access settings.</p>','Turn on PIN',cancel],
   unlock:['Unlock TM Home','Enter your account PIN to open your workspace.',current,'Unlock',button('recover','Forgot PIN?')+signout],
   change:['Change your PIN','Your other devices will lock. This replaces your previous recovery code.',current+fields+info,'Change PIN',button('remove','Turn off PIN')+cancel],
   timeout:['Auto-lock','Each device locks after you stop using TM Home on that device. This setting applies to your whole account.',(next==='timeout'?timeoutControls():'')+current,'Save auto-lock',cancel],
   remove:['Turn off your PIN?','This removes the PIN from every device. Your account will still require sign-in.',current,'Turn off PIN',cancel],
   recover:['Reset your PIN','Enter your saved recovery code and choose a new PIN for every device.',input('pinCurrent','Recovery code',true)+fields+info,'Reset PIN',back],
   saved:['Save your recovery code','Keep this code in a safe place outside TM Home. You’ll need it if you forget your PIN.',
    '<div class="pinCode"></div><p class="pinHint">This code is shown only once. Any previous code has expired.</p>','I’ve saved my code',''],
   retry:['TM Home is locked','Connect to the internet to check your account and unlock your workspace.','','Try again',signout],
   cache:['Device copy unavailable','Your saved copy couldn’t be opened. It has been left in place. Try again or use another synced device.','','Try again',signout]
  };
  const [title,body,content,submit,other]=forms[next];
  dialog.innerHTML='<form id="pinForm" autocomplete="'+(next==='signin'?'on':'off')+'"><div class="pinBrand"><span aria-hidden="true">TM</span> TM Home</div>'+
   '<h2 id="pinTitle">'+title+'</h2><p>'+body+'</p>'+content+'<div id="pinMessage" role="status"></div>'+
   '<div class="pinActions"><button class="pinPrimary" type="submit">'+submit+'</button>'+other+'</div></form>';
  if(code)dialog.querySelector('.pinCode').textContent=code.match(/.{8}/g).join(' ').toUpperCase();
  if(!dialog.open)dialog.showModal();
  dialog.scrollTop=0;
  dialog.querySelector('input,button')?.focus({preventScroll:true});
 }
 function message(text){
  const el=$('#pinMessage');if(el)el.textContent=text;
 }
 function conceal(next){
  blocked=true;curtain(true);
  if(account)account.lease=null;
  endDictation(true);
  $('#finder')?.close();
  if(next)show(next);
 }
 function access(a,action,params={}){
  return cloudClient.rpc('tm_home_pin',{p_owner:a.user.id,p_action:action,...params})
   .abortSignal(AbortSignal.timeout(16000)).then(({data,error})=>{
    if(error||!data||(!data.error&&typeof data.enabled!=='boolean'))throw Error('Account check failed.');
    return data;
   });
 }
 function notify(a){
  try{localStorage.setItem(channel,JSON.stringify({id:a.user.id,at:Date.now()}))}catch{}
 }
 function lock(manual=false){
  const a=account;
  if(!a?.enabled||blocked)return;
  const lease=a.lease;
  conceal('unlock');
  if(manual)notify(a);
  // Manual lock also revokes other tabs sharing this browser session.
  void access(a,'lock',{p_lease:manual?null:lease}).catch(()=>{});
 }
 function warn(){
  const banner=$('#pinStorageWarning');
  if(banner)banner.hidden=!pinCache.failed;
 }
 async function enter(a,data){
  if(a!==account)return;
  if(data.enabled&&(!data.unlocked||!data.lease||!data.cache))throw Error('Unlock required.');
  a.enabled=data.enabled;
  useTimeout(a,data);
  a.lease=data.lease||null;
  const encrypted=!!data.cache;
  if(!a.ready||a.encrypted!==encrypted){
   curtain(true);
   try{await pinCache.open(a.user.id,data.cache)}
   catch{if(a===account)conceal('cache');return}
   if(account!==a)return;
   a.encrypted=encrypted;
  }
  a.last=Date.now();a.checked=a.confirmed=a.last;
  const resume=a.ready;
  a.ready=true;blocked=false;
  dismiss();curtain(false);warn();
  if(data.recovery)show('saved',data.recovery);
  if(!resume)await activateCloud({user:a.user});
  else{
   updateHomeCloud();
   void tickCloud();void workspaceSync();void syncBudget();
  }
 }
 async function check(a,initial=false){
  if(!a||a!==account||(!initial&&(blocked||busy||checking)))return;
  // Returning to a suspended tab must not briefly reveal a revoked session.
  const stale=!initial&&!dialog.open&&Date.now()-a.checked>=30000&&a.away;
  if(stale)curtain(true);
  a.away=false;
  const ticket=++a.seq;
  checking=ticket;
  try{
   // Renewal reports the age of actual input. A poll alone isn't activity.
   const last=a.last;
   const result=await access(a,a.lease?'renew':'status',{
    p_lease:a.lease,p_new:a.lease?String(Math.max(0,Date.now()-last)):null
   });
   if(a!==account||a.seq!==ticket||(!initial&&(blocked||busy)))return;
   if(result.error)throw Error();
   a.checked=Date.now();
   useTimeout(a,result);
   if(result.enabled&&(!a.lease||!result.unlocked)){
    a.enabled=true;conceal('unlock');return;
   }
   if(a.lease){
    a.confirmed=last;
    if(Date.now()-a.last>=duration()){lock();return}
   }
   if(initial||a.enabled!==result.enabled)await enter(a,result);
   else if(stale)curtain(false);
  }catch{
   if(a===account&&a.seq===ticket&&(initial||(!blocked&&!busy))){
    // Never fall back to a previously cached signed-in workspace when the
    // account's current protection cannot be verified.
    conceal(a.enabled?'unlock':'retry');
   }
  }finally{
   if(account===a&&checking===ticket)checking=0;
  }
 }
 async function auth(session){
  const user=session?.user&&!session.user.is_anonymous?session.user:null;
  if(user&&user.id===account?.user.id)return; // token refresh
  if(!user&&!account&&mode==='signin')return;
  const old=account;
  const a=account=user?{user,seq:0,enabled:false,ready:false,lease:null}:null;
  blocked=true;curtain(true);checking=0;busy=false;
  dismiss();
  if(old){
   endDictation(true);
   for(const el of document.querySelectorAll('dialog[open]'))el.close();
   await activateCloud(null);
   if(account!==a)return;
   pinCache.close();warn();
  }
  if(!a){
   show('signin');return;
  }
  if(cloudDialog?.open)cloudDialog.close();
  await check(a,true);
 }
 function failure(error,seconds){
  if(error==='wait')return 'Too many attempts. Try again in '+Math.max(1,Math.ceil(seconds/60))+' min.';
  if(error==='incorrect')return mode==='recover'?'That recovery code didn’t match.':'That PIN didn’t match. Try again.';
  return 'Check your entries and try again.';
 }
 async function submit(event){
  event.preventDefault();
  if(busy)return;
  if(mode==='unavailable'){location.reload();return}
  if(mode==='signin'){
   const form=event.target;
   const email=$('#tmEmail').value.trim(),password=$('#tmPassword').value;
   busy=true;
   for(const el of form.elements)el.disabled=true;
   message('Signing in…');
   try{
    const {data,error}=await cloudClient.auth.signInWithPassword({email,password});
    // An auth event in this tab or another tab can arrive before the promise.
    if(mode!=='signin'||account)return;
    if(error||!data?.session?.user||data.session.user.is_anonymous)throw Error();
    await auth(data.session);
   }catch{
    if(mode==='signin'){
     $('#tmPassword').value='';
     message('Couldn’t sign in. Check your TM Home email, password and connection.');
    }
   }finally{
    if(mode==='signin'){
     busy=false;
     for(const el of form.elements)el.disabled=false;
     $('#tmPassword').focus();
    }
   }
   return;
  }
  const a=account;
  if(!a)return;
  if(mode==='saved'){dismiss();return}
  const next=$('#pinNew')?.value,confirm=$('#pinConfirm')?.value;
  const timeout=mode==='timeout'?Number($('#pinMinutes').value):null;
  if(timeout!==null&&!validMinutes(timeout)){message('Enter a whole number from 1 to 120.');return}
  let current=$('#pinCurrent')?.value;
  if(next!==confirm){message('The new PINs don’t match.');return}
  if(mode==='recover'){
   current=current.replace(/[\s-]/g,'').toLowerCase();
   if(!/^[a-f0-9]{32}$/.test(current)){message('Enter all 32 characters of your recovery code.');return}
  }
  if(mode==='change'&&next===current){message('Choose a different new PIN.');return}
  const action=mode;
  const form=event.target;
  busy=true;++a.seq;checking=0;
  for(const el of form.elements)el.disabled=true;
  try{
   if(action==='retry'||action==='cache'){await check(a,true);return}
   const data=await access(a,action,action==='timeout'?
    {p_current:current,p_new:String(timeout),p_lease:a.lease}:{p_current:current||null,p_new:next||null});
   if(a!==account||action!==mode)return;
   if(data.error==='changed'){await check(a,true);return}
   if(data.error==='locked'){conceal('unlock');return}
   if(data.error){
    message(failure(data.error,data.seconds));
    if($('#pinCurrent'))$('#pinCurrent').value='';
    return;
   }
   if(action==='timeout'){
    if(!data.enabled||!data.unlocked||data.idle_minutes!==timeout)throw Error();
    useTimeout(a,data);
    a.last=a.confirmed=a.checked=Date.now();
    dismiss();toast('Auto-lock set to '+intervalLabel()+' on all devices.');
    return;
   }
   if(action!=='unlock')notify(a);
   await enter(a,data);
   if(action==='remove'&&a===account)toast('PIN turned off on all devices.');
  }catch{
   if(a===account&&action===mode)message('Couldn’t confirm the change. Check your connection and try again.');
  }finally{
   if(a===account){
    busy=false;
    for(const el of form.elements)el.disabled=false;
    if(dialog.open&&action===mode)$('#pinCurrent')?.focus();
    if(checkPending){checkPending=false;void check(a)}
   }
  }
 }
 dialog.addEventListener('submit',submit);
 dialog.addEventListener('keydown',e=>{
  e.stopPropagation();
  if(e.key==='Escape'&&(blocked||busy||mode==='saved'))e.preventDefault();
 });
 dialog.addEventListener('cancel',e=>{
  e.preventDefault();
  if(!busy&&!blocked&&mode!=='saved')dismiss();
 });
 // A native close request can be non-cancelable, including on mobile.
 dialog.addEventListener('close',()=>{
  if(mode&&!dialog.open&&(blocked||busy||mode==='saved'))dialog.showModal();
 });
 dialog.addEventListener('input',e=>{if(e.target.id==='pinMinutes')markPreset()});
 dialog.addEventListener('click',async e=>{
  const preset=e.target.closest('[data-minutes]')?.dataset.minutes;
  if(preset&&mode==='timeout'&&!busy){
   $('#pinMinutes').value=preset;markPreset();return;
  }
  const cmd=e.target.closest('[data-pin]')?.dataset.pin;
  if(!cmd||busy)return;
  if(cmd==='signout'){
   busy=true;
   try{
    try{await pinCache.flush()}catch{
     if(!window.confirm('Device storage failed. Signing out may lose unsynced changes. Continue?'))return;
    }
    const {error}=await cloudClient.auth.signOut({scope:'local'});
    if(error)throw error;
    await auth(null);
   }catch{message('Couldn’t sign out. Reconnect and try again.')}
   finally{busy=false}
  }else if(cmd==='cancel')dismiss();
  else show(cmd);
 });
 function activity(){
  const a=account;
  if(!a||blocked||document.hidden)return;
  if(a.enabled&&Date.now()-a.last>=duration()){lock();return}
  a.last=Date.now();
  // Send fresh input promptly if the previously reported activity is close
  // to expiring. This matters for one-minute intervals and suspended tabs.
  if(a.lease&&a.last-a.confirmed>=duration()-35000)void check(a);
 }
 function watch(target){
  for(const type of ['keydown','pointerdown','pointermove','wheel','touchstart','input'])
   target.addEventListener(type,activity,{capture:true,passive:true});
 }
 function poll(force=false){
  const a=account;
  if(!a||blocked)return;
  if(a.enabled&&Date.now()-a.last>=duration()){lock();return}
  warn();
  if(!document.hidden&&(force||Date.now()-a.checked>=30000))void check(a);
 }
 watch(window);
 window.addEventListener('storage',e=>{
  if(e.key!==channel||!account)return;
  try{if(JSON.parse(e.newValue).id!==account.user.id)return}catch{return}
  if(busy){checkPending=true;return}
  if(!blocked){
   conceal();
   void check(account,true);
  }
 });
 window.addEventListener('focus',()=>poll(true));
 window.addEventListener('online',()=>{if(mode==='retry'&&!busy)void check(account,true);else poll(true)});
 window.addEventListener('pagehide',()=>{if(account?.enabled&&!blocked)conceal('unlock')});
 window.addEventListener('beforeunload',e=>{
  if(pinCache.busy||pinCache.failed){e.preventDefault();e.returnValue=true}
 });
 document.addEventListener('visibilitychange',()=>{
  if(document.hidden){if(account)account.away=true}
  else poll(true);
 });
 setInterval(poll,3000);
 if(!window.thiesCloudClient)show('unavailable');
 return {auth,watch,lock:()=>lock(true),
  get locked(){return blocked},
  get enabled(){return !!account?.enabled},
  get idleMinutes(){return minutes()},
  get idleLabel(){return intervalLabel()},
  autoLock(){if(!blocked&&account?.enabled&&account.lease)show('timeout')},
  settings(){
   if(blocked)return;
   if(!account?.ready){openCloudDialog();return}
   show(account.enabled?'change':'enable');
  }
 };
})();
