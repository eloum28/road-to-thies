// Full-surah MP3s use their own store and never enter a reading or sync record.
// Both bars stay in one wrapping row, outside the replaceable chapter content.
const readingControls=document.createElement('div');
readingControls.id='readingControls';
document.body.append(readingControls);
if(typeof ResizeObserver==='function'){
 new ResizeObserver(([entry])=>{
  document.documentElement.style.setProperty('--controls-height',Math.ceil(entry.contentRect.height)+'px')
 }).observe(readingControls)
}
function setScrollSpeed(value){
 const slider=$('scrollSpeed');
 pref.speed=Number.isInteger(value)?Math.max(6,Math.min(102,value)):24;
 slider.value=String(pref.speed);
 slider.setAttribute('aria-valuetext',pref.speed+t(' pixels per second',' pixels par seconde'));
 $('pace').textContent=pref.speed+' px/s'
}
function mountScrollSpeed(){
 readingControls.insertAdjacentHTML('afterbegin',`<div id="auto" class="auto row">
  ${tool('slower','minus',t('Slower','Ralentir'))}
  <div class="rc-position">
   <label for="scrollSpeed" class="rc-heading"><strong>${t('Auto-scroll','Défilement')}</strong><span id="pace"></span></label>
   <input type="range" id="scrollSpeed" min="6" max="102" step="1"
    aria-label="${t('Auto-scroll speed','Vitesse de défilement')}">
  </div>
  ${tool('faster','plus',t('Faster','Accélérer'))}
  ${tool('stop','pause',t('Pause auto-scroll','Suspendre le défilement'))}
 </div>`);
 const slider=$('scrollSpeed');
 setScrollSpeed(pref.speed);
 // The animation reads pref.speed every frame. Persist just the final choice.
 slider.oninput=()=>setScrollSpeed(slider.valueAsNumber);
 slider.onchange=()=>put('prefs',pref);
 slider.onkeydown=e=>{if(e.key!=='Escape')e.stopPropagation()};
 slider.addEventListener('touchmove',event=>event.stopPropagation(),{passive:true})
}
paths.headphones='M3 15v-3a9 9 0 0 1 18 0v3M3 14a2 2 0 0 1 2-2h2a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1H5a2 2 0 0 1-2-2ZM21 14a2 2 0 0 0-2-2h-2a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2a2 2 0 0 0 2-2Z';
paths.reciterPlay='M6 4v16l14-8Z';
const reciterTitle=()=>t('Reciter Library','Bibliothèque de récitateurs');
function reciterButton(){
 return `<button class="tool reciter-launch" data-act="rangeAudio" aria-haspopup="dialog" aria-label="${t('Audio','Audio')}" title="${t('Audio','Audio')}">${icon('headphones',21)}<span>${t('Audio','Audio')}</span></button>`
}
let reciterUI,reciterTicket=0;
const reciterPending=new Map();
function receiveReciter({ticket,result,error}){
 const pending=reciterPending.get(ticket);
 if(!pending)return;
 reciterPending.delete(ticket);
 error?pending.reject(Error(error)):pending.resolve(result)
}
function reciterCall(action,values={}){
 return new Promise((resolve,reject)=>{
  const ticket=++reciterTicket;
  reciterPending.set(ticket,{resolve,reject});
  try{audioSend('reciter',{action,ticket,...values})}
  catch(e){reciterPending.delete(ticket);reject(Error('storage'))}
 })
}
function planReciter(files,stored){
 const tracks=new Map();
 let duplicates=0,ignored=0,size=0;
 for(const file of files){
  const name=file.name.normalize('NFKC').replace(/[\u200e\u200f\u061c]/g,'').trim()
   .replace(/[٠-٩]/g,c=>c.charCodeAt(0)-1632).replace(/[۰-۹]/g,c=>c.charCodeAt(0)-1776);
  const n=Number(name.match(/^(\d{1,3})(?!\d)/)?.[1]);
  if(!/\.mp3$/i.test(name)||!file.size||!(n>=1&&n<=114)){ignored++;continue}
  if(stored.has(n)||tracks.has(n)){duplicates++;continue}
  tracks.set(n,file);size+=file.size
 }
 return {tracks:[...tracks].sort((a,b)=>a[0]-b[0]),duplicates,ignored,size}
}
function openReciter(s){
 rangeUI?.stop();
 stopAuto();voicePlayer?.stop();activeWord?.stopVoice();
 reciterUI??=makeReciter();
 reciterUI.open(s)
}
function pauseReciter(){rangeUI?.pause();reciterUI?.pause()}
function makeReciter(){
 const d=document.createElement('dialog'),dock=document.createElement('div');
 d.id='reciterPanel';d.setAttribute('aria-labelledby','reciterTitle');
 dock.id='reciterDock';dock.className='rc-dock';dock.hidden=true;
 let selected=1,loaded=0,source='',loadId=0,displayName='',busy=false,stopRequested=false;
 let activeId='',defaultId='',reciters=[],changing=false,editing='';
 let saved=new Map(),pending,removing,playingSince=0,docked=false,ready=false;
 let trackMarks,trackTimings,followed=0;
 const el=id=>d.querySelector('#reciter'+id);
 const player=document.createElement('audio');
 player.id='reciterPlayer';player.controls=true;player.preload='metadata';
 player.setAttribute('controlslist','nodownload');
 let seek,times,preview=null;
 function template(){
  dock.setAttribute('role','group');dock.setAttribute('aria-label',reciterTitle());
  const close=t('Close','Fermer');
  d.innerHTML=`<div class="title row split"><h2 id="reciterTitle">${icon('headphones',23)}${reciterTitle()}</h2>
   <button type="button" class="tool" id="reciterClose" aria-label="${close}">${icon('x')}</button></div>
   <div class="rc-body">
   <section id="reciterShelf">
    <div class="row split">
     <label for="reciterLibrary">${t('Reciter','Récitateur')}</label>
     <button type="button" id="reciterAdd">${icon('plus',16)}${t('Add reciter','Ajouter')}</button>
    </div>
    <div class="rc-select"><select id="reciterLibrary" disabled></select>${icon('down',18)}</div>
    <div class="row split rc-actions">
     <button id="reciterDefault" type="button"></button>
     <button id="reciterRename" type="button">${t('Rename','Renommer')}</button>
    </div>
    <div id="reciterEditor" hidden>
     <label for="reciterNewName">${t('Reciter name','Nom du récitateur')}</label>
     <input id="reciterNewName" type="text" dir="auto" required maxlength="60" autocomplete="off">
     <p id="reciterNameError" role="alert"></p>
     <div class="rc-buttons">
      <button id="reciterDismiss" type="button">${t('Cancel','Annuler')}</button>
      <button id="reciterCreate" type="button" class="rc-main"></button>
     </div>
    </div>
   </section>
   <section class="rc-card">
    <div class="row split"><label for="reciterSurah">${sr()}</label><small id="reciterCount"></small></div>
    <div class="rc-select"><select id="reciterSurah"></select>${icon('down',18)}</div>
    <div id="reciterSound"></div><p id="reciterEmpty"></p>
    <div class="row split" id="reciterTools" hidden>
     <label><input type="checkbox" id="reciterNext">${t('Play next surah','Enchaîner les sourates')}</label>
     <button type="button" id="reciterRemove">${t('Remove','Retirer')}</button></div>
   </section>
   <div id="reciterPrompt" hidden><p></p><div class="rc-buttons">
    <button type="button" id="reciterCancel">${t('Cancel','Annuler')}</button>
    <button type="button" id="reciterConfirm">${t('Remove','Retirer')}</button></div></div>
   <div id="reciterStatus" role="status"></div>
   <div id="reciterReview" hidden><progress></progress><div id="reciterSummary"></div>
    <div class="rc-buttons"><button type="button" id="reciterStop">${t('Cancel','Annuler')}</button>
    <button type="button" id="reciterImport" class="rc-main">${t('Import','Importer')}</button></div></div>
   <section id="reciterPicker">
    <h3 id="reciterDestination"></h3>
    <p>${t('Select numbered MP3s (001–114) for this reciter. Existing recordings are kept.','Choisissez les MP3 numérotés (001–114) de ce récitateur. Les enregistrements existants sont conservés.')}</p>
    <input type="file" id="reciterFiles" multiple accept=".mp3,audio/mpeg" hidden>
    <input type="file" id="reciterFolder" multiple webkitdirectory hidden>
    <div class="rc-buttons">
     <button type="button" class="rc-main" id="reciterChoose">${icon('plus',17)}${t('Choose MP3s','Choisir des MP3')}</button>
     <button type="button" id="reciterDirectory">${t('Choose folder','Choisir un dossier')}</button>
    </div>
   </section>
   <small>${t('Audio and listening positions stay in this browser on this device. Anyone using this browser profile can play them. Keep your original files.','Les enregistrements et les positions d’écoute restent dans ce navigateur sur cet appareil. Toute personne utilisant ce profil peut les écouter. Gardez les fichiers originaux.')}</small>
   <button id="reciterClear" type="button" hidden>${t('Remove this reciter’s MP3s','Retirer les MP3 de ce récitateur')}</button>
   </div>`;
  el('Sound').append(player);
  el('Close').onclick=()=>d.close();
  el('Surah').onchange=()=>{hidePrompt();status('');void choose(+el('Surah').value)};
  el('Library').onchange=()=>void changeLibrary('switch',el('Library').value);
  el('Add').onclick=()=>editName('create');
  el('Rename').onclick=()=>editName('name');
  el('Dismiss').onclick=()=>editName('');
  // The Notebook frame does not allow form submission.
  el('Create').onclick=()=>{
   const name=el('NewName').value.trim();
   if(!name){failure(Error('invalid'));el('NewName').focus();return}
   if(editing)void changeLibrary(editing,name)
  };
  el('NewName').onkeydown=e=>{
   if(e.key==='Enter'&&!e.isComposing){e.preventDefault();el('Create').click()}
  };
  el('Default').onclick=()=>void changeLibrary('default');
  el('Choose').onclick=()=>el('Files').click();
  if(!('webkitdirectory' in el('Folder')))el('Directory').hidden=true;
  el('Directory').onclick=()=>el('Folder').click();
  for(const key of ['Files','Folder'])el(key).onchange=e=>review(e.target);
  el('Stop').onclick=()=>{if(busy)stopRequested=true;else endReview()};
  el('Import').onclick=()=>void addFiles();
  el('Remove').onclick=()=>ask(selected);
  el('Clear').onclick=()=>ask(0);
  el('Cancel').onclick=hidePrompt;
  el('Confirm').onclick=()=>void remove();
  dock.innerHTML=`<button type="button" class="rc-control"></button>
   <div class="rc-position">
    <div class="rc-heading">
     <button type="button" class="rc-track" aria-haspopup="dialog"><strong></strong><small></small></button>
     <label for="reciterSeek" class="rc-time" dir="ltr"></label>
    </div>
    <input id="reciterSeek" type="range" min="0" max="1" step="any" value="0" disabled
     aria-label="${t('Playback position','Position de lecture audio')}">
   </div>
   <button type="button" class="tool" aria-label="${t('Stop listening','Arrêter la lecture')}">${icon('x')}</button>`;
  seek=dock.querySelector('#reciterSeek');times=dock.querySelector('.rc-time');
  // Preview the requested time while dragging. Seek only once on release so
  // that long recordings keep playing smoothly as the thumb moves.
  seek.oninput=()=>{preview=seek.valueAsNumber;paintTime()};
  seek.onchange=seek.onblur=commitSeek;
  seek.onpointercancel=()=>{preview=null;paintTime()};
  seek.onkeydown=e=>{
   if(e.key==='Escape')return;
   e.stopPropagation();
   const delta={ArrowLeft:-5,ArrowDown:-5,ArrowRight:5,ArrowUp:5,PageDown:-30,PageUp:30}[e.key];
   if(!delta&&e.key!=='Home'&&e.key!=='End')return;
   e.preventDefault();
   preview=e.key==='Home'?0:e.key==='End'?player.duration:player.currentTime+delta;
   commitSeek()
  };
  dock.querySelector('.rc-control').onclick=()=>player.paused?start():player.pause();
  dock.querySelector('.rc-track').onclick=()=>openReciter(loaded);
  dock.querySelector('.tool').onclick=()=>{player.pause();docked=false;endAudioFollow(player);showDock()}
 }
 function status(text){el('Status').textContent=text}
 function failure(error){
  const text=error.message==='duplicate'?t('That name is already in your library. Choose another name.','Ce nom existe déjà. Choisissez-en un autre.'):
   error.message==='invalid'?t('Enter a reciter name.','Saisissez un nom de récitateur.'):
   error.message==='space'?t('Storage full. Free space and select the files again.','Espace insuffisant. Libérez de la place et resélectionnez les fichiers.'):
   error.message==='missing'?t('This track is missing. Import it again.','Ce fichier est introuvable. Importez-le à nouveau.'):
   t('Cannot access local audio. Try the installed Nour reader in a regular browser window.','Stockage inaccessible. Essayez le lecteur Nour installé dans une fenêtre de navigation normale.');
  if(editing&&d.open)el('NameError').textContent=text;
  else status(text);
  if(!d.open)showNotice(text)
 }
 function clock(sec){
  const n=Math.max(0,Math.floor(sec||0));
  return [Math.floor(n/3600)||null,Math.floor(n/60)%60,n%60].filter(x=>x!==null).map((x,i)=>i?String(x).padStart(2,'0'):x).join(':')
 }
 function paintTime(){
  if(dock.hidden)return;
  const duration=player.duration,valid=ready&&Number.isFinite(duration)&&duration>0;
  seek.disabled=!valid;
  if(!valid){times.textContent='–:–– / –:––';return}
  const time=preview??player.currentTime;
  if(seek.max!==String(duration))seek.max=String(duration);
  if(preview===null)seek.value=String(time);
  const text=clock(time)+' / '+clock(duration);
  if(times.textContent!==text){
   times.textContent=text;
   seek.setAttribute('aria-valuetext',clock(time)+t(' of ',' sur ')+clock(duration))
  }
 }
 function commitSeek(){
  if(preview===null)return;
  const position=preview;preview=null;
  if(loaded&&ready&&Number.isFinite(player.duration)){
   player.currentTime=Math.max(0,Math.min(position,player.duration));
   rememberTime()
  }
  paintTime()
 }
 function showDock(){
  dock.hidden=!loaded||!docked||d.open;
  if(dock.hidden)return;
  const toggle=dock.querySelector('.rc-control');
  toggle.setAttribute('aria-label',player.paused?t('Play','Écouter'):t('Pause','Pause'));
  toggle.innerHTML=icon(player.paused?'reciterPlay':'pause',19);
  followTrack();
  dock.querySelector('small').textContent=displayName||reciterTitle();
  paintTime()
 }
 function followTrack(){
  if(!loaded||!ready||dock.hidden||player.seeking)return;
  const point=audioPoint([loaded,1,COUNTS[loaded-1]],player.currentTime,trackMarks,trackTimings);
  const {v,exact}=point;
  const label=M[loaded-1].name+(exact?' '+loaded+':'+v:'');
  const title=dock.querySelector('strong');
  if(title.textContent!==label)title.textContent=label;
  if(v!==followed&&followAyah(loaded,v))followed=v;
  markRecitation(player,loaded,point);
  if(v===followed&&preview===null)followPassage(player,loaded,point,player.duration)
 }
 function options(){
  const select=el('Surah');
  select.replaceChildren(...M.map(({name},i)=>new Option((i+1)+'. '+name+(saved.has(i+1)?'  ✓':''),String(i+1))));
  select.value=String(selected);
  el('Count').textContent=saved.size+'/114 '+t('saved offline','hors ligne');
  el('Clear').hidden=!saved.size||!!pending;
  el('Remove').hidden=!saved.has(selected)||!!pending;
  el('Tools').hidden=!saved.has(selected);
  el('Empty').textContent=!activeId||saved.has(selected)?'':t('No recording for this surah by ','Aucun enregistrement de cette sourate par ')+displayName+'.';
  libraryControls()
 }
 function libraryControls(){
  const locked=changing||!!editing||busy||!!pending||!activeId;
  for(const key of ['Library','Add','Rename','Choose','Directory','Remove','Clear'])el(key).disabled=locked;
  el('Surah').disabled=changing||!activeId;
  el('Create').disabled=el('Dismiss').disabled=el('NewName').disabled=changing;
  el('Default').disabled=locked||activeId===defaultId
 }
 function renderLibrary(){
  const label=t('Default','Par défaut'),isDefault=activeId===defaultId;
  el('Library').replaceChildren(...reciters.map(({name,id,count})=>{
   const detail=id===defaultId?label:count+'/114';
   return new Option(id===activeId?name:name+'  · '+detail,id)
  }));
  el('Library').value=activeId;
  el('Default').textContent=isDefault?'✓ '+label:t('Set as default','Définir par défaut');
  el('Default').classList.toggle('rc-current',isDefault);
  el('Destination').textContent=t('Add MP3s for ','Ajouter des MP3 pour ')+displayName;
  options();showDock()
 }
 function editName(mode){
  hidePrompt();status('');editing=mode;
  el('NameError').textContent='';
  el('Editor').hidden=!mode;
  el('NewName').value=mode==='name'?displayName:'';
  el('Create').textContent=mode==='name'?t('Save','Enregistrer'):t('Add reciter','Ajouter');
  libraryControls();
  if(mode)el('NewName').focus()
 }
 // The selection is temporary. Each fresh reader starts with the saved default.
 // Fetch the new track list before releasing the old source. Position writes
 // from release() still belong to the old reciter, even for the same surah.
 async function changeLibrary(action,value){
  if(changing||busy||pending)return;
  changing=true;hidePrompt();libraryControls();
  status(action==='open'?t('Checking this device…','Vérification du stockage…'):'');
  try{
   let target=activeId;
   if(action==='switch')target=value;
   if(action==='create'||action==='name'){
    const result=await reciterCall(action,{id:activeId,name:value});
    if(action==='create')target=result.id;
    editName('')
   }
   if(action==='default'){
    await reciterCall('default',{id:activeId});
    await verseCall('prefer',0,0,{voice:null})
   }
   const library=await reciterCall('library');
   target=target||library.defaultId;
   const {tracks,name}=await reciterCall('list',{id:target});
   const resume=action==='switch'&&!player.paused;
   if(activeId!==target)release();
   activeId=target;displayName=name;
   const remote=await verseCall('catalog').catch(()=>null);
   reciters=library.reciters;defaultId=remote?.preferred||library.defaultId;
   saved=new Map(tracks.map(item=>[item.s,item]));
   renderLibrary();status('');
   await choose(selected,false,resume);
   if(action==='default')status(t('Default reciter on this device · ','Récitateur par défaut sur cet appareil · ')+displayName)
  }catch(e){
   el('Library').value=activeId;failure(e)
  }finally{changing=false;libraryControls()}
 }
 function rememberTime(reset=false){
  if(!loaded||!ready||!Number.isFinite(player.currentTime))return;
  const s=loaded,seconds=(reset||player.ended)?0:player.currentTime;
  playingSince=Date.now();
  void reciterCall('position',{id:activeId,s,seconds}).catch(failure)
 }
 function release(){
  ++loadId;preview=null;followed=0;
  endAudioFollow(player);
  player.pause();rememberTime();ready=false;loaded=0;docked=false;
  player.removeAttribute('src');player.load();
  if(source)URL.revokeObjectURL(source);
  source='';player.hidden=true;showDock()
 }
 async function choose(s,advance=false,resume=false){
  selected=s;options();
  if(loaded===s&&saved.has(s))return;
  release();
  if(!saved.has(s))return;
  const id=loadId;
  try{
   const {blob,seconds,marks}=await reciterCall('load',{id:activeId,s});
   if(id!==loadId)return;
   source=URL.createObjectURL(blob);loaded=s;
   player.setAttribute('aria-label',displayName+' · '+M[s-1].name);
   player.onloadedmetadata=()=>{
    if(loadId!==id||player.currentSrc!==source)return;
    trackMarks=marks;trackTimings=faqihMarks(displayName,s,player.duration);
    if(!advance&&seconds>0&&seconds<player.duration)player.currentTime=seconds;
    ready=true;playingSince=Date.now();paintTime();
    if(advance||resume)start()
   };
   player.src=source;player.hidden=false;
  }catch(e){if(id===loadId)failure(e)}
 }
 function start(){
  player.play().catch(error=>{
   if(error.name==='AbortError'||player.error)return;
   docked=true;showDock();
   const msg=t('Tap Play to listen.','Appuyez sur Lecture.');
   if(d.open)status(msg);else showNotice(msg)
  })
 }
 player.onplay=()=>{voicePlayer?.stop();activeWord?.stopVoice();docked=true;followed=0;showDock()};
 player.onpause=()=>{if(player.paused){rememberTime();showDock()}};
 player.onseeked=()=>{rememberTime();followed=0;showDock()};
 player.ondurationchange=paintTime;
 player.ontimeupdate=()=>{
  if(!player.paused&&Date.now()-playingSince>4000)rememberTime();
  paintTime();followTrack()
 };
 player.onended=()=>{
  rememberTime(true);docked=false;endAudioFollow(player);showDock();
  if(!busy&&!changing&&el('Next').checked&&saved.has(loaded+1))void choose(loaded+1,true)
 };
 player.onerror=()=>{
  if(!source)return;
  docked=false;endAudioFollow(player);showDock();
  const msg=t('This recording could not play. Check the MP3 and import it again.','Lecture impossible. Vérifiez le MP3 et importez-le à nouveau.');
  if(d.open)status(msg);else showNotice(msg)
 };
 addEventListener('pagehide',()=>rememberTime());
 document.addEventListener('visibilitychange',()=>{if(document.hidden)rememberTime()});
 function hidePrompt(){removing=null;el('Prompt').hidden=true}
 function ask(s){
  removing=s;
  el('Prompt').hidden=false;
  el('Prompt').querySelector('p').textContent=s?t('Remove the local copy of ','Retirer la copie locale de ')+M[s-1].name+' · '+displayName+' ?':
   t('Remove all local MP3s and listening positions for ','Retirer les MP3 locaux et les positions d’écoute de ')+displayName+
   t('? Other reciters and original files will be kept.',' ? Les autres récitateurs et les fichiers d’origine seront conservés.');
  el('Cancel').focus()
 }
 async function remove(){
  const s=removing;
  if(removing==null||busy||changing||pending||!activeId)return;
  hidePrompt();changing=true;libraryControls();
  if(!s||s===loaded)release();
  try{
   await reciterCall('remove',{id:activeId,s});
   if(s)saved.delete(s);else saved.clear();
   options();
   status(t('Removed from this browser.','Copie locale supprimée.'))
  }catch(e){failure(e)}finally{changing=false;libraryControls()}
 }
 function review(input){
  if(busy||changing||editing||!activeId||pending||!input.files.length)return;
  hidePrompt();status('');
  pending=planReciter(input.files,saved);input.value='';
  const {tracks,duplicates,ignored,size}=pending;
  const amount=(size/1e6).toLocaleString(fr()?'fr':'en',{maximumFractionDigits:2});
  let summary=t('New surahs','Nouvelles sourates')+' · '+tracks.length+' ('+amount+t(' MB',' Mo')+')';
  if(duplicates)summary+=' · '+t('Duplicates skipped','Doublons ignorés')+' '+duplicates;
  if(ignored)summary+=' · '+t('Unrecognized','Non reconnus')+' '+ignored;
  if(!tracks.length){
   pending=null;status(summary+' '+t('For another voice, choose Add reciter first.','Pour une autre voix, choisissez d’abord Ajouter.'));return
  }
  el('Summary').textContent=displayName+' · '+summary;
  const list=document.createElement('small');
  list.textContent=tracks.map(([s])=>s+'. '+M[s-1].name).join(' · ');
  el('Summary').append(list);
  el('Review').hidden=false;el('Picker').hidden=true;
  el('Review').querySelector('progress').hidden=true;
  options();el('Import').focus()
 }
 function endReview(){
  pending=null;busy=false;
  el('Review').hidden=true;el('Picker').hidden=false;
  el('Stop').textContent=t('Cancel','Annuler');el('Import').disabled=false;
  options()
 }
 // Probe duration before saving. Never upload a recording or decode an entire surah in memory.
 function readable(blob){
  return new Promise(resolve=>{
   const a=new Audio(),url=URL.createObjectURL(blob);
   const timer=setTimeout(()=>finish(false),30000);
   function finish(ok){
    clearTimeout(timer);a.onerror=a.onloadedmetadata=null;
    a.removeAttribute('src');a.load();URL.revokeObjectURL(url);resolve(ok)
   }
   a.onerror=()=>finish(false);
   a.onloadedmetadata=()=>finish(Number.isFinite(a.duration)&&a.duration>0);
   a.preload='metadata';a.src=url
  })
 }
 async function addFiles(){
  if(!pending||busy)return;
  busy=true;stopRequested=false;
  const progress=el('Review').querySelector('progress'),items=pending.tracks,id=activeId;
  el('Import').disabled=true;el('Stop').textContent=t('Stop import','Arrêter');
  progress.hidden=false;progress.max=items.length;progress.value=0;
  const added=[],failed=[];
  let error;
  try{
   const {tracks}=await reciterCall('list',{id});
   const already=new Set(tracks.map(track=>track.s));
   for(const [s,file] of items){
    if(stopRequested)break;
    status(t('Importing ','Importation de ')+M[s-1].name+' · '+(progress.value+1)+'/'+items.length);
    if(!already.has(s)){
     const blob=file.slice(0,file.size,'audio/mpeg');
     if(!await readable(blob))failed.push(s);
     else if(!stopRequested){
      try{await reciterCall('save',{id,s,blob})}
      catch(e){if(e.message==='duplicate'){progress.value++;continue}throw e}
      added.push(s);
      saved.set(s,{s,size:blob.size,seconds:0})
     }
    }
    progress.value++;
   }
  }catch(e){error=e}
  endReview();
  if(!saved.has(selected)&&added.length)selected=added[0];
  await choose(selected);
  if(error){failure(error);return}
  const message=(stopRequested?t('Stopped. ','Arrêté. '):'')+t('Saved offline','Hors ligne')+' · '+added.length+
    (failed.length?' · '+t('Could not play MP3s ','MP3 illisibles ')+failed.join(', '):'');
  status(message);if(!d.open)showNotice(message)
 }
 let language;
 function open(s){
  if(d.open)return;
  if(!language||language!==pref.lang&&!busy&&!pending&&!changing){
   const next=el('Next')?.checked;
   template();language=pref.lang;el('Next').checked=!!next;
  }
  d.showModal();d.scrollTop=0;showDock();
  if(busy||pending||changing)return;
  editName('');
  selected=s||loaded||recent(records)[0]?.[0]||1;
  options();void changeLibrary('open')
 }
 d.onkeydown=e=>e.stopPropagation();
 d.onclose=()=>{if(!busy&&pending)endReview();showDock()};
 dock.addEventListener('touchmove',event=>event.stopPropagation(),{passive:true});
 document.body.append(d);readingControls.append(dock);
 return {open,pause:()=>player.pause(),stop:release,current:()=>activeId}
}
