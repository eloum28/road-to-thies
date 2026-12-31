// Keep previews independent of the reading route and any saved position.
function mountVoicePicker({get,list,selected,preferred,chapter,pause,notify}){
 const groups=[t('My recordings','Mes enregistrements'),t('Regular recitations','Récitations'),
  'Muallim','Mujawwad','Murattal',t('Spoken translations','Traductions audio')];
 const normalize=x=>x.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^\p{L}\p{N}]/gu,'');
 const search=get('Search'),choices=get('Choices'),save=get('Preferred'),status=get('Sample');
 const sample=document.createElement('audio');
 let version=0,active,saved={};
 const badge=r=>{
  const count=saved[r.id]?.length;
  return count?M[chapter-1].name+' · '+(r.full?'':count+'/'+COUNTS[chapter-1]+' ')+t('offline','hors ligne'):''
 };
 function stop(){
  ++version;
  sample.onended=sample.onerror=sample.ontimeupdate=null;
  sample.pause();
  if(sample.src){URL.revokeObjectURL(sample.src);sample.removeAttribute('src');sample.load()}
  if(active){
   void verseCall('stopPreview').catch(()=>{});
   active.setAttribute('aria-pressed','false');active.innerHTML=icon('reciterPlay',17);
   active=null
  }
  status.textContent=''
 }
 async function listen(r,button){
  const playing=button===active;
  stop();if(playing)return;
  pause();
  const n=version;
  active=button;
  button.setAttribute('aria-pressed','true');
  button.innerHTML=icon('pause',17);
  status.textContent=t('Loading…','Chargement…');
  const voices=voiceParts(r.id),local=saved[r.id]?.[0];
  const fail=()=>{if(n===version){stop();status.textContent=t('Preview unavailable. Check your connection or saved audio.','Extrait indisponible. Vérifiez la connexion ou le fichier.')}};
  async function play(){
   try{
    const voice=voices.shift();
    let data;
    if(r.source)data=await verseCall('load',local?chapter:1,local||1,{voice,online:!local,preview:true});
    else{
     const {tracks}=await reciterCall('list',{id:r.id});
     const s=tracks.find(row=>row.s===chapter)?.s||tracks[0]?.s;
     if(!s)throw Error();
     data=await reciterCall('load',{id:r.id,s})
    }
    if(n!==version)return;
    if(sample.src)URL.revokeObjectURL(sample.src);
    sample.src=URL.createObjectURL(data.blob);
    if(!r.source||r.full)sample.ontimeupdate=()=>{if(sample.currentTime>=12)stop()};
    sample.onended=voices.length?play:stop;sample.onerror=fail;
    status.textContent=r.name;
    await sample.play()
   }catch{fail()}
  }
  await play()
 }
 function pick(id){
  selected=id;
  save.checked=id===preferred;
  save.disabled=save.checked
 }
 function render(){
  const term=normalize(search.value);
  choices.replaceChildren();
  groups.forEach((label,i)=>{
   const matches=list.filter(r=>(r.group||0)===i&&normalize(r.name+' '+label+' '+(r.source||'')).includes(term));
   if(!matches.length)return;
   const heading=document.createElement('h3');heading.textContent=label;choices.append(heading);
   for(const r of matches){
    const row=document.createElement('div');row.className='nv-line';
    const sub=[r.id===preferred?t('Default','Par défaut'):'',r.source||r.count+'/114',r.full?t('Full surahs only','Sourates entières'):''].filter(Boolean).join(' · ');
    row.innerHTML='<label><input type="radio" name="nv-id"><span><bdi>'+esc(r.name)+'</bdi><small>'+esc(sub)+'</small><small class="nv-saved"></small></span></label>'+
     '<button type="button" aria-pressed="false">'+icon('reciterPlay',17)+'</button>';
    const input=row.querySelector('input'),b=row.querySelector('button');
    row.querySelector('.nv-saved').textContent=badge(r);
    input.value=r.id;input.checked=r.id===selected;
    input.onchange=()=>pick(r.id);
    b.setAttribute('aria-label',t('Preview ','Écouter ')+r.name);
    b.disabled=!r.source&&!r.count;
    b.onclick=()=>listen(r,b);
    choices.append(row)
   }
  });
  if(!choices.children.length)choices.textContent=t('No matching reciters','Aucun résultat');
  choices.scrollTop=0
 }
 search.oninput=()=>{stop();render()};
 pick(selected);render();
 void verseCall('available',chapter).then(data=>{
  if(!choices.isConnected)return;
  saved=data;
  const second=new Set(data.walk);
  saved.dual=data.mishary.filter(v=>second.has(v));
  for(const input of choices.querySelectorAll('input')){
   input.parentElement.querySelector('.nv-saved').textContent=badge(list.find(r=>r.id===input.value))
  }
 }).catch(()=>{});
 return {stop,async apply(){
  stop();
  const rec=list.find(r=>r.id===selected);
  if(save.checked&&selected!==preferred){
   try{
    if(!rec.source)await reciterCall('default',{id:selected});
    await verseCall('prefer',0,0,{voice:rec.source?selected:null});
    preferred=selected
   }catch(e){notify(e.message);return}
  }
  return {selected,preferred}
 }}
}
