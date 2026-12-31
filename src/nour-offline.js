// The downloaded file keeps its own random secret. Only its public digest
// and the end of the confirmation window travel in the URL fragment.
function takeNourFileRequest(){
 if(typeof location==='undefined'||location.protocol!=='https:')return null;
 const match=/^#nour-file=([a-f0-9]{64})\.(\d{13})$/.exec(location.hash);
 if(!match)return null;
 try{history.replaceState(history.state,'','#nour')}catch{return null}
 return {digest:match[1],until:Number(match[2])};
}
let requestedNourFile=takeNourFileRequest();

// Opt in separately on each device. Only the verified book and Nour-only
// credentials are handed to the standalone reader, never the TM Home session.
async function nourPinLink(form){
 try{
  if(!form||!await NourDevice.get()||!form.isConnected)return;
  const link=document.createElement('a');
  link.href=nourPath;link.className='nourLink';link.textContent='Open Nour Quran offline';
  form.append(link);
 }catch{}
}
async function nourHash(text){
 const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text));
 return Array.from(new Uint8Array(bytes),x=>x.toString(16).padStart(2,'0')).join('');
}
if(typeof window!=='undefined'&&location.protocol==='https:'){
 window.addEventListener('online',nourSyncPending);
 void nourSyncPending();
}
function nourTools(host,session,active,html){
 const launch=host.querySelector('#nourOffline'),store=session.store;
 const identity=nourHash('nour-device/'+session.id);
 const sheet=document.createElement('dialog');
 sheet.id='nourSetup';sheet.setAttribute('data-hosted','');
 sheet.setAttribute('aria-labelledby','nourSetupTitle');
 let enabled=false,owner,busy=false,seen,settings,closed=false;
 let lastPrefs=store.prefs;
 const available=()=>!closed&&active()&&session.active();
 const downloader=html?nourDownloader(html,available,()=>store.prefs):null;
 function mark(on){
  enabled=on;launch.classList.toggle('isReady',on);
  launch.title=on?'Offline reader and device settings':'Set up offline reading';
 }
 function panel(title,body){
  if(!available())return;
  sheet.innerHTML='<div class="nourPane"><div class="nourTitle"><h2 id="nourSetupTitle">'+title+
   '</h2><button type="button" class="nourDismiss" aria-label="Close" data-device="close"'+(busy?' disabled':'')+'>×</button></div>'+body+'</div>';
  if(!sheet.isConnected)document.body.append(sheet);
  if(!sheet.open)sheet.showModal();
 }
 const action=(name,text,cls='')=>'<button type="button" class="'+cls+'" data-device="'+name+'">'+text+'</button>';
 // This confirmation must be initiated on the unlocked Notebook page.
 // The short number helps the reader identify the file, it never authenticates a user.
 const fileRequest=requestedNourFile;
 const fileExpired=()=>!fileRequest||fileRequest.until<=Date.now()||fileRequest.until>Date.now()+600000;
 function cancelFile(){
  if(requestedNourFile===fileRequest)requestedNourFile=null;
 }
 function filePrompt(message=''){
  if(!available()||!fileRequest||requestedNourFile!==fileRequest)return;
  if(fileExpired()){
   cancelFile();
   panel('Connection expired','<p>Return to your downloaded Nour file and start a new connection.</p>'+action('close','Done','nourMain'));return;
  }
  panel('Connect your Nour file',
   '<p>Enter the six digits shown in the downloaded file you just opened. This lets that file read and update your bookmarks and reading positions.</p>'+
   '<p class="nourHint">Only connect a file you trust on a personal device. Never use a code sent by someone else. You can disconnect readers under Offline → Manage device access.</p>'+
   '<label class="nourFileLabel">File code<input id="nourFileNumber" type="text" inputmode="numeric" autocomplete="off" maxlength="7" placeholder="000 000" dir="ltr" spellcheck="false"></label>'+
   '<p role="alert" class="nourFileAlert">'+message+'</p>'+
   action('connect-file','Connect file','nourMain')+action('close','Cancel','nourPlain'));
  const field=sheet.querySelector('#nourFileNumber');
  field.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();void connectFile()}};
  field.focus();
 }
 async function connectFile(){
  if(!available()||busy||!fileRequest||requestedNourFile!==fileRequest||!sheet.open)return;
  if(fileExpired()){filePrompt();return}
  const code=sheet.querySelector('#nourFileNumber')?.value.trim().replace(/ /g,'');
  const expected=String(parseInt(fileRequest.digest.slice(0,6),16)%1000000).padStart(6,'0');
  if(code!==expected){filePrompt('Check the six digits in your Nour file.');return}
  wait('Connecting your file');
  try{
   const result=await cloudClient.rpc('nour_device_enroll',{p_hash:fileRequest.digest}).abortSignal(AbortSignal.timeout(18000));
   if(result.error||result.data!==true)throw Error();
   cancelFile();busy=false;
   if(available())panel('File connected','<p>Return to the downloaded file to finish syncing. Your bookmarks and last verse in each surah will merge automatically.</p>'+action('close','Done','nourMain'));
  }catch{
   busy=false;
   filePrompt('Connection failed. Check your internet connection and try again.');
  }
 }
 const standalone=downloader?'<div class="nourFileChoice">'+action('standalone','Download Nour-Quran.html','nourFileButton')+
  '<small>3 tafsirs and word analysis · 20 MB · Connect the file separately to sync. To save recordings, open the file and tap a word → Offline audio.</small></div>':'';
 const enter='<a class="nourMain" href="/nour/">Open offline reader</a>';
 const revoke=action('revoke','Manage device access','nourPlain');
 function setup(saved,warning=''){
  if(saved&&saved.owner!==owner){
   panel('Another account is connected','<p>Remove the previous offline copy in its own account before setting up this browser.</p>');return;
  }
  if(saved&&!saved.revoked&&saved.edition===nourRelease){
   panel('Available offline',warning+standalone+'<p>All 114 surahs, three tafsirs and study tools are saved on this device. Open the offline reader to install it or bookmark it for travel.</p>'+
    '<p class="nourHint">Your reading position and bookmarks sync automatically. Anyone using this browser profile can open this copy without a PIN.</p>'+
    enter+action('remove','Remove from this device','nourPlain')+revoke);
   return;
  }
  panel(saved?.revoked?'Reconnect Nour':'Read without internet',warning+
   standalone+'<p>Enable offline to save all 114 surahs, three tafsirs and study tools in this browser. Your reading position and bookmarks will sync automatically.</p>'+
   '<p class="nourHint">Use a personal device. Anyone using this browser profile can read and change your Nour progress without a PIN. The rest of TM Home stays locked.</p>'+
   action('enable',saved?.revoked?'Reconnect this device':saved?'Update offline copy':'Enable offline','nourMain')+
   action('close','Cancel','nourPlain')+(saved&&!saved.pending?action('remove','Remove from this device','nourPlain'):'')+revoke);
 }
 async function open(){
  try{
   owner=await identity;
   const saved=await NourDevice.get();
   if(!available())return;
   if(saved&&saved.owner===owner&&!saved.revoked&&saved.edition===nourRelease){
    try{
     await nourUnpack(await NourDevice.book());
     await nourWorker();
    }catch{
     panel('Check offline files','<p>Connect to the internet and refresh the offline files before travelling. Your reading history will be kept.</p>'+standalone+action('enable','Refresh offline files','nourMain')+enter+revoke);return;
    }
   }
   setup(saved);
  }catch{
   panel('Storage unavailable','<p>Allow site storage in a regular browser window and try again.</p>'+standalone);
  }
 }
 function wait(text){
  busy=true;panel(text,'<progress aria-label="Preparing Nour"></progress><p>Keep this window open.</p>');
 }
 async function enable(){
  wait('Saving Nour on this device');
  let token,stored=false;
  try{
   if(navigator.onLine===false)throw Error();
   void navigator.storage?.persist?.().catch(()=>{});
   const saved=await NourDevice.get();
   if(saved&&saved.owner!==owner)throw Error();
   await nourWorker();
   if(!session.bytes)throw Error();
   await nourUnpack(session.bytes);
   if(!available())return;
   if(!saved||saved.revoked){
    token=Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,'0')).join('');
    const {data,error}=await cloudClient.rpc('nour_device_enroll',{p_hash:await nourHash(token)}).abortSignal(AbortSignal.timeout(18000));
    if(error||data!==true)throw Error();
   }
   if(!available())throw Error();
   await NourDevice.install({owner,token,edition:nourRelease,bytes:session.bytes,reading:store.reading,prefs:store.prefs});
   stored=true;
   if(!available())return;
   const synced=await NourDevice.sync(nourConfig);
   if(!available())return;
   busy=false;
   if(!synced||synced.revoked){mark(false);setup(synced);return}
   mark(true);
   store.edit(synced.reading);mirror(store);
   setup(synced);
  }catch{
   if(token&&!stored){
    try{await fetch(nourConfig.url+'/rest/v1/rpc/nour_device_remove',{method:'POST',credentials:'omit',cache:'no-store',redirect:'error',headers:{apikey:nourConfig.publishableKey,'Content-Type':'application/json'},body:JSON.stringify({p_token:token}),signal:AbortSignal.timeout(9000)})}catch{}
   }
   busy=false;
   if(stored){
    void nourBackground();
    panel('Saved on this device','<p>Sync is waiting for a connection. Your offline reader is ready.</p>'+enter+action('enable','Retry sync'));
   }else panel('Setup incomplete','<p>Check that you are online, have storage available and are using a regular browser window. Your reading history is unchanged.</p>'+action('enable','Try again','nourMain'));
  }finally{busy=false}
 }
 async function disconnect(all){
  wait(all?'Disconnecting devices':'Removing offline copy');
  try{
   if(all){
    const {data,error}=await cloudClient.rpc('nour_device_revoke_all').abortSignal(AbortSignal.timeout(18000));
    if(error||data!==true)throw Error();
    mark(false);
    await NourDevice.sync(nourConfig).catch(()=>{});
   }else{
    const saved=await NourDevice.get();
    if(saved?.owner!==owner)throw Error();
    if(saved.pending)await NourDevice.sync(nourConfig);
    await NourDevice.forget(nourConfig,owner);
    mark(false);
   }
   busy=false;
   panel(all?'Device sync disconnected':'Offline copy removed','<p>'+(all?'Offline copies remain readable. Reconnect from Notebook on each trusted device to resume sync.':'Your cloud history and other devices are unchanged.')+'</p>'+action('close','Done','nourMain'));
  }catch{
   busy=false;
   panel('Could not finish','<p>Check your connection. Reconnect and sync any pending reading before removing this copy.</p>'+action('manage','Device settings'));
  }
 }
 function mirror(source){
  if(!enabled||!available()||seen===source.reading&&settings===source.prefs)return;
  seen=source.reading;settings=source.prefs;
  // Do not overwrite local typography or the selected tafsir just because
  // Notebook reopened. Still forward explicit changes made in Notebook.
  const updates={...settings};
  // Send the two layouts together when their sizes or word display change.
  const group=['layout','mode','interlinear','arabic','latin','glossSize','otherLayout'];
  if(group.every(key=>JSON.stringify(updates[key])===JSON.stringify(lastPrefs?.[key]))){
   for(const key of group)delete updates[key];
  }
  for(const key of ['tafsir','script','tafSize']){
   if(updates[key]===lastPrefs?.[key])delete updates[key];
  }
  lastPrefs=settings;
  void NourDevice.edit(owner,seen,updates,true).then(r=>{
   if(!available())return;
   if(r.revoked){mark(false);return}
   if(r.pending)void nourBackground();
  }).catch(()=>{mark(false);launch.title='Check offline storage'});
 }
 sheet.oncancel=e=>{if(busy)e.preventDefault();else cancelFile()};
 sheet.onclick=e=>{
  const cmd=e.target.closest('[data-device]')?.dataset.device;
  if(!cmd||busy||!available())return;
  if(cmd==='close'){cancelFile();sheet.close()}
  if(cmd==='connect-file')void connectFile();
  if(cmd==='standalone')void downloader?.start(store.prefs?.lang);
  if(cmd==='manage')void open();
  if(cmd==='enable')void enable();
  if(cmd==='remove')panel('Remove this copy?','<p>This removes the book and reading data from this browser. Your cloud history stays saved.</p>'+action('confirm-remove','Remove offline copy','nourDanger')+action('manage','Cancel'));
  if(cmd==='revoke')panel('Manage device access','<p>If a device is lost, disconnect all offline readers from sync. They keep their local copies and can no longer read or change cloud progress. Reconnect trusted devices in Notebook.</p>'+action('confirm-all','Disconnect all offline readers','nourDanger')+action('manage','Cancel'));
  if(cmd==='confirm-remove'||cmd==='confirm-all')void disconnect(cmd==='confirm-all');
 };
 launch.hidden=false;launch.onclick=()=>{if(!busy)void open()};
 if(fileRequest)filePrompt();
 void identity.then(async hash=>{
  owner=hash;
  const saved=await NourDevice.get();
  if(!available()||saved?.owner!==owner||saved.revoked)return;
  // Revocation may have happened on another device while this browser was
  // closed. Only a confirmed sync can carry edits back into the Notebook.
  const current=await NourDevice.sync(nourConfig);
  if(!available()||current?.owner!==owner||current.revoked)return;
  mark(current.edition===nourRelease);store.edit(current.reading);mirror(store);
 }).catch(()=>{});
 return {mirror,download:lang=>downloader?.start(lang),close(){closed=true;downloader?.close();sheet.close();sheet.remove()}};
}
