// A separate modal keeps the verse, Tafsir or word-by-word panel in place.
let activeWord=null;
function wordCredits(){
 return `<div class="block"><h3>${t('Word recordings','Enregistrements des mots')}</h3>
  <p><a href="https://huggingface.co/datasets/quranhive/quran_word_by_word_audio" target="_blank" rel="noopener noreferrer">QuranHive Word-by-Word Audio Dataset</a> — © QuranHive, licensed under CC BY 4.0</p>
  <small>${audioCredit()} · <a href="mailto:qh@quranhive.com">qh@quranhive.com</a></small></div>
  <div class="block"><h3>${t('Word analysis','Analyse des mots')}</h3>
  <p><a href="https://corpus.quran.com/" target="_blank" rel="noopener noreferrer">Quranic Arabic Corpus</a> · 0.4 · © 2011 Kais Dukes<br>
  <a href="https://tanzil.info/" target="_blank" rel="noopener noreferrer">Tanzil</a> · Uthmani 1.0.2</p>
  <details><summary>${t('Source notices','Mentions des sources')}</summary><pre class="legal">${esc(nourMorphData[0])}</pre></details></div>`
}
function dismissWord(){
 if(!activeWord)return;
 const {dialog,el,stop}=activeWord;activeWord=null;
 stop();el.classList.remove('lit');
 if(dialog.open)dialog.close();
 dialog.remove()
}
// Android can speak a language even when the browser's voice list omits it.
// Only the explicit system button may let the speech engine pick the voice.
function wordSpeaker(text,report){
 let synth,waiting=null,playing=null,timeout;
 try{synth=window.speechSynthesis}catch{}
 function localVoice(){
  try{
   const voices=synth.getVoices().filter(v=>v.localService===true&&/^ar(?:a|b)?(?:[-_]|$)/i.test(v.lang));
   return voices.find(v=>v.default)||voices.find(v=>/^ar(?:[-_](?:001|SA))?$/i.test(v.lang))||voices[0]
  }catch{return null}
 }
 localVoice(); // Start asynchronous discovery when the panel opens.
 function clearWait(){
  if(waiting===null)return;
  clearTimeout(waiting);waiting=null;
  synth.removeEventListener?.('voiceschanged',ready)
 }
 function stop(){
  clearWait();clearTimeout(timeout);
  if(playing){
   playing=null;
   try{synth.cancel()}catch{}
  }
  report('')
 }
 function failed(reason){
  const advice=t('Test Arabic in your device’s text-to-speech settings.','Testez l’arabe dans les réglages de synthèse vocale de votre appareil.');
  if(reason==='not-allowed')report(t('Speech was blocked. Allow sound for this page and tap the speaker again.','Lecture bloquée. Autorisez le son sur cette page et réessayez.'));
  else if(reason==='audio-busy'||reason==='audio-hardware')report(t('Audio is unavailable. Check your audio output and try again.','Son indisponible. Vérifiez la sortie audio et réessayez.'));
  else if(reason==='network')report(t('The voice reported a network error. ','La voix a signalé une erreur réseau. ')+advice,true);
  else report(t('Arabic playback failed. ','Échec de la lecture en arabe. ')+advice,true)
 }
 function start(voice){
  clearWait();
  try{
   const u=new window.SpeechSynthesisUtterance(text);
   if(voice)u.voice=voice;
   u.lang=voice?voice.lang.replaceAll('_','-').replace(/^ar[ab](?=-|$)/i,'ar'):'ar';
   u.rate=.8;
   u.onend=()=>{
    if(playing!==u)return;
    clearTimeout(timeout);playing=null;
    report('',!voice)
   };
   u.onerror=e=>{
    if(playing!==u)return;
    clearTimeout(timeout);playing=null;failed(e.error)
   };
   playing=u;
   report(t('Device voice · Tap to stop','Voix de l’appareil · Appuyez pour arrêter'),false,true);
   timeout=setTimeout(()=>{if(playing===u){stop();failed()}},12000);
   synth.speak(u)
  }catch{stop();failed()}
 }
 function ready(){
  if(waiting===null)return;
  const voice=localVoice();
  if(voice)start(voice)
 }
 function play(system=false){
  if(playing||waiting!==null){stop();return}
  if(!synth?.speak||!window.SpeechSynthesisUtterance){
   report(t('This browser does not support speech playback.','Ce navigateur ne prend pas en charge la synthèse vocale.'));
   return
  }
  if(system){start();return}
  const voice=localVoice();
  if(voice){start(voice);return}
  report(t('Checking Arabic voices…','Recherche de voix arabes…'),false,true);
  waiting=setTimeout(()=>{
   ready();
   if(waiting===null)return;
   clearWait();
   report(t('The browser didn’t list an offline Arabic voice.','Le navigateur n’a signalé aucune voix arabe hors ligne.'),true)
  },1500);
  synth.addEventListener?.('voiceschanged',ready)
 }
 return {play,stop}
}
function wordTip(el){
 dismissWord();stopAuto();
 const [s,v,i]=el.dataset.word.split(':').map(Number);
 const entry=chapterStudy(s),w=entry.words[v-1][i],lang=wordLang();
 const text=QURAN[s-1][v-1][0].slice(w[0],w[1]);
 const ref=M[s-1].name+' '+s+':'+v+':'+(i+1);
 const parts=wordMorph(s,v,i,text),visible=parts.filter(p=>p.text);
 const gloss=lang==='fr'&&w[3]||w[2];
 const rules=[...new Set(entry.taj[v-1].filter(r=>r[0]<w[1]&&r[1]>w[0]).map(r=>r[2]))];
 const terms=key=>[...new Set(parts.map(p=>p[key]).filter(Boolean))];
 const lemmas=terms('lemma'),roots=terms('root');
 const tags=[...new Set(visible.map(p=>p.tag))];
 const color=tag=>['DET','CONJ','REM','P'].includes(tag)?'muted':tag==='PRON'?'teal':
  ['N','PN','ADJ','V'].includes(tag)?'ochre':'violet';
 const colors=new Map(),available=new Set(['muted','ochre','teal','violet','blue','rose']);
 for(const tag of tags){
  const preferred=color(tag),chosen=available.has(preferred)?preferred:available.values().next().value;
  colors.set(tag,chosen);available.delete(chosen)
 }
 const tone=tag=>'word-'+(colors.get(tag)||color(tag));
 const legend=tags.map(tag=>`<span><i class="${tone(tag)}"></i>${esc(wordPart(tag))}</span>`).join('');
 const segments=visible.map(p=>`<span class="${tone(p.tag)}">${esc(p.text)}</span>`).join('');
 const field=(label,values)=>`<div><dt>${label}</dt><dd>${values.length?
  `<span class="ar" dir="rtl" lang="ar">${esc(values.join(' / '))}</span>`:
  `<span class="word-empty">${t('Not listed','Non indiqué')}</span>`}</dd></div>`;
 const breakdown=parts.map(p=>{
  const extra=wordFeatures(p.features).join(' · ');
  return `<div class="word-line"><span class="${tone(p.tag)}">${p.text?`<span class="ar" lang="ar" dir="rtl">${scriptExcerpt(p.text)}</span>`:t('Implicit','Implicite')}</span>
   <span><b>${esc(wordPart(p.tag))}</b>${extra?`<small>${esc(extra)}</small>`:''}</span></div>`
 }).join('');
 const sound=`<svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 9h4l5-4v14l-5-4H3zM16 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14"/></svg>`;
 const share=`<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 10.5 6.8-4m-6.8 7 6.8 4"/></svg>`;
 const dialog=document.createElement('dialog');
 dialog.id='wordPanel';dialog.setAttribute('aria-labelledby','wordHeading');dialog.dir='ltr';
 const listen=t('Play word recording','Écouter le mot récité');
 const more=t('More details','Plus de détails');
 dialog.innerHTML=`<header class="word-head"><h2 id="wordHeading">${esc(ref)}</h2>
  <button type="button" class="tool" data-wact="close" aria-label="${t('Close','Fermer')}" autofocus>${icon('x')}</button></header>
 <div class="word-scroll">
  <section class="word-card">
   <div class="word-legend">${legend}</div>
   <div class="ar word-main" lang="ar" dir="rtl">${scriptWord(text,segments||esc(text))}</div>
   <div class="word-meaning" lang="${lang}">${glossText(w,lang)}</div>
   <div class="word-bottom"><dl>${field(t('Lemma','Lemme'),lemmas)}${field(t('Root','Racine'),roots)}</dl>
    <button type="button" data-wact="listen" aria-label="${listen}" title="${listen}" aria-describedby="wordProvider">${sound}</button>
   </div>
   <div class="word-recording"><small id="wordProvider" class="word-provider"></small>
    <button type="button" data-wact="audio">${icon('download',16)}${t('Offline audio','Audio hors ligne')}</button>
   </div>
   <small role="status" class="word-audio"></small>
  </section>
  <button class="word-action" data-wact="more" aria-expanded="false" aria-controls="wordDetails">${icon('study')}<span>${more}</span>${icon('down',17)}</button>
  <section id="wordDetails" hidden>
   ${breakdown}
   ${rules.length?`<div class="word-rules"><b>Tajweed</b>${rules.map(r=>`<span><i class="tj-${tajRules[r][0]}"></i>${esc(ruleTitle(r))}</span>`).join('')}</div>`:''}
   <small>${t('Grammar','Grammaire')} · Quranic Arabic Corpus 0.4<br>${t('Meaning','Sens')} · Greentech Apps Foundation</small>
   <button type="button" class="word-action" data-wact="device">${sound}<span>${t('Device voice (approximate)','Voix de synthèse (approximative)')}</span></button>
   <small role="status" class="device-status"></small>
   <div class="word-system" hidden>
    <small id="wordNotice">${t('Your speech service may send this word online. To keep it offline, turn off Wi-Fi and mobile data.','Le service vocal peut transmettre ce mot en ligne. Pour rester hors ligne, coupez le Wi-Fi et les données mobiles.')}</small>
    <button type="button" data-wact="system" aria-describedby="wordNotice">${t('Try system Arabic','Essayer la voix arabe du système')}</button>
   </div>
  </section>
  <button class="word-action" data-wact="share">${share}<span>${t('Share','Partager')}</span></button>
  <div class="word-share" role="status"></div>
 </div>
 <button type="button" class="word-close" data-wact="close">${t('Close','Fermer')}</button>`;
 const find=sel=>dialog.querySelector(sel);
 let startY=null;
 const player=recordedWord(s,v,i+1,dialog);
 const speaker=find('[data-wact="device"] span'),deviceLabel=speaker.textContent;
 const {play,stop:stopVoice}=wordSpeaker(text,(message,offer=false,busy=false)=>{
  find('.device-status').textContent=message;
  find('.word-system').hidden=!offer;
  speaker.textContent=busy?t('Stop','Arrêter'):deviceLabel
 });
 function stop(){player.close();stopVoice()}
 async function shareWord(){
  const output=find('.word-share');
  const value=[ref,text,gloss,lemmas.length?t('Lemma','Lemme')+' · '+lemmas.join(' / '):'',
   roots.length?t('Root','Racine')+' · '+roots.join(' / '):'','Nour · GTAF · Quranic Arabic Corpus'].filter(Boolean).join('\n');
  if(navigator.share){
   try{await navigator.share({title:ref,text:value});return}
   catch(error){if(error.name==='AbortError')return}
  }
  if(!dialog.open)return;
  const copied=()=>{output.textContent=t('Word details copied.','Détails du mot copiés.')};
  try{await navigator.clipboard.writeText(value);copied();return}catch{}
  if(!dialog.open)return;
  const area=document.createElement('textarea');
  area.value=value;area.readOnly=true;area.rows=6;area.setAttribute('aria-label',t('Word details','Détails du mot'));
  output.textContent=t('Copy this text to share it.','Copiez ce texte pour le partager.');
  output.append(area);area.focus();area.select();
  try{if(document.execCommand('copy'))copied()}catch{}
 }
 dialog.onclick=e=>{
  e.stopPropagation();
  const btn=e.target.closest('[data-wact]');
  if(!btn){
   if(e.target===dialog){
    const box=dialog.getBoundingClientRect();
    if(e.clientX<box.left||e.clientX>box.right||e.clientY<box.top||e.clientY>box.bottom)dismissWord()
   }
   return
  }
  switch(btn.dataset.wact){
   case 'close':dismissWord();break;
   case 'listen':pauseReciter();stopVoice();player.play();break;
   case 'audio':audioPanel(s);break;
   case 'device':pauseReciter();player.stop();play();break;
   case 'system':pauseReciter();player.stop();play(true);break;
   case 'share':void shareWord();break;
   case 'more':{
    const details=find('#wordDetails');
    details.hidden=!details.hidden;btn.setAttribute('aria-expanded',String(!details.hidden));
    btn.querySelector('span').textContent=details.hidden?more:t('Less detail','Réduire');
    if(!details.hidden)find('.word-scroll').scrollTop=btn.offsetTop-8;
    else{stopVoice();find('.word-scroll').scrollTop=0}
    break
   }
  }
 };
 dialog.onkeydown=e=>e.stopPropagation();
 dialog.oncancel=e=>{e.preventDefault();dismissWord()};
 dialog.onclose=()=>{if(activeWord?.dialog===dialog)dismissWord()};
 const handle=find('.word-head');
 handle.onpointerdown=e=>{if(e.pointerType==='touch'&&!e.target.closest('button')){startY=e.clientY;handle.setPointerCapture(e.pointerId)}};
 handle.onpointerup=e=>{if(startY!==null&&e.clientY-startY>54)dismissWord();startY=null};
 handle.onpointercancel=()=>{startY=null};
 activeWord={dialog,el,stop,stopVoice};el.classList.add('lit');
 document.body.appendChild(dialog);dialog.showModal();
}

