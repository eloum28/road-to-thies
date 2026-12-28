// The existing guest plan remains separate from each account cache.
let cloudClient=null,cloudEngine=null,cloudUser=null,cloudTimer=null,cloudDialog=null,cloudAuthBusy=false,cloudLoginMessage='',cloudSigningOut=false;
const cloudCacheKey=id=>storeKey+'.account.'+id;
function getSyncPayload(){
 return {plan:{...s,itineraryVersion:2},notebook:{topics:notebook.topics.map(t=>({...t})),...(notebook.calendar?{calendar:cleanCalendar(notebook.calendar)}:{})}};
}
function cleanSyncPayload(raw){
 if(!raw||typeof raw!=='object'||!raw.plan||!raw.notebook||!Array.isArray(raw.notebook.topics))throw Error('Invalid cloud plan.');
 const p=restorePlan(raw.plan),book=migrateNotebook(undefined,unpackCalendar(raw.notebook));
 return {plan:{...p,itineraryVersion:2},notebook:{topics:book.topics,...(book.calendar?{calendar:book.calendar}:{})}};
}
function blankSyncPayload(){
 return {plan:{...validate(example),itineraryVersion:2},notebook:{topics:migrateNotebook().topics}};
}
function applySyncPayload(payload){
 const selected=notebook.selected;
 s=restorePlan(payload.plan);
 notebook=migrateNotebook(undefined,{...payload.notebook,selected});
 m=model(s);saved=true;loadIssue=false;render();
}
function loadGuestPlan(){
 try{
  const str=localStorage.getItem(storeKey),raw=str?JSON.parse(str):null;
  s=raw?restorePlan(raw):validate(initial?.plan||example);
  notebook=migrateNotebook(raw?.roadmap||initial?.roadmap,raw?.notebook||initial?.notebook);
  saved=true;loadIssue=false;
 }catch{
  s=validate(initial?.plan||example);notebook=migrateNotebook(initial?.roadmap,initial?.notebook);saved=false;loadIssue=true;
 }
 m=model(s);render();
}
function readCloudCache(id){
 try{
  const raw=JSON.parse(localStorage.getItem(cloudCacheKey(id))||'null');
  if(!raw||!Number.isSafeInteger(raw.revision)||raw.revision<0||typeof raw.dirty!=='boolean')return null;
  return {payload:cleanSyncPayload(raw.payload),revision:raw.revision,dirty:raw.dirty,
   legacyDates:raw.legacyDates===true||!Object.hasOwn(raw.payload.notebook,'calendarLater')};
 }catch{return null}
}
function writeCloudCache(id,cache){
 try{localStorage.setItem(cloudCacheKey(id),JSON.stringify({...cache,payload:packCalendar(cache.payload)}));return true}catch{return false}
}
function cloudTransport(id){
 const table=()=>cloudClient.from('road_to_thies_plans');
 const normalize=row=>row?{payload:cleanSyncPayload(row.payload),revision:Number(row.revision)}:null;
 return {
  async read(){
   const {data,error}=await table().select('payload,revision').eq('user_id',id).maybeSingle();
   if(error)throw error;return normalize(data);
  },
  async write(payload,revision){
   const values={payload:packCalendar(payload),revision:revision+1,updated_at:new Date().toISOString()};
   const query=revision===0?table().insert({user_id:id,...values}):table().update(values).eq('user_id',id).eq('revision',revision);
   const {data,error}=await query.select('payload,revision').maybeSingle();
   if(error?.code==='23505')return null;
   if(error)throw error;return normalize(data);
  }
 };
}
function cloudCanApply(){
 const rename=$('#renameTopicForm'),add=$('#newTopicForm');
 return !modal.open&&!$('#calDialog').open&&!$('#calReview').open&&!document.activeElement?.closest?.('#calQuick')&&!document.activeElement?.closest?.('#noteFormat')&&!dictationSession&&(!rename||rename.hidden)&&(!add||add.hidden)&&!['personalNote','newTopic','renameTopic'].includes(document.activeElement?.id);
}
function cloudText(){
 if(!cloudClient)return '';
 const e=cloudEngine;
 if(!cloudUser)return 'Sign in to sync';
 if(!e?.ready)return e?.error?'Cloud unavailable · retry':'Connecting to cloud…';
 if(e.conflict)return 'Two versions — review';
 if(e.error)return e.localSaved?'Offline · saved on device':'Cloud unavailable · export backup';
 if(e.dirty)return e.busy?'Syncing…':e.localSaved?'Saved on device · syncing':'Waiting for cloud save';
 return 'Synced to cloud';
}
function cloudUpdate(){
 if(typeof workspaceAccount==="function")workspaceAccount();
 if(typeof budgetAccount==='function')budgetAccount();
 const btn=$('#cloudToggle');if(!btn)return;
 btn.hidden=!cloudClient;
 btn.innerHTML=icon('cloud',17)+'<span>'+escapeHTML(cloudText()||'Cloud sync')+'</span>';
 btn.dataset.sync=cloudUser&&!cloudEngine?.dirty&&!cloudEngine?.error&&!cloudEngine?.conflict&&cloudEngine?.ready?'ok':cloudEngine?.conflict?'conflict':'';
 if(cloudEngine?.ready)saved=cloudEngine.localSaved||(!cloudEngine.dirty&&!cloudEngine.error);
 if(typeof updateHomeCloud==='function')updateHomeCloud();
 updateStorageLabel();
 if(cloudDialog?.open&&cloudUser&&!cloudAuthBusy)drawCloudDialog();
}
function scheduleCloudSave(){
 clearTimeout(cloudTimer);
 if(cloudEngine?.ready&&cloudEngine.dirty&&!cloudEngine.conflict)cloudTimer=setTimeout(()=>cloudEngine?.cycle(),650);
}
function persistCloud(payload){
 if(!cloudEngine?.ready)return null;
 const changedTotal=cloudEngine.payload.plan.bridgeTotal!==payload.plan.bridgeTotal;
 const local=cloudEngine.edit(payload);
 if(changedTotal&&!cloudEngine.busy)void cloudEngine.cycle();
 else scheduleCloudSave();return local||(!cloudEngine.dirty&&!cloudEngine.error);
}
async function activateCloud(session){
 const user=session?.user;
 if(!user||user.is_anonymous){
  if(cloudUser){
   cloudEngine?.stop();cloudEngine=null;cloudUser=null;clearTimeout(cloudTimer);
   if(modal.open)modal.close();loadGuestPlan();
  }
  cloudUpdate();return;
 }
 if(cloudUser?.id===user.id)return;
 if(cloudUser){cloudEngine?.stop();cloudEngine=null;loadGuestPlan()}
 cloudUser=user;
 const engine=new PlanSync(cloudTransport(user.id),{
  restoreLater:restoreLaterCalendar,
  cache:cache=>writeCloudCache(user.id,cache),
  changed:()=>{if(cloudEngine===engine)cloudUpdate()},
  apply:payload=>{if(cloudEngine===engine){if(modal.open)modal.close();applySyncPayload(payload);}},
  blankPlan:({bridgeTotal,bridgeGap,...plan})=>cloudEqual({...plan,extend:false},blankSyncPayload().plan),
  blankNotes:book=>cloudEqual(book,blankSyncPayload().notebook),
  canApply:cloudCanApply
 });
 cloudEngine=engine;
 await engine.start(readCloudCache(user.id),getSyncPayload,p=>cloudEqual(p,blankSyncPayload()));
 if(cloudEngine!==engine)return;
 if(engine.conflict){openCloudDialog();}
 else if(engine.ready&&!engine.error&&cloudDialog?.open)cloudDialog.close();
 else cloudUpdate();
}
async function tickCloud(){
 const e=cloudEngine;if(!e||e.closed)return;
 if(!e.ready)await e.start(readCloudCache(cloudUser.id),getSyncPayload,p=>cloudEqual(p,blankSyncPayload()));
 else await e.cycle();
}
function drawCloudDialog(){
 if(!cloudDialog)return;
 const e=cloudEngine,user=cloudUser;
 if(!user){
  cloudDialog.innerHTML='<div class="cloudHead"><h2>Cloud sync</h2><button type="button" data-cloud="close" aria-label="Close">'+icon('close')+'</button></div>'+
  '<p>Sign in with the same email on all your devices. Your plan is private to your account.</p>'+
  '<form id="cloudLogin"><label for="cloudEmail">Email</label><input id="cloudEmail" type="email" autocomplete="email" required><label for="cloudPassword">Password</label><input id="cloudPassword" type="password" autocomplete="current-password" required>'+
  '<p class="cloudHint">The first sign-in copies this device’s plan to your account if there is no existing cloud plan.</p>'+
  '<div class="cloudActions"><button class="primary" type="submit" value="signin">Sign in</button><button class="outline" type="submit" value="signup">Create account</button></div><div id="cloudMessage" role="status">'+escapeHTML(cloudLoginMessage)+'</div></form>';
 }else{
  cloudDialog.innerHTML='<div class="cloudHead"><h2>Cloud sync</h2><button type="button" data-cloud="close" aria-label="Close">'+icon('close')+'</button></div>'+
  '<p class="cloudEmail">'+escapeHTML(user.email||'Your account')+'</p><p role="status">'+escapeHTML(cloudText())+'</p>'+
  (e?.conflict?'<div class="cloudConflict"><h3>Keep which version?</h3><p>This device and the cloud have different changes. Nothing has been overwritten. Download a backup before choosing.</p><div class="cloudActions"><button class="outline" data-cloud="backup">Download this device copy</button><button class="primary" data-cloud="remote">Use cloud copy</button><button class="outline" data-cloud="local">Use this device copy</button></div></div>':'<p class="cloudHint">Calendar events, notes and financial edits sync automatically while online. You can still save JSON backups. Signing out returns to any plan already stored on this device.</p>')+
  '<div class="cloudActions"><button class="outline" data-cloud="refresh">Sync now</button><button class="outline" data-cloud="signout">Sign out</button></div>'+
  '<div id="cloudMessage" role="status">'+escapeHTML(cloudLoginMessage)+'</div>';
 }
}
function openCloudDialog(){
 if(!cloudClient||!cloudDialog)return;
 drawCloudDialog();if(!cloudDialog.open)cloudDialog.showModal();
}
function cloudMessage(text){cloudLoginMessage=text;const target=$('#cloudMessage');if(target)target.textContent=text}
async function cloudLogin(e){
 if(e.target.id!=='cloudLogin')return;e.preventDefault();
 if(cloudAuthBusy)return;
 const email=$('#cloudEmail').value.trim(),password=$('#cloudPassword').value;
 const signup=e.submitter?.value==='signup';
 if(signup&&password.length<12){cloudMessage('Choose a password with at least 12 characters.');return}
 cloudAuthBusy=true;cloudMessage(signup?'Creating your account…':'Signing in…');
 for(const b of e.target.querySelectorAll('button'))b.disabled=true;
 try{
  const result=signup?await cloudClient.auth.signUp({email,password,options:{emailRedirectTo:location.origin+location.pathname}}):await cloudClient.auth.signInWithPassword({email,password});
  if(result.error)throw result.error;
  if(result.data.session){cloudMessage('Loading your plan…');await activateCloud(result.data.session)}
  else cloudMessage('Check your email for confirmation, then sign in here.');
 }catch(err){cloudMessage(err.message||'Unable to sign in. Check your connection.')}
 finally{
  cloudAuthBusy=false;
  for(const b of e.target.querySelectorAll('button'))b.disabled=false;
  if(cloudUser&&cloudDialog.open)drawCloudDialog();
 }
}
async function cloudClick(e){
 const btn=e.target.closest('[data-cloud]');if(!btn)return;
 const action=btn.dataset.cloud,engine=cloudEngine;
 if(action==='close'){cloudDialog.close();return}
 if(action==='refresh'){cloudMessage('Checking cloud…');await tickCloud();cloudMessage(cloudEngine?.error||'');return}
 if(action==='backup'){
  const payload=getSyncPayload();
  download(JSON.stringify({format:'tm-senegal-1',...payload},null,2),'application/json','Road-to-Thies-Device-Copy.json');return;
 }
 if(action==='remote'||action==='local'){
  if(!engine?.conflict)return;
  if(!window.confirm(action==='remote'?'Replace the displayed device copy with the cloud version?':'Replace the cloud plan with this device’s version?'))return;
  await engine.resolve(action==='remote');cloudUpdate();return;
 }
 if(action==='signout'&&!cloudSigningOut){
  cloudSigningOut=true;
  try{
   await tickCloud();
   if(engine?.dirty&&!window.confirm('Some changes are not synced. Sign out and keep the recovery copy on this device?'))return;
   const id=cloudUser?.id;
   const {error}=await cloudClient.auth.signOut({scope:'local'});if(error)throw error;
   if(id&&engine&&!engine.dirty)try{localStorage.removeItem(cloudCacheKey(id))}catch{}
   await activateCloud(null);
   cloudDialog.close();cloudLoginMessage='';
  }catch(err){cloudMessage(err.message||'Unable to sign out. Try again.')}
  finally{cloudSigningOut=false}
 }
}
function initCloud(){
 cloudClient=window.thiesCloudClient||null;
 cloudDialog=$('#cloudDialog');
 if(!cloudClient||!cloudDialog)return;
 $('#cloudToggle').addEventListener('click',openCloudDialog);
 cloudDialog.addEventListener('submit',cloudLogin);cloudDialog.addEventListener('click',cloudClick);
 cloudClient.auth.onAuthStateChange((_event,session)=>{setTimeout(()=>activateCloud(session).catch(()=>cloudMessage('Could not load the cloud plan.')),0)});
 window.addEventListener('online',tickCloud);
 window.addEventListener('focus',tickCloud);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)tickCloud()});
 document.addEventListener('focusout',()=>{if(cloudUser&&!document.hidden)setTimeout(tickCloud,100)});
 setInterval(()=>{if(!document.hidden)tickCloud()},15000);
 cloudUpdate();
}
