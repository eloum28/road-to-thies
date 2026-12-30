// A separate modal keeps the verse, Tafsir or word-by-word panel in place.
let activeWord=null;
function wordCredits(){
 return `<div class="block"><h3>${t('Word analysis','Analyse des mots')}</h3>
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
 const listen=t('Listen with an offline Arabic voice','Écouter avec une voix arabe hors ligne');
 const more=t('More details','Plus de détails');
 dialog.innerHTML=`<header class="word-head"><h2 id="wordHeading">${esc(ref)}</h2>
  <button type="button" class="tool" data-wact="close" aria-label="${t('Close','Fermer')}" autofocus>${icon('x')}</button></header>
 <div class="word-scroll">
  <section class="word-card">
   <div class="word-legend">${legend}</div>
   <div class="ar word-main" lang="ar" dir="rtl">${scriptWord(text,segments||esc(text))}</div>
   <div class="word-meaning" lang="${lang}">${glossText(w,lang)}</div>
   <div class="word-bottom"><dl>${field(t('Lemma','Lemme'),lemmas)}${field(t('Root','Racine'),roots)}</dl>
    <button type="button" data-wact="listen" aria-label="${listen}" title="${listen}">${sound}</button>
   </div>
   <small role="status" class="word-audio"></small>
  </section>
  <button class="word-action" data-wact="more" aria-expanded="false" aria-controls="wordDetails">${icon('study')}<span>${more}</span>${icon('down',17)}</button>
  <section id="wordDetails" hidden>
   ${breakdown}
   ${rules.length?`<div class="word-rules"><b>Tajweed</b>${rules.map(r=>`<span><i class="tj-${tajRules[r][0]}"></i>${esc(ruleTitle(r))}</span>`).join('')}</div>`:''}
   <small>${t('Grammar','Grammaire')} · Quranic Arabic Corpus 0.4<br>${t('Meaning','Sens')} · Greentech Apps Foundation</small>
  </section>
  <button class="word-action" data-wact="share">${share}<span>${t('Share','Partager')}</span></button>
  <div class="word-share" role="status"></div>
 </div>
 <button type="button" class="word-close" data-wact="close">${t('Close','Fermer')}</button>`;
 const find=sel=>dialog.querySelector(sel);
 let playing=null,startY=null;
 function stop(){
  if(playing){playing=null;window.speechSynthesis?.cancel()}
 }
 function speak(){
  const msg=find('.word-audio'),synth=window.speechSynthesis;
  if(playing){stop();msg.textContent='';return}
  const unavailable=()=>{playing=null;msg.textContent=t('Install an offline Arabic voice on this device to hear the word.','Installez une voix arabe hors ligne sur cet appareil pour écouter le mot.')};
  try{
   const voice=synth?.getVoices().find(v=>v.localService&&/^ar(?:-|_|$)/i.test(v.lang));
   if(!voice){unavailable();return}
   const utterance=new SpeechSynthesisUtterance(text);
   utterance.voice=voice;utterance.lang=voice.lang;utterance.rate=.8;
   utterance.onend=()=>{if(playing===utterance){playing=null;msg.textContent=''}};
   utterance.onerror=()=>{if(playing===utterance)unavailable()};
   msg.textContent=t('Device voice · Tap to stop','Voix de l’appareil · Appuyez pour arrêter');
   playing=utterance;synth.speak(utterance)
  }catch{unavailable()}
 }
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
   case 'listen':speak();break;
   case 'share':void shareWord();break;
   case 'more':{
    const details=find('#wordDetails');
    details.hidden=!details.hidden;btn.setAttribute('aria-expanded',String(!details.hidden));
    btn.querySelector('span').textContent=details.hidden?more:t('Less detail','Réduire');
    if(!details.hidden)find('.word-scroll').scrollTop=btn.offsetTop-8;
    else find('.word-scroll').scrollTop=0;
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
 activeWord={dialog,el,stop};el.classList.add('lit');
 document.body.appendChild(dialog);dialog.showModal();
 try{window.speechSynthesis?.getVoices()}catch{}
}

