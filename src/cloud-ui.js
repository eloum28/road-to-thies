// The existing guest plan remains separate from each account cache.
let cloudClient=null,cloudEngine=null,cloudUser=null,cloudTimer=null,cloudDialog=null,cloudLoginMessage='',cloudSigningOut=false;
const cloudCacheKey=id=>storeKey+'.account.'+id;
function getSyncPayload(plan=s,book=notebook){
 const topics=book.topics.map(topicSnapshot),calendar=book.calendar&&cleanCalendar(book.calendar);
 return {plan:{...plan,itineraryVersion:2},notebook:notebookSnapshot({...book,topics,calendar})};
}
function cleanSyncPayload(raw){
 if(!raw||typeof raw!=='object'||!raw.plan||!raw.notebook||!Array.isArray(raw.notebook.topics))throw Error('Invalid cloud plan.');
 const p=restorePlan(raw.plan),book=migrateNotebook(undefined,unpackCalendar(raw.notebook));
 return {plan:{...p,itineraryVersion:2},notebook:notebookSnapshot(book)};
}
function blankSyncPayload(){
 return {plan:{...validate(example),itineraryVersion:2},notebook:{topics:migrateNotebook().topics}};
}
function applySyncPayload(payload){
 const selected=notebook.selected;
 const focus=$('.ff-expanded')?.readFocus?.();
 s=restorePlan(payload.plan);
 notebook=migrateNotebook(undefined,{...payload.notebook,selected});
 m=model(s);saved=true;loadIssue=false;render();
 if(focus&&focus.id===notebook.selected)$('.noteBody')?.restoreFocus?.(focus);
}
// Only consult an older browser draft during first sync, after account access.
// Keep the stored draft intact for the existing conflict and recovery flow.
function deviceSyncPayload(){
 try{
  const raw=JSON.parse(pinCache.getItem(storeKey)||'null');
  if(raw)return getSyncPayload(restorePlan(raw),migrateNotebook(raw.roadmap,raw.notebook));
 }catch{/* Unreadable legacy storage must not block the cloud copy. */}
 return blankSyncPayload();
}
function readCloudCache(id){
 try{
  const raw=JSON.parse(pinCache.getItem(cloudCacheKey(id))||'null');
  if(!raw||!Number.isSafeInteger(raw.revision)||raw.revision<0||typeof raw.dirty!=='boolean')return null;
  return {payload:cleanSyncPayload(raw.payload),revision:raw.revision,dirty:raw.dirty,
   deletedProjects:Array.isArray(raw.deletedProjects)?raw.deletedProjects.filter(rdIdOK):[],
   legacyDates:raw.legacyDates===true||!Object.hasOwn(raw.payload.notebook,'calendarLater')};
 }catch{return null}
}
function writeCloudCache(id,cache){
 try{pinCache.setItem(cloudCacheKey(id),JSON.stringify({...cache,payload:packCalendar(cache.payload)}));return true}catch{return false}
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
 if(typeof moveBusy==="function"&&moveBusy())return false;
 if($('#royalDialog')?.open||$('#whatIfDialog')?.open||$('#tmBudgetDialog')?.open||$('#nourDialog')?.open||$('.noteTableDialog[open]'))return false;
 if(window.tmPin?.locked||$('#freeform')?.hasAttribute?.('data-busy')||document.activeElement?.closest?.('.ff-box textarea'))return false;
 const rename=$('#renameTopicForm'),add=$('#newTopicForm');
 return !modal.open&&!$('#calDialog').open&&!$('#calReview').open&&!document.activeElement?.closest?.('#investmentForm')&&!document.activeElement?.closest?.('#calQuick')&&!document.activeElement?.closest?.('#noteFormat')&&!dictationSession&&(!rename||rename.hidden)&&(!add||add.hidden)&&!['personalNote','newTopic','renameTopic'].includes(document.activeElement?.id);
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
 if(!cloudUser&&window.tmPin)return;
 if(typeof workspaceAccount==="function")workspaceAccount();
 if(typeof budgetAccount==='function')budgetAccount();
 if(cloudEngine?.ready)saved=cloudEngine.localSaved||(!cloudEngine.dirty&&!cloudEngine.error);
 if(typeof updateHomeCloud==='function')updateHomeCloud();
 updateStorageLabel();
 if(typeof moveSession!=='undefined'&&moveSession)moveSession.status(moveStatus());
 if(typeof noteSaveStatus==='function')noteSaveStatus();
 if(cloudDialog?.open&&cloudUser)drawCloudDialog();
}
function scheduleCloudSave(){
 clearTimeout(cloudTimer);
 if(cloudEngine?.ready&&cloudEngine.dirty&&!cloudEngine.conflict)cloudTimer=setTimeout(tickCloud,650);
}
function persistCloud(payload,deletedProjectId){
 if(!cloudEngine?.ready)return cloudUser?false:null;
 const changedTotal=cloudEngine.payload.plan.bridgeTotal!==payload.plan.bridgeTotal;
 const local=cloudEngine.edit(payload,deletedProjectId);
 if(changedTotal&&!cloudEngine.busy&&!window.tmPin?.locked)void cloudEngine.cycle();
 else scheduleCloudSave();return local||(!cloudEngine.dirty&&!cloudEngine.error);
}
async function activateCloud(session){
 const user=session?.user;
 if(!user||user.is_anonymous){
  if(cloudUser){
   if(typeof moveClose==='function')moveClose();
   if(typeof solarClose==='function')solarClose();
   if(typeof dismissRoyal==='function')dismissRoyal();
   if(typeof nourSuspend==='function')nourSuspend();
   cloudEngine?.stop();cloudEngine=null;cloudUser=null;clearTimeout(cloudTimer);
   // Clear the previous account's rendered views before showing sign-in.
   if(modal.open)modal.close();
   for(const sel of ['#tmHeader','#page','#nav','#cloudDialog','#homeDialog','#snack'])$(sel).replaceChildren();
   s=validate(example);notebook=migrateNotebook();m=model(s);
   calendarBeforeRender();workspaceAccount();budgetAccount();
  }
  cloudUpdate();return;
 }
 if(cloudUser?.id===user.id)return;
 if(cloudUser)await activateCloud(null);
 cloudUser=user;
 const engine=new PlanSync(cloudTransport(user.id),{
  restoreLater:restoreLaterCalendar,
  cache:cache=>writeCloudCache(user.id,cache),
  changed:()=>{if(cloudEngine===engine)cloudUpdate()},
  apply:payload=>{if(cloudEngine===engine){if(modal.open)modal.close();applySyncPayload(payload);}},
  blankPlan:({bridgeTotal,bridgeGap,investment,...plan})=>cloudEqual({...plan,extend:false},blankSyncPayload().plan),
  blankNotes:book=>cloudEqual(book,blankSyncPayload().notebook),
  canApply:cloudCanApply
 });
 cloudEngine=engine;
 await engine.start(readCloudCache(user.id),deviceSyncPayload,p=>cloudEqual(p,blankSyncPayload()));
 if(cloudEngine!==engine)return;
 if(engine.conflict){openCloudDialog();}
 else if(engine.ready&&!engine.error&&cloudDialog?.open)cloudDialog.close();
 else cloudUpdate();
}
async function tickCloud(){
 if(window.tmPin?.locked)return;
 const e=cloudEngine;if(!e||e.closed)return;
 if(!e.ready)await e.start(readCloudCache(cloudUser.id),deviceSyncPayload,p=>cloudEqual(p,blankSyncPayload()));
 else await e.cycle();
}
function drawCloudDialog(){
 if(!cloudDialog)return;
 const e=cloudEngine,user=cloudUser;
 if(!user)return;
  cloudDialog.innerHTML='<div class="cloudHead"><h2>Cloud sync</h2><button type="button" data-cloud="close" aria-label="Close">'+icon('close')+'</button></div>'+
  '<p class="cloudEmail">'+escapeHTML(user.email||'Your account')+'</p><p role="status">'+escapeHTML(cloudText())+'</p>'+
  (e?.conflict?'<div class="cloudConflict"><h3>Keep which version?</h3><p>This device and the cloud have different changes. Nothing has been overwritten. Download a backup before choosing.</p><div class="cloudActions"><button class="outline" data-cloud="backup">Download this device copy</button><button class="primary" data-cloud="remote">Use cloud copy</button><button class="outline" data-cloud="local">Use this device copy</button></div></div>':'<p class="cloudHint">Calendar events, notes and financial edits sync automatically while online. You can still save JSON backups. Signing out locks this browser and returns to the sign-in screen.</p>')+
  '<div class="cloudActions"><button class="outline" data-cloud="refresh">Sync now</button><button class="outline" data-cloud="signout">Sign out</button></div>'+
  '<div id="cloudMessage" role="status">'+escapeHTML(cloudLoginMessage)+'</div>';
}
function openCloudDialog(){
 if(!cloudClient||!cloudDialog||window.tmPin?.locked)return;
 drawCloudDialog();if(!cloudDialog.open)cloudDialog.showModal();
}
function cloudMessage(text){cloudLoginMessage=text;const target=$('#cloudMessage');if(target)target.textContent=text}
async function cloudClick(e){
 const btn=e.target.closest('[data-cloud]');if(!btn)return;
 const action=btn.dataset.cloud,engine=cloudEngine;
 if(action==='close'){cloudDialog.close();return}
 if(action==='refresh'){cloudMessage('Checking cloud…');await tickCloud();cloudMessage(cloudEngine?.error||'');return}
 if(action==='backup'){
  const payload=getSyncPayload();
  download(JSON.stringify({format:'tm-senegal-1',...payload}),'application/json','Road-to-Thies-Device-Copy.json');return;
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
   try{await pinCache.flush()}catch{
    if(!window.confirm('Protected device storage failed. Sign out without saving pending changes on this device?'))return;
   }
   if(engine?.dirty&&!window.confirm('Some changes are not synced. Sign out and keep the recovery copy on this device?'))return;
   const id=cloudUser?.id;
   const {error}=await cloudClient.auth.signOut({scope:'local'});if(error)throw error;
   if(id&&engine&&!engine.dirty)try{pinCache.removeItem(cloudCacheKey(id))}catch{}
   await window.tmPin.auth(null);
   cloudDialog.close();cloudLoginMessage='';
  }catch(err){cloudMessage(err.message||'Unable to sign out. Try again.')}
  finally{cloudSigningOut=false}
 }
}
function initCloud(){
 cloudClient=window.thiesCloudClient||null;
 cloudDialog=$('#cloudDialog');
 if(!cloudClient||!cloudDialog)return;
 cloudDialog.addEventListener('click',cloudClick);
 cloudClient.auth.onAuthStateChange((_event,session)=>{setTimeout(()=>window.tmPin.auth(session).catch(()=>cloudMessage('Could not load the cloud plan.')),0)});
 window.addEventListener('online',tickCloud);
 window.addEventListener('focus',tickCloud);
 document.addEventListener('visibilitychange',()=>{
  if(!document.hidden){tickCloud();return}
  if(view==='roadmap'){
   // Do not leave the receiving device blocked by a stale insertion point.
   if(document.activeElement?.closest?.('#personalNote,.ff-box textarea'))document.activeElement.blur();
   if(cloudEngine?.dirty)void tickCloud();
  }
 });
 document.addEventListener('focusout',()=>{if(cloudUser&&!document.hidden)setTimeout(tickCloud,100)});
 setInterval(()=>{if(!document.hidden)tickCloud()},15000);
 cloudUpdate();
}
