// Standalone reader modules. The site build packages these as text for the file only.
// @file local
const get=(k,d)=>{try{return JSON.parse(localStorage.getItem('nour-'+k))??d}catch{return d}};
let noStorage=false;
function put(k,value){try{localStorage.setItem('nour-'+k,JSON.stringify(value));return true}catch{noStorage=true;return false}}
const pref=Object.assign({lang:navigator.language.startsWith('fr')?'fr':'en',tone:'light',mode:'verses',translation:navigator.language.startsWith('fr')?'fr':'en',arabic:matchMedia('(max-width:680px)').matches?31:36,latin:17,speed:24,tajweed:true,interlinear:false,gloss:'auto',commentary:'auto',tafsir:'__NOUR_TAFSIR__',glossSize:15},/*nourFontDefaults*/{},get('prefs',{}));
let records=mergeState({},get('progress',{})),current=[1,1],view='home',tab='s',term='',maxResults=30,modal='',selected=[],focus=false,auto=0,scanning=false,index=null,notifyTimer,searchTimer,submitTimer,freezeUntil=0,prevScroll=0;
// @file controls
// Keep the rendered chapter mounted when moving in and out of full screen.
let ownScreen=false,requesting=false;
const nativeScreen=()=>document.fullscreenElement||document.webkitFullscreenElement;
function screenName(){
 return focus?t('Exit full screen','Quitter le plein écran'):t('Full screen','Plein écran')
}
function screenIcon(){
 const short=focus?t('Exit','Quitter'):screenName();
 return icon(focus?'shrink':'focus',19)+'<span class="wide">'+screenName()+'</span><span class="narrow">'+short+'</span>'
}
function screenControl(){
 return '<button id="screenControl" data-act="focus" type="button" class="tool full-control" title="'+screenName()+'" aria-label="'+screenName()+'" aria-pressed="'+focus+'">'+screenIcon()+'</button>'
}
function showScreen(on){
 if(focus===on)return;
 const reading=view==='read', verse=reading&&$('v'+current[1]),bar=reading&&$('readerbar');
 const delta=verse&&bar?verse.getBoundingClientRect().top-bar.getBoundingClientRect().bottom:0, pos=scrollY;
 dismissWord();stopAuto();manualScroll=false;
 focus=on;
 document.body.className=reading?(on?'reading focus':'reading'):(on?'expanded':'');
 const button=$('screenControl');
 if(button){
  button.title=screenName();
  button.setAttribute('aria-label',screenName());
  button.setAttribute('aria-pressed',String(on));
  button.innerHTML=screenIcon()
 }
 if(verse&&bar){
  if(pos<3)scrollTo(0,0);
  else scrollTo(0,Math.max(0,scrollY+verse.getBoundingClientRect().top-bar.getBoundingClientRect().bottom-delta));
  prevScroll=scrollY;freezeUntil=performance.now()+360
 }
}
function leaveScreen(){
 showScreen(false);
 if(!ownScreen||nativeScreen()!==document.documentElement)return;
 ownScreen=false;
 const exit=document.exitFullscreen||document.webkitExitFullscreen;
 try{Promise.resolve(exit.call(document)).catch(()=>{})}catch{}
}
function screenChanged(){
 if(nativeScreen()===document.documentElement&&requesting)ownScreen=true;
 if(ownScreen&&nativeScreen()!==document.documentElement){ownScreen=false;showScreen(false)}
 if(!focus&&ownScreen)leaveScreen()
}
async function toggleScreen(){
 if(focus){leaveScreen();return}
 showScreen(true);
 const root=document.documentElement,request=root.requestFullscreen||root.webkitRequestFullscreen;
 if(nativeScreen()||requesting||!request||!(document.exitFullscreen||document.webkitExitFullscreen))return;
 requesting=true;
 try{
  await request.call(root);
  screenChanged()
 }catch{/* In restricted viewers the distraction-free layout remains available. */}
 finally{requesting=false}
}
document.addEventListener('fullscreenchange',screenChanged);
document.addEventListener('webkitfullscreenchange',screenChanged);

// A file and an HTTPS site cannot share storage. Pair just this copy without
// putting personal information, authentication tokens or a PIN in the HTML.
const fileConfig=__FILE_CONFIG__;
const onDevice=['file:','content:'].includes(location.protocol);
const onlineFile=()=>navigator.onLine!==false;
const validHex=x=>typeof x==='string'&&/^[0-9a-f]{64}$/.test(x);
function linkedFile(){
 const item=onDevice&&get('notebook',null);
 if(item?.revoked)return {revoked:true};
 if(!item||!validHex(item.token)||!validHex(item.hash))return null;
 if(item.pending&&(!Number.isSafeInteger(item.until)||item.until<1))return null;
 return item
}
let linkState=linkedFile(),fileTimer,fileJob=null,fileRetry=4000,fileError=false,
 fileDirty=!!linkState?.token,fileDisconnecting=false,fileLinking=false,again=false;
const expiredLink=()=>linkState?.pending&&linkState.until<=Date.now();
function fileLabel(){
 if(noStorage)return t('Check storage','Stockage');
 if(linkState?.revoked)return t('Reconnect','Reconnecter');
 if(!linkState)return t('Offline ready','Prêt hors ligne');
 if(linkState.pending)return expiredLink()?t('Code expired','Code expiré'):t('Waiting for link','En attente');
 if(!onlineFile())return t('Offline · Saved','Hors ligne');
 if(fileError)return t('Sync pending','En attente');
 if(fileDirty)return t('Saved locally','Enregistré ici');
 return t('Synced','Synchronisé')
}
function statusMarkup(){
 const help=t('Offline reading, Notebook sync and backups','Lecture hors ligne, synchronisation et sauvegardes');
 return `<button class="status" data-act="offline" title="${help}" aria-label="${fileLabel()} · ${help}">${icon(linkState?.token?'cloud':'check',18)}<span>${fileLabel()}</span></button>`
}
function linkMarkup(){
 const title='<h3 class="row">'+icon('cloud',21)+t('Notebook sync','Synchronisation avec le carnet')+'</h3>';
 const cancel=btn('cancel-pair',t('Cancel','Annuler'),'linebtn');
 if(!onDevice)return title+'<p>'+t('Download the file and open it in a browser from your device to connect.','Téléchargez ce fichier et ouvrez-le dans un navigateur sur votre appareil pour le connecter.')+'</p>';
 if(!linkState||linkState.revoked){
  return title+(linkState?.revoked?'<p>'+t('This file was disconnected. Your reading is still saved here.','Ce fichier a été déconnecté. Votre lecture est conservée ici.')+'</p>':'')+
   '<p>'+t('Connect once to merge your bookmarks and last verse in each surah. Changes sync when you reconnect or reopen this file online.','Connectez ce fichier une fois pour synchroniser vos favoris et votre dernier verset par sourate au retour de la connexion ou à la prochaine ouverture en ligne.')+'</p>'+
   btn('pair',t('Connect to Notebook','Connecter au carnet'),'primary','sync')+
   '<small>'+t('Use a personal device. Anyone using this file in your browser can see and change your reading progress. Your other Notebook data stays private.','Utilisez un appareil personnel. Toute personne ouvrant ce fichier dans votre navigateur peut consulter et modifier votre lecture. Les autres données du carnet restent privées.')+'</small>'
 }
 if(linkState.pending){
  if(expiredLink())return title+'<p>'+t('This code has expired. Start again to get a new one.','Ce code a expiré. Demandez un nouveau code.')+'</p>'+btn('pair',t('New code','Nouveau code'))+cancel;
  const code=String(parseInt(linkState.hash.slice(0,6),16)%1000000).padStart(6,'0');
  const href='__NOUR_HOME__/#nour-file='+linkState.hash+'.'+linkState.until;
  return title+'<p>'+t('Open Notebook, unlock TM Home and enter this file code. Return here after choosing Connect file.','Ouvrez le carnet, déverrouillez TM Home et saisissez le code ci-dessous. Choisissez « Connect file », puis revenez ici.')+'</p>'+
   '<div class="fileNumber" dir="ltr">'+code.slice(0,3)+' '+code.slice(3)+'</div>'+
   '<small>'+t('Valid for 10 minutes. Enter this code only in your own TM Home.','Valable 10 minutes. Saisissez ce code uniquement dans votre propre TM Home.')+'</small>'+
   '<a class="primary link-file" href="'+href+'" target="_blank" rel="noopener noreferrer">'+icon('book')+t('Open Notebook','Ouvrir le carnet')+'</a>'+
   '<div class="actions">'+btn('sync-file',t('Check connection','Vérifier'),'linebtn')+cancel+'</div>'
 }
 let info=!onlineFile()?t('Keep reading offline. Nour will sync automatically when you reconnect.','Vous pouvez lire hors ligne. Nour se synchronisera à la reconnexion.'):
  fileError?t('Sync is waiting for a connection. Nour will try again automatically.','La synchronisation est en attente. Nour réessaiera automatiquement.'):
  fileDirty?t('Your changes are saved here. Checking Notebook…','Modifications enregistrées ici. Vérification du carnet…'):
  t('Your bookmarks and last verse in each surah sync automatically.','Vos favoris et votre position dans chaque sourate se synchronisent automatiquement.');
 return title+'<p role="status">'+info+'</p>'+
  (linkState.lastSync?'<small>'+t('Last sync · ','Dernière synchronisation · ')+esc(new Date(linkState.lastSync).toLocaleString(fr()?'fr-FR':'en-US'))+'</small>':'')+
  '<div class="actions">'+btn('sync-file',t('Sync now','Synchroniser'),'linebtn','sync')+btn('unlink',t('Disconnect','Déconnecter'),'linebtn')+'</div>'
}
function fileStatus(){
 const pill=head.querySelector('.status');
 if(pill&&pill.querySelector('span')?.textContent!==fileLabel())pill.outerHTML=statusMarkup();
 if(sheet.open&&modal==='offline'){
  const area=$('notebook-sync');
  if(area){
   const html=linkMarkup();
   if(area.nourMarkup!==html){
    const focused=area.contains(document.activeElement)?document.activeElement.dataset.act:null;
    area.innerHTML=html;area.nourMarkup=html;
    if(focused)area.querySelector('[data-act="'+focused+'"]')?.focus({preventScroll:true})
   }
  }
 }
}
function writeLink(next){
 if(!put('notebook',next))return false;
 linkState=next;return true
}
const hex=xs=>Array.from(new Uint8Array(xs),n=>n.toString(16).padStart(2,'0')).join('');
async function pairFile(){
 if(fileLinking||fileDisconnecting||!onDevice||linkState?.token&&!expiredLink())return;
 if(!onlineFile()){showNotice(t('Go online once to connect this file.','Connectez-vous à Internet pour associer ce fichier.'));return}
 fileLinking=true;
 try{
  const token=hex(crypto.getRandomValues(new Uint8Array(32)));
  const hash=hex(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token)));
  if(!writeLink({token,hash,pending:true,until:Date.now()+600000})||linkedFile()?.token!==token)throw Error();
  fileError=false;fileDirty=true;fileRetry=4000;
  offline(true);planFile(9000)
 }catch{
  showNotice(t('Open the downloaded file in a regular browser with storage enabled.','Ouvrez le fichier dans un navigateur autorisant le stockage local.'))
 }finally{fileLinking=false}
}
function checkedFileReading(raw){
 if(!raw||typeof raw!=='object'||Object.keys(raw).length!==2)throw Error('Incomplete record');
 const clean=mergeState({},raw);
 for(const part of ['h','b']){
  const input=raw[part];
  if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).length!==Object.keys(clean[part]).length||
    Object.keys(clean[part]).some(k=>!same(input[k],clean[part][k])))throw Error('Invalid reading')
 }
 return clean
}
async function fileRequest(name,body){
 const response=await fetch(fileConfig.url+'/rest/v1/rpc/nour_device_'+name,{
  method:'POST',redirect:'error',cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',
  headers:{apikey:fileConfig.publishableKey,'Content-Type':'application/json'},body:JSON.stringify(body),
  signal:AbortSignal.timeout(18000)
 });
 const data=await response.json();
 if(!response.ok){
  if(data?.code==='42501')return null;
  throw Error('Unavailable')
 }
 if(data==null)throw Error('Incomplete');
 return data
}
function planFile(ms){
 clearTimeout(fileTimer);
 if(linkState?.token&&!fileDisconnecting&&onlineFile()&&!expiredLink())fileTimer=setTimeout(syncFile,ms)
}
function notifyFileEdit(){
 if(!linkState?.token)return;
 fileDirty=true;fileStatus();
 if(fileJob)again=true;
 planFile(linkState.pending?6500:800)
}
const sameFile=token=>linkState?.token===token&&linkedFile()?.token===token;
async function exchangeFile(token){
 // Do not offer any reading data before the account has confirmed this device.
 for(let i=0;i<2;i++){
  if(!sameFile(token)||fileDisconnecting)return;
  const pending=linkState.pending;
  const sent=pending?{h:{},b:{}}:mergeState(records,get('progress',{}));
  const answer=await fileRequest('sync',{p_token:token,p_reading:sent});
  if(!sameFile(token)||fileDisconnecting)return;
  fileError=false;fileRetry=4000;
  if(answer===null){
   if(!pending)writeLink({revoked:true});
   return
  }
  const remote=checkedFileReading(answer);
  const merged=mergeState(mergeState(records,get('progress',{})),remote);
  if(!same(records,merged)){
   records=merged;
   if(!put('progress',records))showNotice(t('Export a backup before closing.','Exportez une sauvegarde avant de fermer.'));
   updateRecords()
  }
  fileDirty=!same(merged,remote);
  if(!writeLink({token,hash:linkState.hash,pending:false,lastSync:Date.now()}))throw Error('Storage');
  if(pending)showNotice(t('Notebook connected','Carnet connecté'));
  if(!fileDirty)return
 }
}
async function syncFile(){
 clearTimeout(fileTimer);
 if(!linkState?.token||!onlineFile()||fileDisconnecting){fileStatus();return}
 if(fileJob){again=true;return fileJob}
 const token=linkState.token;
 fileJob=exchangeFile(token).catch(()=>{
  if(!sameFile(token))return;
  fileError=true;fileRetry=Math.min(60000,fileRetry*2)
 }).finally(()=>{
  fileJob=null;fileStatus();
  const ms=again?500:fileError?fileRetry:linkState?.pending?10000:fileDirty?1000:document.hidden?120000:45000;
  again=false;planFile(ms)
 });
 return fileJob
}
function confirmUnlink(){
 panel('disconnect',t('Disconnect this file?','Déconnecter ce fichier ?'),
  '<p>'+t('This stops sync for this file only. Saved reading stays here and in Notebook. Changes that have not synced will remain on this device.','Seule la synchronisation de ce fichier sera arrêtée. Les lectures déjà enregistrées sont conservées. Les modifications non synchronisées resteront sur cet appareil.')+'</p>'+
  btn('unlink-confirm',t('Disconnect this file','Déconnecter ce fichier'))+btn('offline',t('Cancel','Annuler'),'linebtn'))
}
async function unlinkFile(cancel=false){
 if(!linkState?.token||fileDisconnecting||cancel&&!linkState.pending)return;
 fileDisconnecting=true;clearTimeout(fileTimer);
 const token=linkState.token;
 try{
  if(fileJob)await fileJob;
  if(!sameFile(token))return;
  if(!cancel||onlineFile()){
   if(await fileRequest('remove',{p_token:token})!==true)throw Error('Disconnected');
  }
  if(!sameFile(token))return;
  if(!writeLink(null))throw Error('Storage');
  fileError=false;fileDirty=false;offline(true);
  showNotice(cancel?t('Connection canceled','Connexion annulée'):t('File disconnected','Fichier déconnecté'))
 }catch{
  showNotice(t('Reconnect to the internet and try again.','Reconnectez-vous à Internet et réessayez.'))
 }finally{fileDisconnecting=false;fileStatus();planFile(12000)}
}
function fileWake(){
 linkState=linkedFile();fileStatus();
 if(linkState?.token&&!document.hidden)void syncFile()
}
addEventListener('online',fileWake);
addEventListener('offline',()=>{clearTimeout(fileTimer);fileStatus()});
addEventListener('focus',fileWake);
addEventListener('pageshow',e=>{if(e.persisted)fileWake()});
addEventListener('storage',e=>{if(e.key==='nour-notebook'||e.key===null){linkState=linkedFile();fileStatus();planFile(45000)}});
document.addEventListener('visibilitychange',()=>{if(!document.hidden)fileWake()});
// @file route
const navState=()=>({view,term,tab,current,scroll:scrollY,maxResults});
function navigate(to,s,v,keep=false){
 if(!keep)try{history.replaceState({...navState(),from:history.state?.from},'');history.pushState({view:to,from:true},'',to==='read'?'#'+s+':'+v:to==='home'?location.href.split('#')[0]:'#'+to)}catch{}
 if(sheet.open)sheet.close();
 if(to==='read'){current=[s,v];if(!keep||!records.h[s])remember(s,v,true)}
 else if(to==='home'&&!keep){tab='s';term='';maxResults=30}
 view=to;draw();scrollTo(0,0);afterDraw()
}
function goBack(){if(history.state?.from)history.back();else navigate('home')}
if('scrollRestoration' in history)history.scrollRestoration='manual';
addEventListener('popstate',e=>{
 if(sheet.open)sheet.close();
 const o=e.state||{};
 if(o.view&&o.current){
   view=o.view;term=o.term;tab=o.tab;maxResults=o.maxResults;current=o.current;draw();
   if(view==='read')afterDraw();else scrollTo(0,o.scroll||0)
 }else startRoute()
});
function startRoute(){
 const ref=location.hash.slice(1).match(/^(\d{1,3}):(\d{1,3})$/);
 if(ref&&+ref[2]>0&&+ref[2]<=COUNTS[+ref[1]-1])navigate('read',+ref[1],+ref[2],true);
 else navigate(['#recent','#saved'].includes(location.hash)?location.hash.slice(1):'home',0,0,true)
}
// @file options
function offline(keep=false){
 panel('offline',t('Offline reading','Lecture hors ligne'),`<div class="block backup-note">
 <h3 class="row">${icon('check',21)}${t('All 114 surahs available','Les 114 sourates sont disponibles')}</h3>
 <p>${t('Read the Quran, both translations, Tajweed, word meanings, Al-Mukhtaṣar, Ma’arif al-Qur’an and Ibn Kathir without an internet connection.','Le Coran, les deux traductions, le tajwid, le mot à mot et les tafsirs Al-Mukhtaṣar, Ma’arif al-Qur’an et Ibn Kathir sont accessibles sans connexion.')}</p></div>
 ${audioEntry()}
 <div class="block" id="notebook-sync">${linkMarkup()}</div>

// @file link
 <div class="block"><a class="linkbtn" href="__NOUR_HOME__/#nour" rel="noopener noreferrer" target="_blank">${icon('book')}${t('Open Nour in Notebook','Ouvrir Nour dans le carnet')}</a>
 <small>${t('Opening Notebook requires internet. This file works offline even if TM Home is locked.','Le carnet nécessite Internet. Ce fichier reste accessible hors ligne même si TM Home est verrouillé.')}</small></div>`,keep);
// @file save
function saveLocal(){
 records=mergeState(records,get('progress',{}));
 if(!put('progress',records))showNotice(t('Storage unavailable. Export a backup before closing.','Stockage indisponible. Exportez une sauvegarde avant de quitter.'));
 notifyFileEdit();
}
// @file actions
 if(a==='pair'){await pairFile();return}
 if(a==='sync-file'){await syncFile();return}
 if(a==='unlink'){confirmUnlink();return}
 if(a==='cancel-pair'||a==='unlink-confirm'){await unlinkFile(a==='cancel-pair');return}
// @file boot
addEventListener('storage',e=>{if(e.key==='nour-progress'&&e.newValue){const d=mergeState(records,JSON.parse(e.newValue));if(!same(d,records)){records=d;updateRecords();if(linkState?.token)planFile(1800)}}});
document.addEventListener('visibilitychange',()=>{if(document.hidden)stopAuto()});
startRoute();
if(linkState?.token)void syncFile();
if(!put('prefs',pref))showNotice(t('Storage unavailable. Export a backup before closing.','Stockage indisponible. Exportez une sauvegarde avant de quitter.'));
