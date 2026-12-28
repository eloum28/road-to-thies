// The notebook owns authentication. The embedded ledger owns its UI and JSON validation.
const budgetSource=/*budget-source*/;
let ledgerSession=null;
const budgetKey=id=>storeKey+'.mybudget.'+(id||'guest');
const budgetWindow=()=>$('#budgetFrame')?.contentWindow;
function budgetView(){
 return '<section class="budgetPane"><div class="budgetBar"><span role="status" id="budgetStatus">Opening budget…</span><button id="budgetRetry">Sync now</button><button hidden id="budgetGuest">Copy browser budget</button><button id="budgetImport">Import Android backup</button><button id="budgetExport">Export</button></div><div hidden id="budgetConflict"><span>Two copies have changes. Export this copy before choosing.</span> <button id="preferRemote">Load cloud copy</button> <button id="preferLocal">Keep this copy</button></div><iframe title="My Budget" id="budgetFrame"></iframe></section>';
}
function mountBudget(){
 $('#budgetRetry').onclick=()=>cloudUser?syncBudget():openCloudDialog();
 $('#budgetExport').onclick=budgetExport;
 $('#budgetGuest').onclick=()=>{
  const e=ledgerSession;
  if(!e?.id||!e.checked||e.payload)return;
  const guest=JSON.parse(pinCache.getItem(budgetKey(null))||'null');
  if(guest?.payload)e.frame.restore(JSON.stringify(guest.payload));
 };
 $('#budgetImport').onclick=()=>budgetWindow().document.getElementById('pickBackup').click();
 $('#preferRemote').onclick=()=>resolveBudget(true);
 $('#preferLocal').onclick=()=>resolveBudget(false);
 $('#budgetFrame').srcdoc=budgetSource;
 budgetStatus();
}
function budgetExport(){
 if(ledgerSession?.payload)download(JSON.stringify(ledgerSession.payload,null,2),'application/json','My-Budget.json');
}
function budgetStatus(){
 const e=ledgerSession,bar=$('#budgetStatus');if(!bar)return;
 const ready=e&&e.frame===budgetWindow()&&!e.blocked;
 bar.textContent=!ready?e?.blocked?'Unreadable budget. Export a recovery copy.':'Opening budget…':
 !e.id?'Budget saved in this browser only':e.conflict?'Budget sync paused':e.error?'Budget offline · retry sync':
 e.deferred?'Finish editing to refresh':e.busy?'Syncing budget…':e.dirty?'Budget saved locally · pending sync':e.checked?'Budget synced':'Connecting…';
 $('#budgetRetry').hidden=!cloudClient;
 $('#budgetRetry').textContent=cloudUser?'Sync now':'Sign in to sync';
 $('#budgetGuest').hidden=true;
 if(ready&&e.id&&e.checked&&!e.payload){
  try{$('#budgetGuest').hidden=!pinCache.getItem(budgetKey(null))}catch{}
 }
 $('#budgetExport').disabled=!e?.payload;
 $('#budgetImport').disabled=!ready||!!e.conflict||(!e.checked&&!!e.id);
 $('#budgetConflict').hidden=!e?.conflict;
 $('#budgetFrame').hidden=!ready||(!e.checked&&!!e.id&&!e.payload);
}
function budgetCache(e){
 try{
  const {revision,payload,dirty}=e;
  pinCache.setItem(budgetKey(e.id),JSON.stringify({revision,payload,dirty}));
  return true
 }catch{return false}
}
function budgetReady(frame){
 if(frame!==budgetWindow())return;
 window.tmPin?.watch(frame);
 const id=cloudUser?.id||null;
 const e=ledgerSession={frame,id,payload:null,revision:0,dirty:false,checked:false};
 try{
  const saved=JSON.parse(pinCache.getItem(budgetKey(id))||'null');
  if(saved){
   e.payload=saved.payload;
   if(!Number.isSafeInteger(saved.revision)||saved.revision<0||!frame.checkBudget(e.payload))throw Error();
   e.revision=saved.revision;e.dirty=saved.dirty===true;
  }
  frame.presentBudget(e.payload);
 }catch{e.blocked=true}
 budgetStatus();void syncBudget();
}
function budgetAccount(){
 if(ledgerSession&&ledgerSession.id!==(cloudUser?.id||null)){
  const old=ledgerSession;ledgerSession=null;
  if(old.id&&!old.dirty&&!old.blocked)try{pinCache.removeItem(budgetKey(old.id))}catch{}
  if($('#budgetFrame')){$('#page').innerHTML=budgetView();mountBudget()}
 }
}
function budgetSave(frame,payload){
 const e=ledgerSession;
 if(!e||e.frame!==frame||frame!==budgetWindow()||e.blocked||e.conflict||e.id!==(cloudUser?.id||null)||!frame.checkBudget(payload))return false;
 const next={...e,payload,dirty:!!e.id};
 if(!budgetCache(next))return false;
 e.payload=payload;e.dirty=next.dirty;
 budgetStatus();void syncBudget();return true;
}
function setBudgetRemote(e,row){
 if(e.frame===budgetWindow())e.frame.presentBudget(row.payload);
 e.payload=row.payload;e.revision=row.revision;e.dirty=false;e.conflict=null;
 budgetCache(e);
}
async function syncBudget(){
 if(window.tmPin?.locked)return;
 const e=ledgerSession;
 if(!e?.id||e.blocked||e.busy||e.conflict||e.id!==cloudUser?.id||(!e.dirty&&e.frame!==budgetWindow()))return;
 const table=()=>cloudClient.from('road_to_thies_budgets');
 e.busy=true;e.error=false;e.deferred=false;budgetStatus();
 let again=false;
 try{
  if(e.dirty){
   const sent=e.payload,rev=e.revision;
   const values={revision:rev+1,payload:sent,updated_at:new Date().toISOString()};
   const query=rev?table().update(values).eq('user_id',e.id).eq('revision',rev):table().insert({...values,user_id:e.id});
   const {data,error}=await query.select('revision').maybeSingle();
   if(e!==ledgerSession)return;
   if(error&&error.code!=='23505')throw error;
   if(data){
    e.revision=data.revision;e.dirty=e.payload!==sent;e.checked=true;
    budgetCache(e);again=e.dirty;return;
   }
  }
  const {data,error}=await table().select('revision,payload').eq('user_id',e.id).maybeSingle();
  if(e!==ledgerSession)return;
  if(error||(!data&&e.revision>0))throw Error();
  if(data&&e.frame===budgetWindow()&&!e.frame.checkBudget(data.payload))throw Error();
  e.checked=true;
  if(!data||data.revision===e.revision){again=e.dirty;return}
  if(e.dirty){e.conflict=data;return}
  if(e.frame===budgetWindow()&&e.frame.editingBudget()){e.deferred=true;return}
  setBudgetRemote(e,data);
 }catch{e.error=true}
 finally{e.busy=false;budgetStatus();if(again&&e===ledgerSession)setTimeout(syncBudget,100)}
}
function resolveBudget(remote){
 const e=ledgerSession;
 if(!e?.conflict||!confirm(remote?'Replace your local budget with the cloud version?':'Replace the cloud budget with your local version?'))return;
 if(remote)setBudgetRemote(e,e.conflict);
 else{e.revision=e.conflict.revision;e.conflict=null;e.dirty=true;budgetCache(e);void syncBudget()}
 budgetStatus();
}
window.addEventListener('online',syncBudget);
window.addEventListener('focus',syncBudget);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)void syncBudget()});
setInterval(()=>{if(!document.hidden)void syncBudget()},15000);
