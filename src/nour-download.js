// The untouched verified book is the compiler input. This separate display
// copy can request a download over its existing private message channel.
function nourDownloadFrame(html){
 html=nourApplyEdits(html,nourAskEdits);
 html=html.replace('const port=event.ports[0],initial=event.data;',match=>match+
  "\nconst connectRecordings=target=>port.postMessage({op:'audio-connect'},[target]);");
 const start=html.indexOf('function offline(keep=false){');
 const backup=html.indexOf('<div class="block"><h3>${t(\'Reading backup\'',start);
 const action="if(a==='offline'){offline();return}";
 if(start<0||backup<0||!html.includes(action))return html;
 const menu=`function offline(keep=false){
 panel('offline',t('Offline reading','Lecture hors ligne'),\`<div class="block">
 <h3 class="row">\${icon('book')}\${t('Standalone reader','Lecteur autonome')}</h3>
 <p>\${t('Save all 114 surahs, three tafsirs, translations and study tools in one file. Open it without internet or a TM Home sign-in.','Enregistrez les 114 sourates, les trois tafsirs, les traductions et les outils d’étude dans un fichier à ouvrir sans Internet ni connexion à TM Home.')}</p>
 \${btn('download-nour',t('Download Nour-Quran.html','Télécharger Nour-Quran.html'),'primary','download')}
 <small>\${t('About 20 MB · Audio downloads separately.','Environ 20 Mo · Audio à télécharger séparément.')}</small></div>\${audioEntry()}`;
 return html.slice(0,start)+menu+html.slice(backup).replace(action,action+
  "\n if(a==='download-nour'){port.postMessage({op:'download-nour',lang:pref.lang});return}");
}

async function nourFileDigest(text){
 const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text));
 return Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('');
}
async function nourCompileFile(html,recipe,tafsir,prefs){
 if(recipe?.format!==1||recipe.edition!==nourRelease||!Array.isArray(recipe.changes)||
    !/^\d+\.\d+(?:\.\d+)?$/.test(recipe.version)||!recipe.changes.length)throw Error('edition');
 const {revision,...payload}=recipe;
 if(await nourFileDigest(JSON.stringify(payload))!==revision||
    await nourFileDigest(html)!==recipe.source)throw Error('edition');
 // Use only the site origin, never an account URL, query string or fragment.
 const origin=location.origin;
 if(!/^https:\/\/[a-z0-9.-]+(?::\d+)?$/i.test(origin))throw Error('origin');
 // Only the selected book and validated typography can enter a fresh file.
 // Settings previously saved by the file take precedence on this device.
 const book=['maarif','kathir'].includes(tafsir)?tafsir:'mukhtasar';
 function displaySizes(settings,compact){
  const sizes={};
  for(const [key,min] of Object.entries({arabic:23,latin:15,glossSize:compact?11:13,tafSize:15})){
   const value=settings?.[key];
   if(Number.isInteger(value)&&value>=min&&value<=100)sizes[key]=value;
  }
  const zoom=settings?.zoom;
  if(Number.isInteger(zoom)&&zoom>=75&&zoom<=200)sizes.zoom=zoom;
  return sizes;
 }
 const compact=prefs?.layout==='compact';
 const typography=displaySizes(prefs,compact);
 if(['madinah','amiri'].includes(prefs?.script))typography.script=prefs.script;
 if(compact){
  typography.layout='compact';
  typography.interlinear=prefs.interlinear!==false;
  if(prefs.mode==='flow')typography.mode='flow';
 }
 if(prefs?.otherLayout)typography.otherLayout=displaySizes(prefs.otherLayout,!compact);
 // A mismatched tab must never produce a partial offline edition.
 let pack='';
 if(recipe.changes.some(edit=>edit[2]==='__NOUR_MORPH_DATA__')){
  pack=nourAskEdits.find(([a,b])=>a==='let activeWord=null;'&&a===b)?.[2];
  if(!pack||await nourFileDigest(pack)!==recipe.wordPackHash)throw Error('edition');
 }
 const file=nourApplyEdits(html,recipe.changes,
    insert=>insert==='__NOUR_MORPH_DATA__'?pack:insert.replaceAll('__NOUR_HOME__',origin).replaceAll('__NOUR_REVISION__',revision.slice(0,8))
     .replaceAll('__NOUR_TAFSIR__',book).replace('/*nourFontDefaults*/{}',JSON.stringify(typography)));
 if(!file.includes('function pairFile()')||!file.includes('startRoute();')||
    /receiveNour\(|port\.postMessage\(|__NOUR_|__FILE_CONFIG__/.test(file))throw Error('edition');
 return file.trimEnd()+'\n<!--nour-complete-'+revision.slice(0,16)+'-->\n';
}

function nourApplyEdits(html,changes,resolve=text=>text){
 const chunks=[];
 let offset=0;
 for(const [start,end,insert] of changes){
  const at=html.indexOf(start,offset);
  const next=end===null?at+start.length:html.indexOf(end,at);
  if(at<offset||next<at||!start||typeof insert!=='string')throw Error('edition');
  chunks.push(html.slice(offset,at),resolve(insert));
  offset=next;
 }
 chunks.push(html.slice(offset));
 return chunks.join('');
}

async function nourLatestFile(html,signal,tafsir,prefs){
 if(navigator.onLine===false)throw Error('offline');
 // This path is intentionally outside the service worker cache list.
 const id=Date.now()+'-'+crypto.getRandomValues(new Uint32Array(1))[0];
 const response=await fetch('/nour/standalone.json?check='+id,{
  cache:'no-store',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',signal
 });
 if(!response.ok||!response.headers.get('content-type')?.includes('application/json'))throw Error('network');
 const raw=await response.text();
 if(!raw.length||raw.length>350000||signal.aborted)throw Error('network');
 const recipe=JSON.parse(raw);
 const file=await nourCompileFile(html,recipe,tafsir,prefs);
 if(signal.aborted)throw Error('network');
 return {blob:new Blob([file],{type:'text/html;charset=utf-8'}),version:recipe.version,build:recipe.revision.slice(0,8)};
}

function nourDownloader(html,active,preferred=()=>undefined){
 let current;
 function close(){
  const task=current;
  if(!task)return;
  current=null;
  task.abort.abort();
  clearTimeout(task.timeout);
  clearTimeout(task.expire);
  task.dialog.close();task.dialog.remove();
  // Give the OS download manager time to take ownership after a tap.
  if(task.url)setTimeout(()=>URL.revokeObjectURL(task.url),10000);
 }
 async function start(lang){
  if(!active()||current)return;
  const t=(en,fr)=>lang==='fr'?fr:en;
  const dialog=document.createElement('dialog');
  dialog.className='nourDownload';dialog.setAttribute('data-hosted','');
  dialog.setAttribute('aria-labelledby','nourDownloadTitle');
  dialog.innerHTML='<div class="nourPane"><div class="nourTitle"><h2 id="nourDownloadTitle">Nour-Quran.html</h2>'+
   '<button class="nourDismiss" type="button" aria-label="'+t('Close','Fermer')+'">×</button></div>'+
   '<p role="status"></p><div class="nourDownloadAction"></div></div>';
  const status=dialog.querySelector('p'),area=dialog.querySelector('.nourDownloadAction');
  const task=current={dialog,abort:new AbortController()};
  dialog.querySelector('button').onclick=close;
  dialog.onclose=()=>{if(current===task)close()};
  document.body.append(dialog);
  dialog.showModal();
  function valid(){return current===task&&dialog.open&&active()}
  function retry(){
   const button=document.createElement('button');
   button.type='button';button.className='nourMain';button.textContent=t('Try again','Réessayer');
   button.onclick=()=>{if(valid()){close();void start(lang)}};
   area.replaceChildren(button);
  }
  status.textContent=t('Checking the latest version and preparing all 114 surahs…','Vérification de la dernière version et préparation des 114 sourates…');
  area.innerHTML='<progress aria-label="'+t('Preparing file','Préparation du fichier')+'"></progress>';
  task.timeout=setTimeout(()=>task.abort.abort(),25000);
  try{
   const prefs=preferred();
   const {blob,version,build}=await nourLatestFile(html,task.abort.signal,prefs?.tafsir,prefs);
   if(!valid())return;
   const size=(blob.size/1e6).toFixed(1);
   const info=document.createElement('small');
   info.textContent='Nour '+version+' · '+build+' · '+t(size+' MB',size.replace('.',',')+' Mo');
   const link=document.createElement('a');
   link.className='nourMain';link.download='Nour-Quran.html';
   link.textContent=t('Save Nour-Quran.html','Enregistrer Nour-Quran.html');
   link.href=task.url=URL.createObjectURL(blob);
   area.replaceChildren(link,info);
   // Some mobile browsers require a fresh, direct tap after an async check.
   // The fallback is short-lived and can be used only once.
   const until=Date.now()+30000;
   function expire(){
    if(!valid())return;
    URL.revokeObjectURL(task.url);task.url=null;
    status.textContent=t('Check Downloads for Nour-Quran.html. To download again, check for the latest version.','Consultez Téléchargements. Pour télécharger à nouveau, vérifiez la dernière version.');
    retry();
   }
   link.onclick=e=>{
    if(!valid()||Date.now()>=until){e.preventDefault();return}
    if(e.isTrusted)setTimeout(()=>{if(valid())close()},200);
   };
   task.expire=setTimeout(expire,30000);
   if(document.hidden||navigator.userActivation?.isActive===false){
    status.textContent=t('The latest file is ready. Tap Save to keep it in Downloads.','La dernière version est prête. Appuyez sur Enregistrer pour la conserver dans Téléchargements.');
   }else{
    status.textContent=t('Check Downloads for Nour-Quran.html. If the download didn’t start, tap Save below.','Consultez Téléchargements. Si le téléchargement ne démarre pas, appuyez sur Enregistrer.');
    link.click();
   }
  }catch(error){
   if(!valid())return;
   if(error.message==='edition'){
    status.textContent=t('A newer reader is required. Refresh Nour in Notebook, then download again.','Actualisez Nour dans le carnet, puis relancez le téléchargement.');
    area.replaceChildren();
   }else{
    status.textContent=t('Couldn’t check the latest version. Connect to the internet and try again. Your existing copy still works offline.','Impossible de vérifier la dernière version. Reconnectez-vous et réessayez. Votre copie reste disponible hors ligne.');
    retry();
   }
  }finally{
   clearTimeout(task.timeout);
   if(current===task&&!valid())close();
  }
 }
 return {start,close};
}
