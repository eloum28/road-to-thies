// Endpoints are inclusive. A complete MP3 plays continuously unless a loop
// needs separate ayahs. Whole-surah editions have no per-ayah timing.
function voiceParts(id){return id==='dual'?['mishary','walk']:[id]}
function audioPassage(start,end,split){
 const items=[];
 for(let s=start[0];s<=end[0];s++){
  const first=s===start[0]?start[1]:1,last=s===end[0]?end[1]:COUNTS[s-1];
  if(split)for(let v=first;v<=last;v++)items.push([s,v,v]);
  else items.push([s,first,last])
 }
 return items
}
function* audioSequence(items,each,cycles,id){
 if(!items.length)return;
 for(let pass=1;pass<=cycles;pass++)
  for(const item of items)
   for(let play=1;play<=each;play++)
    for(const voice of voiceParts(id))yield {item,pass,play,voice}
}
// Use the public timing map only for matching Al-Faqih editions. Boundaries
// saved for the actual MP3 always take priority. Never estimate by verse count.
function audioBounds(item,duration,marks,auto){
 const [s,first,last]=item;
 const at=v=>v===1?0:v>COUNTS[s-1]?duration:marks?.[v]??auto?.[v];
 const from=at(first),to=at(last+1);
 if(!(from>=0&&from<to&&to<=duration))throw Error('timing');
 return [from,to]
}
// Recalculate from the media clock, including after a backward seek. A
// missing boundary is never inferred from the average length of an ayah.
function audioPoint([,first,last],time,marks,timings,from=0){
 let v=first,start=from,next=Infinity;
 for(let k=first+1;k<=last;k++){
  const at=marks?.[k]??timings?.[k];
  if(!Number.isFinite(at))continue;
  if(at>time){next=at;break}
  v=k;start=at
 }
 return {v,start,next,exact:v===last||Number.isFinite(marks?.[v+1]??timings?.[v+1])}
}
function canFollowAudio(){
 if(view!=='read'||auto||activeWord||document.hidden)return false;
 // Use the live tag collection instead of scanning a long surah every frame.
 for(const panel of document.getElementsByTagName('dialog'))if(panel.open)return false;
 return true
}
// Keep the reader's position, highlight and toolbar together. Preserve focus
// mode and the Back stack, and let an open study panel finish uninterrupted.
function followAyah(s,v){
 if(!canFollowAudio())return false;
 const changed=s!==current[0];
 if(!changed&&current[1]===v&&jumpAnchor?.isConnected)return true;
 releaseJump();
 $('verses').querySelector('.jump-target')?.classList.remove('jump-target');
 remember(s,v);
 if(changed){draw();afterDraw()}
 anchorAyah(v);
 return true
}
// Ayah boundaries are known, word timings are not. Move the reading window
// through the spoken text only. Keep the first and last rows in view for
// longer, with the estimated reading position near the middle in between.
function followPassage(media,s,point,to,voice){
 const el=jumpAnchor;
 if(!el?.isConnected||current[0]!==s||current[1]!==point.v||el!==$('v'+point.v)||!canFollowAudio())return;
 const end=Math.min(point.next,to),start=point.start;
 if(!point.exact||!Number.isFinite(end)||end<=start)return;
 const lang=voice==='walk'?'en':voice==='french'?'fr':'';
 const translation=lang&&el.querySelector('.translation[lang='+lang+']');
 const text=translation||el.querySelector('.interlinear,.ar-line')||el;
 const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
 // Measure on media events and layout changes, never on animation frames.
 // Releasing the jump (e.g. a swipe) also cancels the pending motion.
 let frame;
 function position(y,top,rect){
  if(frame)cancelAnimationFrame(frame);
  if(!canFollowAudio())return;
  const area=text.getBoundingClientRect();
  const room=Math.max(1,Math.min(innerHeight,readingControls.getBoundingClientRect().top)-top-12);
  const lead=area.top-rect.top;
  const limit=Math.max(0,lead+area.height-room);
  const initial=translation?Math.min(limit,lead):0;
  function move(){
   const fraction=Math.max(0,Math.min(1,(media.currentTime-start)/(end-start)));
   const line=lead+fraction*area.height;
   const offset=Math.max(initial,Math.min(limit,reduced?
    Math.floor(line/(room*.75))*room*.75:line-room*.46));
   const target=Math.max(0,Math.round(y+offset));
   if(Math.abs(target-scrollY)>=1){scrollTo(0,target);prevScroll=scrollY}
   if(offset<limit&&offset>initial&&!media.paused&&!media.ended&&!reduced){
    frame=requestAnimationFrame(()=>{
     if(jumpMotion===position&&!media.paused&&!media.seeking&&canFollowAudio())move()
    })
   }
  }
  move()
 }
 position.media=media;
 jumpMotion=position;
 positionJump(el)
}
// The audio highlight follows the recording, independently of the reader's
// saved position. A missing ayah boundary must not mark a guessed verse.
let recitation;
function markRecitation(media,s,point){
 const el=point?.exact&&view==='read'&&current[0]===s?$('v'+point.v):null;
 if(recitation?.media===media&&el===recitation.el)return;
 recitation?.el.classList.remove('audio-active');
 recitation=null;
 if(el?.isConnected){
  el.classList.add('audio-active');
  recitation={media,el}
 }
}
function endAudioFollow(media){
 if(recitation?.media===media)markRecitation(media);
 if(jumpAnchor&&jumpMotion?.media===media)releaseJump()
}
function rangeTime(x){
 const n=Math.floor(x||0),pad=x=>String(x).padStart(2,'0');
 return (n>=3600?Math.floor(n/3600)+':'+pad(Math.floor(n/60)%60):Math.floor(n/60))+':'+pad(n%60)
}
const verseCall=(task,s,v,flags)=>reciterCall('verse',{task,s,v,...flags});

function makeRangePlayer(edit,onError){
 const dock=document.createElement('div');
 let audio=document.createElement('audio');
 dock.id='rangeDock';dock.className='rc-dock';dock.hidden=true;
 audio.id='rangePlayer';audio.preload='auto';
 readingControls.append(dock);
 let run,serial=0,url='',timer,scrub=false,waiting=false,paused=false;
 let from=0,to=0,seek,clock,toggle,title,detail,lastWrite=0;
 function save(reset=false){
  if(!run?.whole||waiting||!to)return;
  lastWrite=Date.now();
  void reciterCall('position',{id:run.id,s:run.s,seconds:reset?0:audio.currentTime}).catch(()=>{})
 }
 function paint(){
  if(!run)return;
  const state=paused?'reciterPlay':'pause';
  if(toggle.dataset.icon!==state){
   toggle.dataset.icon=state;toggle.innerHTML=icon(state,19);
   toggle.setAttribute('aria-label',paused?t('Play','Lecture'):'Pause')
  }
  seek.disabled=waiting;
  if(waiting){clock.textContent='…';return}
  if(!scrub)seek.value=audio.currentTime-from;
  const text=rangeTime(seek.valueAsNumber)+' / '+rangeTime(to-from);
  if(text!==clock.textContent){clock.textContent=text;seek.setAttribute('aria-valuetext',text)}
 }
 function releaseClip(media,src){
  media.pause();media.removeAttribute('src');media.load();
  if(src)URL.revokeObjectURL(src)
 }
 function unload(){
  clearTimeout(timer);
  endAudioFollow(audio);
  audio.onended=audio.onerror=audio.onloadedmetadata=audio.ontimeupdate=audio.onseeked=audio.onplaying=null;
  releaseClip(audio,url);
  url=''
 }
 const clipKey=({voice,item:[s,v]})=>voice+':'+s+':'+v;
 const loadClip=(session,{voice,item:[s,v]})=>verseCall('load',s,v,{voice,online:session.online});
 // Stay one clip ahead, using the same ordered generator for ranges, dual
 // narration and repeats. Never request unselected audio or a whole surah.
 function prepareNext(session){
  if(!session.remote||session.full)return;
  const step=session.sequence.next().value;
  if(!step)return;
  const slot=session.ahead={step};
  if(clipKey(step)===session.key)return;
  slot.pending=loadClip(session,step).then(data=>{
   if(run!==session||session.ahead!==slot)return;
   const media=document.createElement('audio');
   slot.media=media;slot.data=data;
   media.preload='auto';
   media.src=slot.url=URL.createObjectURL(data.blob)
  }).catch(()=>{
   // A failed preload cannot interrupt what is playing. Retry at the boundary.
   if(slot.media)releaseClip(slot.media,slot.url);
   slot.media=null
  })
 }
 function stop(){
  if(!run)return;
  save();serial++;
  const slot=run.ahead;
  if(slot?.media)releaseClip(slot.media,slot.url);
  if(run.remote&&(waiting||slot?.pending&&!slot.media))void verseCall('cancel').catch(()=>{});
  run=null;unload();dock.hidden=true
 }
 function pause(){
  if(!run)return;
  paused=true;clearTimeout(timer);audio.pause();save();paint()
 }
 function resume(){
  paused=false;paint();
  if(waiting)return;
  if(audio.currentTime>=to||audio.currentTime<from-.01)audio.currentTime=from;
  const n=serial;
  voicePlayer?.stop();activeWord?.stopVoice();
  audio.play().catch(e=>{
   if(n===serial&&e.name!=='AbortError'){pause();showNotice(t('Tap Play to listen.','Appuyez sur Lecture.'))}
  })
 }
 function fail(n,reason){
  if(n!==serial||!run)return;
  const item=run.step.item;
  stop();onError(reason,item)
 }
 function jump(){
  if(!run||waiting)return;
  scrub=false;audio.currentTime=Math.min(Math.max(from,to-.01),from+seek.valueAsNumber);
  save();paint()
 }
 async function next(){
  const n=++serial,session=run;
  const slot=session.ahead,step=slot?.step||session.sequence.next().value;
  if(!step){stop();return}
  session.step=step;
  const [s,v,end]=step.item,onlineVoice=session.remote;
  session.s=s;
  const key=onlineVoice?clipKey(step):String(s);
  const same=session.key===key;
  waiting=true;scrub=false;clearTimeout(timer);audio.pause();
  title.textContent=M[s-1].name+(session.whole||session.full?'':' '+s+':'+v+(end===v?'':'–'+end));
  const count=session.each>1?step.play+'/'+session.each:session.cycles>1?step.pass+'/'+session.cycles:'';
  detail.textContent=session.id==='dual'?(step.voice==='mishary'?'Mishary':'Ibrahim Walk'):session.name;
  title.title=title.textContent+' · '+session.name;
  const suffix=count?' · '+count.replace('Infinity','∞'):'';
  title.textContent+=suffix;
  let followed=0,displayed=0,timings;
  paint();
  function finish(){
   if(n!==serial||paused||waiting)return;
   save(true);waiting=true;
   void next()
  }
  function display(time,force){
   const point=audioPoint(step.item,time,session.track.marks,timings,from);
   const {v:verse,next:boundary,exact}=point;
   if(displayed!==verse){
    displayed=verse;
    title.textContent=M[s-1].name+(exact?' '+s+':'+verse:'')+suffix;
    title.title=title.textContent+' · '+session.name
   }
   if(force||followed!==verse)followed=followAyah(s,verse)?verse:0;
   markRecitation(audio,s,point);
   if(followed&&!scrub)followPassage(audio,s,point,to,step.voice);
   return boundary
  }
  function tick(event){
   if(n!==serial||waiting)return;
   clearTimeout(timer);paint();
   if(audio.seeking)return;
   const seeked=event?.type==='seeked';
   if(!seeked&&(paused||audio.paused))return;
   const boundary=display(audio.currentTime,seeked||event?.type==='playing');
   if(paused||audio.paused)return;
   if(Date.now()-lastWrite>4000)save();
   // Wake at the next boundary. Always recheck media time in case of a
   // pause or stall. Native ended handles the real end of the recording.
   if(to===audio.duration&&boundary>=to)return;
   const left=(Math.min(boundary,to)-audio.currentTime)*1000/session.rate;
   if(boundary>=to&&left<=8)finish();
   else timer=setTimeout(tick,Math.max(10,left))
  }
  function ready(){
   if(n!==serial)return;
   try{
    const auto=timings=onlineVoice?null:faqihMarks(session.name,s,audio.duration);
    // Verify every boundary on this track before starting per-ayah loops.
    if(!same&&!onlineVoice&&session.each>1){
     const last=s===session.end[0]?session.end[1]:COUNTS[s-1];
     for(let k=v;k<=last;k++)audioBounds([s,k,k],audio.duration,session.track.marks,auto)
    }
    [from,to]=onlineVoice?[0,audio.duration]:audioBounds(step.item,audio.duration,session.track.marks,auto);
    if(!Number.isFinite(to)||!to)throw Error('sound');
    const at=session.resume&&session.whole&&step.pass===1?session.track.seconds:0;
    const position=at>0&&at<to?at:from;
    // Seeking a preloaded clip to zero again can discard decoded audio.
    if(audio.currentTime!==position)audio.currentTime=position;
    audio.playbackRate=session.rate;seek.max=to-from;seek.value=0;
    audio.onended=finish;audio.ontimeupdate=audio.onseeked=audio.onplaying=tick;
    waiting=false;paint();
    // Start a queued clip before laying out the next ayah on a busy phone.
    if(!paused&&slot?.media)resume();
    display(position,true);
    if(!paused&&!slot?.media)resume();
    prepareNext(session)
   }catch(e){fail(n,e.message)}
  }
  if(same){session.ahead=null;ready();return}
  unload();
  try{
   if(slot){
    if(!slot.media)await slot.pending;
    if(n!==serial)return;
    session.ahead=null;
    if(slot.media?.error){releaseClip(slot.media,slot.url);slot.media=null}
   }
   const data=slot?.media?slot.data:await (onlineVoice?loadClip(session,step):reciterCall('load',{id:session.id,s}));
   if(n!==serial)return;
   session.key=key;session.track=data;
   if(slot?.media){
    audio.replaceWith(slot.media);audio=slot.media;
    audio.id='rangePlayer';url=slot.url
   }else url=URL.createObjectURL(data.blob);
   audio.onerror=()=>{if(audio.error)fail(n,'sound')};
   audio.onloadedmetadata=()=>{
    if(n===serial&&audio.currentSrc===url){audio.onloadedmetadata=null;ready()}
   };
   if(!slot?.media)audio.src=url;
   else if(audio.readyState>=1){audio.onloadedmetadata=null;ready()}
  }catch(e){fail(n,e.message)}
 }
 function play(options){
  stop();reciterUI?.stop();
  voicePlayer?.stop();activeWord?.stopVoice();
  const {start,end,id,each,cycles}=options;
  const remote=options.remote||id==='husary';
  const items=audioPassage(start,end,!options.full&&(each>1||remote));
  const whole=!remote&&each===1&&items.length===1&&start[1]===1&&end[1]===COUNTS[start[0]-1];
  run={...options,remote,whole,sequence:audioSequence(items,each,cycles,id)};
  dock.innerHTML=`<button class="rc-control"></button><div class="rc-position">
    <div class="rc-heading"><button class="rc-track" aria-haspopup="dialog"><strong></strong><small></small></button>
    <label class="rc-time" for="rangeSeek" dir="ltr"></label></div>
    <input id="rangeSeek" type="range" step="any" min="0" max="1" value="0" aria-label="${t('Playback position','Position de lecture audio')}">
   </div><button class="tool" aria-label="${t('Stop listening','Arrêter la lecture')}">${icon('x')}</button>`;
  dock.append(audio);
  toggle=dock.querySelector('.rc-control');clock=dock.querySelector('label');seek=dock.querySelector('input');
  title=dock.querySelector('strong');detail=dock.querySelector('small');
  toggle.onclick=()=>paused?resume():pause();
  dock.querySelector('.tool').onclick=stop;
  dock.querySelector('.rc-track').onclick=()=>edit(options);
  seek.oninput=()=>{scrub=true;paint()};
  seek.onchange=jump;seek.onblur=()=>{if(scrub)jump()};
  seek.onpointercancel=()=>{scrub=false;paint()};
  seek.onkeydown=e=>{
   e.stopPropagation();
   if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)){
    e.preventDefault();seek.value=seek.valueAsNumber+(['ArrowLeft','ArrowDown'].includes(e.key)?-5:5);jump()
   }
  };
  paused=false;dock.hidden=false;void next()
 }
 addEventListener('pagehide',()=>save());
 dock.addEventListener('touchmove',e=>e.stopPropagation(),{passive:true});
 document.addEventListener('visibilitychange',()=>{if(document.hidden)save()});
 return {stop,play,pause}
}
