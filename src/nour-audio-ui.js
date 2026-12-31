// A private MessageChannel keeps the sandboxed book isolated from host storage.
// Nothing is fetched until the reader asks to play or save a recording.
let voicePort,voiceContext,voiceState,voiceRequest=0,voicePlayer,audioPaint;
function audioSend(op,values={}){
 if(!voicePort){
  const {port1,port2}=new MessageChannel();
  connectRecordings(port2);voicePort=port1;
  voicePort.onmessage=({data})=>{
   if(data.kind==='reciter'){receiveReciter(data);return}
   if(data.kind==='state'){
    voiceState=data;
    audioPaint?.(data.info);
    voicePlayer?.label()
   }else if(data.kind==='clip')void voicePlayer?.receive(data)
  }
 }
 voicePort.postMessage({op,...values})
}
function audioEntry(){
 return '<div class="block">'+btn('reciter',reciterTitle(),'linebtn','headphones')+
  '<small>'+t('Switch reciters, choose a default or import MP3s for offline listening.','Changez de récitateur, choisissez celui par défaut ou importez des MP3 hors ligne.')+'</small></div>'+
  '<div class="block">'+btn('recordings',t('Offline word audio','Audio hors ligne des mots'),'linebtn','download')+
  '<small>'+t('Save QuranHive recordings in this browser by surah or for all 114 surahs.','Enregistrez ici les mots récités de QuranHive par sourate ou pour les 114 sourates.')+'</small></div>'
}
function audioCredit(){
 return '<a href="https://quranhive.com" target="_blank" rel="noopener noreferrer">QuranHive</a> · <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer">CC BY 4.0</a>'
}
function audioProblem(reason){
 if(reason==='integrity')return t('The audio could not be verified. Remove this audio pack and try again.','Impossible de vérifier l’audio. Supprimez cet enregistrement et réessayez.');
 if(reason==='space')return t('Storage is full. Free some space, then resume.','Espace insuffisant. Libérez de la place puis reprenez.');
 if(reason==='storage')return t('Storage unavailable here. Use Nour in a regular browser window.','Stockage indisponible ici. Ouvrez Nour dans une fenêtre de navigation normale.');
 if(reason==='offline')return t('Offline. Download this surah when connected.','Hors ligne. Téléchargez cette sourate une fois connecté.');
 if(reason==='sound')return t('Couldn’t play audio. Check your sound settings and retry.','Lecture impossible. Vérifiez le son et réessayez.');
 return t('Audio unavailable. Check your connection and retry.','Audio indisponible. Vérifiez la connexion et réessayez.')
}
function recordedWord(s,v,w,dialog){
 const speaker=dialog.querySelector('[data-wact=listen]'),status=dialog.querySelector('.word-audio');
 const note=dialog.querySelector('.word-provider'),original=speaker.innerHTML;
 let current,playing,timer;
 function label(){
  const saved=voiceState?.saved.includes(s);
  note.textContent='QuranHive · '+(saved?t('Saved offline','Disponible hors ligne'):
   navigator.onLine===false?t('Offline','Hors ligne'):t('Stream on tap','Écoute en ligne'));
 }
 function busy(on){
  speaker.innerHTML=on?'<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><rect x="5" y="5" width="14" height="14" rx="3"/></svg>':original;
  speaker.title=on?t('Stop','Arrêter'):t('Play word recording','Écouter le mot récité');
  speaker.setAttribute('aria-label',speaker.title);
  speaker.setAttribute('aria-pressed',String(on))
 }
 function stop(message=''){
  if(current){
   current=null;clearTimeout(timer);audioSend('stop');
   if(playing){playing.onended=null;playing.stop();playing.disconnect();playing=null}
  }
  busy(false);status.textContent=message
 }
 function play(){
  if(current){stop();return}
  const id=current=++voiceRequest;
  busy(true);status.textContent=t('Loading recording…','Chargement de l’enregistrement…');
  try{
   // Initialize audio synchronously in the user's tap, before the clip arrives.
   if(!voiceContext||voiceContext.state==='closed')voiceContext=new (window.AudioContext||window.webkitAudioContext)();
   voiceContext.resume().catch(()=>{if(id===current)stop(audioProblem('sound'))});
   timer=setTimeout(()=>{if(id===current)stop(audioProblem('network'))},45000);
   audioSend('play',{s,v,w,id})
  }catch{stop(audioProblem('sound'))}
 }
 async function receive({id,bytes,error}){
  if(id!==current)return;
  if(error){stop(audioProblem(error));return}
  try{
   const buffer=await voiceContext.decodeAudioData(bytes);
   if(id!==current||!dialog.open)return;
   if(voiceContext.state!=='running'){stop(audioProblem('sound'));return}
   clearTimeout(timer);
   const node=voiceContext.createBufferSource();
   node.buffer=buffer;node.connect(voiceContext.destination);
   node.onended=()=>{
    node.disconnect();
    if(current===id){playing=null;current=null;status.textContent='';busy(false)}
   };
   node.start();playing=node;
   status.textContent=t('Playing recording','Lecture en cours')
  }catch{if(id===current)stop(audioProblem('sound'))}
 }
 function close(){
  stop();voicePlayer=null;
  window.removeEventListener('online',label);window.removeEventListener('offline',label)
 }
 voicePlayer={label,receive,play,stop,close};
 window.addEventListener('online',label);window.addEventListener('offline',label);
 label();audioSend('status');return voicePlayer
}
function audioPanel(initialSurah){
 if(document.getElementById('audioPanel'))return;
 stopAuto();activeWord?.stopVoice();voicePlayer?.stop();
 const d=document.createElement('dialog');
 d.id='audioPanel';d.setAttribute('aria-labelledby','audioTitle');
 const title=t('Offline word audio','Audio hors ligne des mots');
 const button=(id,label,cls='')=>'<button type="button" class="'+cls+'" id="'+id+'">'+label+'</button>';
 const all=t('Download all','Tout télécharger'),remove=t('Remove audio','Supprimer l’audio');
 const cancel=t('Cancel','Annuler'),confirm=t('Confirm','Confirmer');
 d.innerHTML='<header class="row split"><h2 id="audioTitle">'+title+'</h2><button type="button" id="audioClose" class="tool" aria-label="'+t('Close','Fermer')+'">'+icon('x')+'</button></header>'+
  '<div class="ap-content"><p>'+t('Listen to recorded words without a speech engine. Audio stays in this browser on this device.','Écoutez les mots enregistrés sans voix de synthèse. L’audio reste dans ce navigateur sur cet appareil.')+'</p>'+
  '<div class="ap-box"><label for="audioSurah">'+sr()+'</label><select id="audioSurah"></select>'+
  '<p id="audioSize"></p><div class="ap-row">'+button('audioSave','','ap-primary')+button('audioRemove',remove)+'</div></div>'+
  '<div class="ap-box"><b>'+t('All 114 surahs','Les 114 sourates')+'</b><p id="audioTotal"></p>'+
  '<div class="ap-row">'+button('audioAll',all)+button('audioClear',t('Remove all','Tout supprimer'))+'</div></div>'+
  '<div id="audioPrompt" hidden><p></p><div class="ap-row">'+button('audioCancel',cancel)+button('audioConfirm',confirm,'ap-primary')+'</div></div>'+
  '<div id="audioTask" hidden><progress id="audioProgress"></progress>'+button('audioPause',t('Pause','Pause'))+'</div>'+
  '<div role="status" id="audioFeedback"></div>'+
  '<small>'+t('Keep Nour open during download. You can pause and resume. Open a downloaded HTML copy separately to save audio there.','Gardez Nour ouvert pendant le téléchargement. Vous pouvez suspendre et reprendre. Pour une copie HTML, ouvrez le fichier et téléchargez-y l’audio.')+'</small>'+
  '<small>'+t('Audio comes from QuranHive on Hugging Face. Online requests identify the requested audio.','Les enregistrements de QuranHive sont hébergés sur Hugging Face. Les requêtes en ligne identifient l’audio demandé.')+'</small>'+
  '<small>'+audioCredit()+'</small></div>';
 const $a=id=>d.querySelector('#audio'+id),select=$a('Surah');
 const size=n=>n<1e6?Math.ceil(n/1000)+t(' KB',' ko'):(n/(n<1e9?1e6:1e9)).toLocaleString(fr()?'fr':'en',{maximumFractionDigits:2})+(n<1e9?t(' MB',' Mo'):t(' GB',' Go'));
 const sum=values=>values.reduce((a,b)=>a+b,0);
 let selected=initialSurah,prompt;
 function ask(op,s,text){
  prompt={op,s};$a('Prompt').hidden=false;$a('Prompt').querySelector('p').textContent=text;
  $a('Confirm').focus()
 }
 function hide(){prompt=null;$a('Prompt').hidden=true}
 function paint(info=''){
  const state=voiceState;
  if(!state){
   for(const id of ['Save','Remove','All','Clear'])$a(id).disabled=true;
   $a('Feedback').textContent=t('Checking downloads…','Vérification des téléchargements…');
   return
  }
  const {saved,partial,job,sizes,canSave}=state;
  const done=saved.includes(selected),some=partial.includes(selected),full=saved.length===114;
  const saving=!!job,blocked=saving||!canSave;
  const options=saved.join()+';'+partial.join();
  if(select.dataset.list!==options){
   select.dataset.list=options;select.replaceChildren();
   sizes.forEach((_,i)=>{
    const n=i+1;
    select.add(new Option(n+'. '+M[i].name+(saved.includes(n)?'  ✓':partial.includes(n)?'  …':''),n))
   });
   select.value=String(selected)
  }
  $a('Size').textContent=size(sizes[selected-1])+(done?' · '+t('Saved offline','Disponible hors ligne'):some?' · '+t('Partly downloaded','Téléchargement partiel'):'');
  $a('Total').textContent=size(sum(sizes))+' · '+saved.length+'/114 '+t('saved','enregistrées');
  $a('Save').textContent=done?t('Saved','Enregistré'):some?t('Resume','Reprendre'):t('Download','Télécharger');
  $a('Save').disabled=blocked||done;
  $a('Remove').hidden=!done&&!some;$a('Remove').disabled=blocked||(!done&&!some);
  $a('Clear').hidden=!saved.length&&!partial.length;$a('Clear').disabled=blocked;
  $a('All').disabled=blocked||full;$a('All').textContent=full?t('All saved','Tout est enregistré'):all;
  $a('Task').hidden=!saving;
  let message='';
  if(!canSave)message=audioProblem('storage');
  else if(job){
   $a('Progress').max=job.total;$a('Progress').value=job.done;
   message=M[job.s-1].name+' · '+Math.floor(100*job.done/job.total)+'%'
  }else if(info==='complete')message=t('Download complete. Ready offline.','Téléchargement terminé. Disponible hors ligne.');
  else if(info==='paused')message=t('Paused. Saved audio is kept.','En pause. L’audio enregistré est conservé.');
  else if(info==='removed')message=t('Audio removed.','Audio supprimé.');
  else if(info)message=audioProblem(info);
  $a('Feedback').textContent=message
 }
 function send(op,s){
  hide();
  for(const id of ['Save','Remove','All','Clear'])$a(id).disabled=true;
  $a('Feedback').textContent=t('Please wait…','Un instant…');
  audioSend(op,{s})
 }
 select.onchange=()=>{selected=Number(select.value);hide();paint()};
 $a('Save').onclick=()=>send('save',selected);
 $a('All').onclick=()=>ask('save',0,t('Download all missing audio? Allow up to 1.6 GB. Wi-Fi is recommended.','Télécharger tout l’audio manquant ? Prévoyez jusqu’à 1,6 Go. Wi-Fi conseillé.'));
 $a('Remove').onclick=()=>ask('remove',selected,t('Remove recordings for ','Supprimer les enregistrements de ')+M[selected-1].name+' ?');
 $a('Clear').onclick=()=>ask('remove',0,t('Remove all downloaded word audio from this browser?','Supprimer tous les enregistrements de ce navigateur ?'));
 $a('Confirm').onclick=()=>{if(prompt)send(prompt.op,prompt.s)};
 $a('Cancel').onclick=hide;
 $a('Pause').onclick=()=>audioSend('pause');
 $a('Close').onclick=()=>d.close();
 d.onkeydown=e=>e.stopPropagation();
 d.onclose=()=>{audioPaint=null;d.remove();voicePlayer?.label()};
 audioPaint=paint;document.body.append(d);paint();d.showModal();audioSend('status')
}
