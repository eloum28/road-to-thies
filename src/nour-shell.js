// The offline entry loads no TM Home code, session or private notebook data.
(()=>{
 const find=id=>document.getElementById(id);
 const host=find('nourApp'),cover=find('nourCover'),status=find('nourStatus'),sheet=find('nourSetup');
 let saved,port,frame,install,releaseFull,scheduled,retry=4000,syncing=false,rerun=false;
 let writes=Promise.resolve(),failedToSave=false,ready=false,saveCount=0,lastSent,err=false,editionReady=false;
 const online=()=>navigator.onLine!==false;
 function showError(message){
  ready=false;clearTimeout(scheduled);
  port?.close();frame?.remove();releaseFull?.();
  find('nourFull').hidden=true;find('nourOffline').hidden=true;cover.hidden=false;
  find('nourMessage').textContent=message;
  find('nourStart').hidden=false;status.textContent='Setup required';
 }
 function render(){
  if(!saved||!ready)return;
  if(lastSent!==JSON.stringify(saved.reading)){
   lastSent=JSON.stringify(saved.reading);
   port.postMessage({op:'reading',reading:saved.reading});
  }
  status.textContent=failedToSave?'Storage full':saveCount?'Saving…':saved.revoked?'Reconnect':
   !online()?'Offline · Saved':err?'Sync pending':saved.pending?'Saved locally':syncing&&!saved.lastSync?'Checking…':'Synced';
  find('nourInfo').textContent=failedToSave?'Keep Nour open and export your reading under Backups. Device storage is unavailable.':
   saved.revoked?'Sync is disconnected. Reconnect through Offline in Notebook to sync this copy again.':
   !online()||err?'Your reading is saved on this device. Nour will retry automatically when you reconnect.':
   saved.pending||!saved.lastSync?'Checking for new reading progress…':
   'All 114 surahs and study tools are saved here. Last sync '+new Date(saved.lastSync).toLocaleString()+'.';
  find('nourInstall').hidden=!install;
  find('nourRetry').hidden=saved.revoked;
  find('nourRetry').disabled=syncing||!online();
  find('nourRepair').hidden=!saved.revoked;
  find('nourInstruction').textContent=editionReady?
   'Bookmark this page or use your browser’s Install app or Add to Home screen option. Open this shortcut even when TM Home is locked.':
   'Keep this window open until the reader is saved. Connect to the internet to check the offline files.';
 }
 function next(ms){
  clearTimeout(scheduled);if(!saved||!ready||saved.revoked)return;
  scheduled=setTimeout(sync,ms);
 }
 function update(state){
  if(!ready||!saved)return;
  if(!state||saved.owner!==state.owner){saved=null;showError('The offline copy changed. Reopen Nour or set up this browser again.');return}
  saved=state;render();
 }
 async function resume(){
  if(!ready||!saved)return;
  // A different window may have removed this copy or saved a new bookmark
  // while the reader was suspended, including when there is no network.
  try{await writes;update(await NourDevice.get())}
  catch{failedToSave=true;render();return}
  void sync();
 }
 async function sync(){
  clearTimeout(scheduled);
  if(!ready||!saved||saved.revoked)return;
  if(!online()){render();if(saved.pending)void nourBackground();return}
  if(syncing){rerun=true;return}
  syncing=true;render();
  try{
   await writes;
   await NourDevice.sync(nourConfig);
   await writes;
   const current=await NourDevice.get();
   if(ready&&saved){err=false;retry=4000;update(current)}
  }catch{
   err=true;retry=Math.min(retry*2,60000);
   if(saved?.pending)void nourBackground();
  }finally{
   syncing=false;render();
   next(rerun?300:err?retry:saved?.pending?500:document.hidden?90000:35000);rerun=false;
  }
 }
 function edit(message){
  saveCount++;render();
  const id=saved.owner;
  writes=writes.then(async()=>{
   try{
    const current=await NourDevice.edit(id,message.reading,message.prefs);
    if(!saved||!ready)return;
    failedToSave=false;update(current);
    if(current?.pending){next(800);void nourBackground()}
   }catch{failedToSave=true}
   finally{saveCount--;render()}
  });
 }
 async function start(){
  try{
   saved=await NourDevice.get();
   if(!saved)return showError('Open Nour in Notebook once while online. Choose Offline, then Enable offline, to save the Quran and connect your reading progress on this device.');
   if(saved.edition!==nourRelease)return showError('Refresh the saved book in Notebook under Offline. Your saved reading is still here.');
   const bytes=await NourDevice.book();
   const html=await nourUnpack(bytes);
   // Open from local storage first. A slow network must never delay reading.
   void nourWorker().then(()=>{editionReady=true;render()}).catch(()=>{editionReady=false;render()});
   releaseFull=nourFullscreen(host,find('nourFull'));
   frame=document.createElement('iframe');frame.hidden=true;
   frame.title='Nour Quran';frame.referrerPolicy='no-referrer';
   frame.setAttribute('sandbox','allow-scripts allow-downloads allow-popups allow-popups-to-escape-sandbox');
   const timeout=setTimeout(()=>{if(!ready)showError('The saved reader did not start. Refresh the offline copy in Notebook.')},20000);
   frame.onload=()=>{
    if(port||!frame.isConnected)return;
    const channel=new MessageChannel();
    port=channel.port1;
    port.onmessage=({data})=>{
     if(data?.op==='ready'&&!ready){
      clearTimeout(timeout);
      ready=true;cover.hidden=true;frame.hidden=false;find('nourOffline').hidden=false;
      render();void sync();return;
     }
     if(!ready||!saved)return;
     if(data?.op==='reading'&&data.reading?.h&&data.reading?.b)edit({reading:data.reading});
     if(data?.op==='prefs'&&data.prefs)edit({prefs:data.prefs});
    };
    lastSent=JSON.stringify(saved.reading);
    frame.contentWindow.postMessage({op:'nour-connect',reading:saved.reading,prefs:saved.prefs},'*',[channel.port2]);
   };
   frame.srcdoc=html
    .replace('TM Home may need internet to unlock or renew your session. For uninterrupted reading offline, keep your standalone Nour copy on this device.','This copy works without TM Home. When you reconnect, your saved reading position and bookmarks sync automatically.')
    .replace('Le déverrouillage de TM Home ou le renouvellement de votre session peut nécessiter Internet. Gardez la copie autonome de Nour sur cet appareil pour lire sans interruption hors ligne.','Cette copie fonctionne sans TM Home. Votre position de lecture et vos favoris se synchronisent au retour de la connexion.');
   host.append(frame);
  }catch{showError('The offline book could not be opened. Check browser storage and refresh the copy in Notebook under Offline.')}
 }
 find('nourOffline').onclick=()=>{render();sheet.showModal()};
 find('nourDone').onclick=()=>sheet.close();
 find('nourRetry').onclick=()=>void sync();
 find('nourInstall').onclick=async()=>{
  if(!install)return;
  const prompt=install;install=null;render();
  try{await prompt.prompt();await prompt.userChoice}catch{}
 };
 find('nourBack').onclick=e=>{
  if(!online()||failedToSave||saveCount){
   e.preventDefault();
   find('nourInfo').textContent=!online()?'Notebook needs an internet connection. You can keep reading here until you reconnect.':'Wait for your changes to save before leaving.';
   sheet.showModal();
  }
 };
 window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();install=e;render()});
 window.addEventListener('online',sync);
 window.addEventListener('offline',()=>{render();if(saved?.pending)void nourBackground()});
 window.addEventListener('pageshow',e=>{if(e.persisted)void resume()});
 document.addEventListener('visibilitychange',()=>{
  if(!document.hidden)void resume();
  else if(saved?.pending)void sync();
 });
 window.addEventListener('pagehide',()=>{if(saved?.pending)void nourBackground()});
 void start();
})();
