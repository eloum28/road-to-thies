let rangeUI;
function openRange(){
 rangeUI??=makeRangePanel();
 rangeUI.open(current[0])
}
function makeRangePanel(){
 const panel=document.createElement('dialog');
 panel.id='rangePanel';panel.setAttribute('aria-labelledby','rangeTitle');
 document.body.append(panel);
 const get=id=>panel.querySelector('#range'+id);
 const label=([s,v])=>M[s-1].name+' '+s+':'+v;
 let config,previous,picker,preferred,passage,list=[],tracks=[],screen='',generation=0,downloading=false,recording,problem,hiddenTip=false;
 const player=makeRangePlayer(options=>open(options.start[0],options),(reason,item)=>{
  showNotice(message(reason));
  if(!panel.open)open(item[0],previous,reason)
 });
 const chosen=()=>list.find(r=>r.id===config.id);
 const other=()=>!!chosen().source;
 const selection=()=>audioPassage(config.start,config.end,!chosen().full);
 const message=reason=>reason==='timing'?t('This MP3 needs ayah timings. Add them in Advanced Settings or choose Husary.','Ajoutez des repères dans les paramètres avancés ou choisissez Husary.'):
  reason==='missing'?t('Recording unavailable. Check Advanced Settings.','Enregistrement indisponible. Vérifiez les paramètres avancés.'):audioProblem(reason);
 const advanced=()=>t('Advanced Settings','Paramètres avancés');
 const manage=()=>t('Reciter Library','Bibliothèque de récitateurs');
 const cancel=()=>t('Cancel','Annuler');
 const ids={Start:'M5 5v14m14-14-8 7 8 7',End:'M19 5v14M5 5l8 7-8 7',Voice:'M15 20v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2m10-13a4 4 0 1 1-8 0 4 4 0 0 1 8 0m4-4a4 4 0 0 1 0 8m1 3a4 4 0 0 1 3 4v2',Cycles:'M20 10a8 8 0 0 0-14-3L3 10m0-6v6h6m-5 4a8 8 0 0 0 14 3l3-3m0 6v-6h-6',Each:'M3 11a9 9 0 1 1 2 7M3 4v7h7'};
 for(const [id,path] of Object.entries(ids))paths['range'+id]=path;
 function clearMedia(){
  picker?.stop();picker=null;
  if(!recording)return;
  recording.onloadedmetadata=recording.onerror=null;
  recording.pause();URL.revokeObjectURL(recording.src);recording.removeAttribute('src');recording.load();recording=null
 }
 function abort(){
  generation++;clearMedia();
  if(downloading){downloading=false;void verseCall('cancel').catch(()=>{})}
 }
 function close(){abort();panel.close()}
 function back(){
  if(downloading){abort();settings()}
  else if(screen==='main')close();
  else main()
 }
 panel.oncancel=e=>{e.preventDefault();back()};
 panel.onkeydown=e=>e.stopPropagation();
 panel.onclick=e=>{if(e.target===panel){
  const r=panel.getBoundingClientRect();
  if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)back()
 }};
 function show(page,title,body,confirm,action){
  clearMedia();generation++;screen=page;panel.dataset.screen=page;
  const mainPage=page==='main';
  panel.innerHTML=`<header><h2 id="rangeTitle">${title}</h2></header><div class="ra-body">${body}</div>
   <footer><button id="rangeCancel">${mainPage?cancel():t('Back','Retour')}</button>
   <button id="${mainPage?'rangePlay':'rangeDone'}">${confirm}</button></footer>`;
  if(!panel.open)panel.showModal();
  get('Cancel').onclick=back;
  get(mainPage?'Play':'Done').onclick=action;
  panel.querySelector('.ra-body').scrollTop=0
 }
 function select(id,choices,value,change){
  const input=get(id);
  input.replaceChildren(...choices.map(([v,txt])=>new Option(txt,String(v))));
  input.value=String(value);input.onchange=()=>change(input.value)
 }
 function row(id,title,value){
  const glyph=icon(id==='Advanced'?'settings':'range'+id,21);
  const inside=glyph+'<span>'+title+'</span>';
  if(value===undefined)return `<label class="ra-row">${inside}<select id="range${id}" aria-label="${title}"></select>${icon('down',17)}</label>`;
  return `<button class="ra-row" id="range${id}">${inside}<bdi>${esc(value)}</bdi>${icon('down',17)}</button>`
 }
 const startLabel=()=>t('Start Range','Début');
 const endLabel=()=>t('End Range','Fin');
 const done=()=>t('Done','Terminé');
 function pick(first){
  const [s,v]=first?config.start:config.end;
  show('pick',first?startLabel():endLabel(),`<div class="ra-fields">
   <label>${sr()}<select id="rangeSurah"></select></label>
   <label>${ay()}<select id="rangeAyah"></select></label></div>`,done(),()=>{
    const n=+get('Surah').value,k=+get('Ayah').value;
    if(chosen().full&&n!==s)passage=null;
    const [a,b]=config.start,[x,y]=config.end;
    if(first){
     config.start=[n,k];
     if(n>x||n===x&&k>y||a===x&&n!==a)config.end=[n,COUNTS[n-1]]
    }else{
     config.end=[n,k];
     if(n<a||n===a&&k<b)config.start=[n,1]
    }
    problem='';main()
   });
  const verses=n=>select('Ayah',Array.from({length:COUNTS[n-1]},(_,i)=>[i+1,n+':'+(i+1)]),
   n===s?v:first?1:COUNTS[n-1],()=>{});
  select('Surah',M.map(({name},i)=>[i+1,(i+1)+'. '+name]),s,n=>verses(+n));
  verses(s);get('Ayah').parentElement.hidden=!!chosen().full
 }
 function repeats(id,key){
  const values=[[1,t('None','Aucune')],...[2,3,4,5,7,10,20].map(n=>[n,n+t(' plays',' lectures')]),[Infinity,t('Forever','En boucle')]];
  select(id,values,config[key],x=>{config[key]=+x;problem='';void refresh()})
 }
 function notice(text,action,fn){
  const box=get('Note');
  box.replaceChildren();box.hidden=!text;
  if(!text)return;
  const content=document.createElement('div');
  content.textContent=text;box.append(content);
  if(action){
   const b=document.createElement('button');b.textContent=action;b.onclick=fn;content.append(b)
  }
  const x=document.createElement('button');
  x.innerHTML=icon('x',18);x.setAttribute('aria-label',t('Dismiss','Masquer'));x.onclick=()=>{hiddenTip=true;box.hidden=true};
  box.append(x)
 }
 function library(s=config.start[0]){
  previous=null;close();openReciter(s)
 }
 function chooseVoice(){
  const search=t('Search reciters or languages','Rechercher un récitateur ou une langue');
  show('voices',t('Select reciter','Choisir un récitateur'),`<input type="search" id="rangeSearch" placeholder="${search}" aria-label="${search}">
   <small class="nv-tip">${t('Preview plays a sample from the listed provider if it isn’t saved.','Si l’extrait n’est pas enregistré, il est lu en ligne depuis la source indiquée.')}</small>
   <div id="rangeChoices"></div><span role="status" id="rangeSample"></span>
   <label class="nv-check"><input type="checkbox" id="rangePreferred">${t('Set as default on this device','Définir par défaut sur cet appareil')}</label>`,done(),async()=>{
    const id=generation;get('Done').disabled=true;
    const result=await picker.apply();
    if(id!==generation)return;
    get('Done').disabled=false;
    if(!result)return;
    preferred=result.preferred;
    if(config.id!==result.selected){
     const wasFull=chosen().full;
     config.id=result.selected;
     if(chosen().full&&!wasFull)passage={start:config.start,end:config.end,each:config.each};
     if(!chosen().full&&wasFull&&passage)Object.assign(config,passage);
     config.online=false;config.resume=false;
     previous=null;problem='';hiddenTip=false
    }
    main()
   });
  picker=mountVoicePicker({get,list,selected:config.id,preferred,chapter:config.start[0],
   pause:()=>{player.pause();reciterUI?.pause()},notify:reason=>get('Sample').textContent=message(reason)})
 }
 function main(){
  const {name,full}=chosen();
  if(full){
   config.start=[config.start[0],1];config.end=[config.end[0],COUNTS[config.end[0]-1]];config.each=1
  }
  const ref=point=>full?M[point[0]-1].name:label(point);
  show('main','Audio',
   row('Start',startLabel(),ref(config.start))+row('End',endLabel(),ref(config.end))+
   row('Voice',t('Reciter','Récitateur'),name)+
   (full?'<small class="nv-tip">'+t('Full surahs only · No ayah timings','Sourates entières uniquement · Sans repères de versets')+'</small>':'')+
   row('Cycles',t('Repeat selection','Répéter la sélection'))+
   (full?'':row('Each',t('Repeat Ayah','Répéter le verset')))+
   row('Advanced',advanced(),'')+
   '<div id="rangeNote" role="status" hidden></div>',t('Play','Lecture'),play);
  get('Start').onclick=()=>pick(true);
  get('End').onclick=()=>pick(false);
  get('Advanced').onclick=settings;
  get('Voice').onclick=chooseVoice;
  repeats('Cycles','cycles');if(!full)repeats('Each','each');
  void refresh()
 }
 function coverage(){
  const items=selection();
  return items.filter(([s,v])=>!tracks[s]?.has(v)).length
 }
 function absent(){
  return audioPassage(config.start,config.end,false).find(([s])=>!tracks[s])?.[0]
 }
 async function refresh(){
  const id=++generation;
  get('Advanced').disabled=get('Play').disabled=true;
  notice('');
  try{
   tracks=[];
   if(other()){
    for(let s=config.start[0];s<=config.end[0];s++){
     const sets=await Promise.all(voiceParts(config.id).map(async voice=>
      new Set((await verseCall('check',s,0,{voice})).saved)));
     if(id!==generation)return;
     tracks[s]=sets.length===1?sets[0]:new Set([...sets[0]].filter(k=>sets[1].has(k)))
    }
   }else{
    const {tracks:rows}=await reciterCall('list',{id:config.id});
    if(id!==generation)return;
    for(const track of rows)tracks[track.s]=track
   }
  }catch(e){if(id!==generation)return;problem=e.message}
  get('Advanced').disabled=get('Play').disabled=false;
  if(problem==='timing')notice(message(problem),t('Play full surah','Lire toute la sourate'),()=>{
   const s=config.start[0];
   config.start=[s,1];config.end=[s,COUNTS[s-1]];config.each=1;
   problem='';play()
  });
  else if(problem)notice(message(problem),advanced(),settings);
  else if(other()&&coverage()&&!config.online)notice(t('Open Advanced Settings to stream or save this selection offline.','Ouvrez les paramètres avancés pour écouter en ligne ou télécharger cette sélection.'),advanced(),settings);
  else if(!other()&&absent()){
   const s=absent();
   notice(t('Add ','Ajoutez ')+M[s-1].name+t(' or choose Husary for ayah audio.',' ou choisissez Husary pour écouter les versets.'),manage(),()=>library(s))
  }else if(!hiddenTip&&!other()&&config.start[1]===1&&config.end[0]===config.start[0]&&config.end[1]===COUNTS[config.start[0]-1]&&config.each===1){
   const time=tracks[config.start[0]].seconds;
   if(time>0)notice(t('Last listened at ','Dernière écoute à ')+rangeTime(time),t('Resume','Reprendre'),()=>play(true))
  }
 }
 function play(resume){
  if(other()&&!config.online&&coverage()){settings();return}
  if(!other()&&absent()){library(absent());return}
  config.name=chosen().name;config.remote=other();config.full=!!chosen().full;
  previous={...config,resume:resume===true};
  close();player.play(previous)
 }
 function settings(){
  show('settings',advanced(),`<div class="ra-settings"><label>${t('Playback speed','Vitesse de lecture')}
   <select id="rangeRate"></select></label>
   ${other()?`<label>${t('Stream online','Écouter en ligne')}<input type="checkbox" id="rangeOnline"></label>
   <small>${esc(chosen().name)} · ${esc(chosen().source)} ${t('receives the requested references when you stream or download. Saved audio plays offline first.','reçoit les références écoutées en ligne ou téléchargées. Les fichiers locaux sont lus en priorité.')}</small>
   ${config.id==='dual'?'<small>'+t('Manage saved audio separately under Mishary and Ibrahim Walk.','Gérez les téléchargements séparément sous Mishary et Ibrahim Walk.')+'</small>':''}
   <button id="rangeSave"></button><small id="rangeStatus" role="status"></small><button id="rangeClear"></button>`:
   `<button id="rangeMarks">${t('Ayah timings','Repères des versets')}</button>
   <small>${t('Matching Al-Faqih MP3s use timings from MP3Quran.net. For other MP3s, mark the ayah starts on this device.','Les MP3 Al-Faqih compatibles utilisent les repères de MP3Quran.net. Pour les autres MP3, marquez le début des versets ici.')}</small>`}
   <button id="rangeManage">${manage()}${icon('headphones',19)}</button></div>`,done(),main);
  get('Manage').onclick=()=>library();
  select('Rate',[.5,.75,.9,1,1.1,1.25,1.5,1.75,2].map(n=>[n,n+'×']),config.rate,v=>config.rate=+v);
  if(other()){
   get('Online').checked=config.online;
   get('Online').onchange=e=>{config.online=e.target.checked;problem=''};
   get('Save').onclick=download;
   const s=config.start[0],button=get('Clear');
   const target=chosen().name+' · '+M[s-1].name;
   button.textContent=t('Remove saved audio · ','Retirer l’audio · ')+target;
   button.onclick=async()=>{
    if(!button.dataset.confirm){button.dataset.confirm=1;button.textContent=t('Confirm removal · ','Confirmer · ')+target;return}
    const id=generation;
    try{await verseCall('clear',s,0,{voice:config.id});if(id===generation){tracks[s]=new Set();settings()}}
    catch(e){if(id===generation)get('Status').textContent=message(e.message)}
   };
   savedLabel()
  }else get('Marks').onclick=()=>markScreen()
 }
 function savedLabel(){
  const missing=coverage(),n=selection().length;
  get('Save').textContent=missing?t('Download selection','Télécharger la sélection'):t('Saved offline','Disponible hors ligne');
  get('Save').disabled=!missing;get('Clear').hidden=config.id==='dual'||!tracks[config.start[0]]?.size;
  get('Status').textContent=(n-missing)+' / '+n+(chosen().full?t(' surahs saved on this device',' sourates enregistrées sur cet appareil'):t(' ayahs saved on this device',' versets enregistrés sur cet appareil'))
 }
 async function download(){
  if(downloading){abort();settings();return}
  player.stop();downloading=true;
  const id=generation,items=selection();
  const lock=on=>{
   for(const key of ['Clear','Manage','Done'])get(key).disabled=on
  };
  lock(true);get('Save').textContent=t('Stop download','Arrêter le téléchargement');
  try{
   for(const [s,v] of items){
    if(tracks[s]?.has(v))continue;
    for(const voice of voiceParts(config.id)){
     await verseCall('load',s,v,{save:true,voice});
     if(id!==generation)return
    }
    (tracks[s]??=new Set()).add(v);
    get('Status').textContent=s+':'+v+' · '+t('Saved offline','Disponible hors ligne')
   }
   problem='';savedLabel()
  }catch(e){if(id===generation){savedLabel();get('Status').textContent=message(e.message)}}
  finally{if(id===generation){downloading=false;lock(false)}}
 }
 async function markScreen(){
  const rows=audioPassage(config.start,config.end,false).filter(([s])=>tracks[s]);
  if(!rows.length){library();return}
  show('marks',t('Ayah timings','Repères des versets'),`<div class="ra-settings">
   <label>${sr()}<select id="rangeChapter"></select></label>
   <label>${t('Start of ayah','Début du verset')}<select id="rangeMarker"></select></label>
   <audio id="rangePreview" controls preload="metadata"></audio>
   <small>${t('Seek to the start of the ayah, then save the time. A selection ends at the next ayah’s start.','Placez le curseur au début du verset et enregistrez. La sélection se termine au début du verset suivant.')}</small>
   <button id="rangeSet">${t('Save current time','Enregistrer la position')}</button>
   <button id="rangeReset">${t('Clear manual mark','Effacer le repère manuel')}</button>
   <small id="rangeStatus" role="status"></small></div>`,done(),main);
  select('Chapter',rows.map(([s])=>[s,M[s-1].name]),rows[0][0],load);
  async function load(value){
   const s=+value,id=++generation;
   get('Set').disabled=get('Reset').disabled=get('Marker').disabled=true;
   clearMedia();
   const note=get('Status');note.textContent='';
   try{
    const track=await reciterCall('load',{s,id:config.id});
    if(id!==generation)return;
    const a=recording=get('Preview');
    a.onplay=()=>{player.pause();reciterUI?.pause()};
    a.onloadedmetadata=()=>{
     if(id!==generation)return;
     const auto=faqihMarks(list.find(r=>r.id===config.id)?.name,s,a.duration);
     const selectMark=v=>{
      const manual=track.marks?.[v],at=manual??auto?.[v];
      get('Reset').disabled=manual==null;
      if(at!=null)a.currentTime=at;
      note.textContent=at==null?t('No mark yet','Aucun repère'):(manual==null?'MP3Quran.net':t('Saved','Enregistré'))+' · '+rangeTime(at)
     };
     get('Marker').disabled=get('Set').disabled=false;
     const first=s===config.start[0]?config.start[1]:1;
     const v=first>1?first:s===config.end[0]&&config.end[1]<COUNTS[s-1]?config.end[1]+1:2;
     select('Marker',Array.from({length:COUNTS[s-1]-1},(_,i)=>[i+2,s+':'+(i+2)]),v,selectMark);
     selectMark(v);
     async function change(seconds){
      const v=+get('Marker').value;
      try{
       if(seconds!=null&&!(seconds>0&&seconds<a.duration))throw Error('invalid');
       const result=await reciterCall('mark',{id:config.id,s,v,seconds});
       if(id!==generation)return;
       track.marks=result.marks;problem='';selectMark(+get('Marker').value)
      }catch(e){
       note.textContent=e.message==='invalid'?t('Choose a time inside this track, in ayah order.','Choisissez une position respectant l’ordre des versets.'):message(e.message)
      }
     }
     get('Set').onclick=()=>{a.pause();void change(a.currentTime)};
     get('Reset').onclick=()=>void change(null)
    };
    a.onerror=()=>{note.textContent=message('sound')};
    a.src=URL.createObjectURL(track.blob)
   }catch(e){note.textContent=message(e.message)}
  }
  await load(rows[0][0])
 }
 async function open(s,edit,reason=''){
  if(panel.open)return;
  stopAuto();voicePlayer?.stop();activeWord?.stopVoice();
  problem=reason;hiddenTip=false;
  list=[];
  const id=++generation;
  let lib;passage=null;
  try{lib=await reciterCall('library')}catch{}
  const catalog=await verseCall('catalog').catch(()=>({voices:[]}));
  if(id!==generation)return;
  list=[...(lib?.reciters||[]),...catalog.voices];
  if(!list.length){showNotice(message('storage'));return}
  preferred=catalog.preferred||lib?.defaultId;
  const fallback=catalog.preferred||reciterUI?.current()||lib?.defaultId||'husary';
  // The reader toolbar starts at the displayed ayah. Tapping the mini
  // player title instead edits the active passage, including its repeats.
  const v=current[0]===s?current[1]:1;
  const old=edit||(previous?.start[0]===s&&previous.start[1]===v?previous:null);
  config=old?{...old}:{id:previous?.id||fallback,start:[s,v],end:[s,COUNTS[s-1]],cycles:1,each:1,rate:previous?.rate||1,online:false};
  if(!list.some(r=>r.id===config.id))config.id=list.some(r=>r.id===fallback)?fallback:list[0].id;
  if(chosen().full&&!old)passage={start:config.start,end:config.end,each:1};
  main()
 }
 return {open,pause:player.pause,stop:player.stop}
}
