// Loaded inside the isolated reader. The prompt is built entirely on the
// device. Never pass the Notebook session, settings, or reading record.
function askButton(s,v,kind){
 const taf=kind==='tafsir',label=t('Ask ChatGPT','Demander à ChatGPT');
 const title=label+' · '+(taf?'Tafsir · ':'')+(v?s+':'+v:sr()+' '+M[s-1].name);
 return `<button type="button" class="ask-btn ask-${kind}" data-act="${taf?'askTafsir':'ask'}:${s}:${v}" title="${esc(title)}" aria-label="${esc(title)}"><svg viewBox="0 0 24 24" width="18" height="18" stroke="currentColor" fill="none" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 4H6a3 3 0 0 0-3 3v13l4-3h10a3 3 0 0 0 3-3v-2M7 10h3m-3 3h7M17 2c.4 3.1 1.9 4.6 5 5-3.1.4-4.6 1.9-5 5-.4-3.1-1.9-4.6-5-5 3.1-.4 4.6-1.9 5-5Z"/></svg><span>${kind==='ayah'?'ChatGPT':label}</span></button>`
}

function askPrompt(s,v,scope,intent,question){
 const m=M[s-1],whole=scope==='surah',taf=scope==='tafsir';
 const ref=whole?s+':1–'+m.count:s+':'+v;
 const topic=sr()+' '+m.name+' ('+t('Quran','Coran')+' '+ref+')';
 const input=[topic],passage=taf?tafForPrompt(s,v):null;
 if(!whole){
  const [arabic,french,english]=QURAN[s-1][v-1];
  input.push(arabic);
  if(['fr','both'].includes(pref.translation))input.push('Muhammad Hamidullah (FR) — '+french);
  if(['en','both'].includes(pref.translation))input.push('Saheeh International (EN) — '+english);
  if(taf){
   const {name,lang,range,text}=passage;
   const coverage=range===ref?'':' · '+range;
   input.push('Tafsir · '+name+coverage+' ('+lang.toUpperCase()+') — '+text);
  }
 }
 const task=intent==='question'?
  t('Answer my question about this '+(taf?'tafsir':whole?'surah':'ayah')+' directly.',
    'Réponds directement à ma question sur '+(taf?'ce tafsir':whole?'cette sourate':'ce verset')+'.'):
  whole?(intent==='deepen'?
   t('Explore the structure of this surah, how its themes connect, and related passages elsewhere in the Quran. End with two questions for reflection.',
     'Approfondis la structure de cette sourate, les liens entre ses thèmes et les passages coraniques associés. Termine par deux questions de réflexion.'):
   t('Explain the main message of this whole surah. Outline its sections with verse ranges and describe how the opening and conclusion connect.',
     'Explique le message de cette sourate entière. Présente ses parties avec les numéros des versets et relie le début à la conclusion.')):
  taf?(intent==='deepen'?
   t('Examine this commentary from '+passage.name+'. Compare its interpretation with another named, reliable tafsir. Cite the relevant passages and note any differences or uncertainty.',
     'Approfondis ce commentaire ('+passage.name+'). Compare-le avec un autre tafsir reconnu et identifié. Cite les passages pertinents et précise les divergences ou incertitudes.'):
   t('Explain this passage from '+passage.name+' in plain language. Connect the commentary to the Arabic wording and surrounding verses.',
     'Explique simplement ce passage ('+passage.name+'). Relie le commentaire aux mots arabes et aux versets voisins.')):
  intent==='deepen'?
   t('Study this ayah in depth. Examine key Arabic terms, its role in the surah and connections with other ayahs. End with two questions for reflection.',
     'Étudie ce verset en profondeur. Examine les mots arabes clés, sa place dans la sourate et les versets associés. Termine par deux questions de réflexion.'):
   t('Explain this ayah in plain language, its immediate context, key Arabic terms and main lesson.',
     'Explique simplement ce verset, son contexte immédiat, les mots arabes clés et son enseignement principal.');
 return [task,question&&t('My question — ','Ma question — ')+question,
  t('Reply in English. Cite Quran references and reliable tafsir sources. Distinguish the text, interpretation and personal reflection. Flag uncertainty and avoid unsupported claims.',
    'Réponds en français. Cite les références coraniques et les sources de tafsir fiables. Distingue le texte, le commentaire et la réflexion personnelle. Signale les incertitudes, sans rien inventer.'),
  ...input].filter(Boolean).join('\n\n')
}

function askChat(s,v,fromTafsir){
 if(!Number.isInteger(s)||!M[s-1]||!Number.isInteger(v)||v<0||v>COUNTS[s-1]||$('askGpt')?.open)return;
 stopAuto();dismissWord();
 const dlg=document.createElement('dialog');
 dlg.id='askGpt';dlg.setAttribute('aria-labelledby','askTitle');
 const options=v?{ayah:ay()+' '+s+':'+v,tafsir:'Tafsir · '+s+':'+v,surah:t('Entire surah','Sourate entière')}:{surah:t('Entire surah','Sourate entière')};
 const modes={analyze:t('Analyze','Analyser'),question:t('Question','Question'),deepen:t('Go deeper','Approfondir')};
 const base='https://chatgpt.com/';
 dlg.innerHTML=`<div class="title row split"><h2 id="askTitle">${t('Ask ChatGPT','Demander à ChatGPT')}</h2>
  <button class="tool" id="askClose" aria-label="${t('Close','Fermer')}">${icon('x')}</button></div>
  <div class="inside">
   <div class="row split ask-context"><strong>${s}. ${esc(M[s-1].name)}</strong>
   <select id="askScope" aria-label="${t('Study material','Passage à étudier')}" ${v?'':'disabled'}>${Object.entries(options).map(([k,name])=>'<option value="'+k+'">'+name+'</option>').join('')}</select></div>
   <div class="segment" role="group" aria-label="${t('Study mode','Type d’étude')}">${Object.entries(modes).map(([k,title])=>'<button type="button" data-intent="'+k+'">'+title+'</button>').join('')}</div>
   <div class="block"><label for="askQuestion" id="askLabel"></label>
    <textarea id="askQuestion" dir="auto" autocomplete="off" rows="2" placeholder="${t('What would you like to understand?','Que souhaitez-vous comprendre ?')}"></textarea></div>
   <div class="block"><label for="askPreview">${t('Prompt preview','Aperçu de la demande')}</label>
    <textarea id="askPreview" readonly rows="5" dir="auto" spellcheck="false"></textarea></div>
   <small id="askHint"></small>
   <small id="askStatus" role="status"></small>
   <div class="ask-actions"><button class="linebtn" id="askCopy">${icon('copy',17)} ${t('Copy','Copier')}</button>
   <a class="primary" id="askOpen" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer"></a></div>
  </div>`;
 document.body.append(dlg);
 const pick=id=>dlg.querySelector('#ask'+id);
 const q=pick('Question'),preview=pick('Preview'),send=pick('Open'),copy=pick('Copy'),scope=pick('Scope'),status=pick('Status');
 const buttons=dlg.querySelectorAll('[data-intent]');
 scope.value=fromTafsir?'tafsir':v?'ayah':'surah';
 let intent='analyze',link='',long=false;
 const label=()=>t('Open ChatGPT','Ouvrir ChatGPT');
 function refresh(){
  const offline=navigator.onLine===false;
  const question=q.value.trim(),need=intent==='question'&&!question;
  for(const b of buttons){
   const on=b.dataset.intent===intent;
   b.classList.toggle('on',on);b.setAttribute('aria-pressed',String(on))
  }
  pick('Label').textContent=intent==='question'?t('Your question','Votre question'):t('Your question (optional)','Votre question (facultative)');
  q.required=intent==='question';
  preview.value=need?'':askPrompt(s,v,scope.value,intent,question);
  preview.scrollTop=0;
  const url=new URL(base);
  url.searchParams.set('q',preview.value);
  long=url.href.length>5000;
  link=long?base:url.href;
  send.textContent=label()+' ↗';
  send.setAttribute('aria-disabled',String(offline||need));
  if(offline||need)send.removeAttribute('href');else send.href=base;
  copy.disabled=need;
  pick('Hint').textContent=offline?t('Offline. Copy the prompt now and paste it in ChatGPT when connected.','Hors ligne. Copiez la demande et collez-la dans ChatGPT une fois connecté.'):
   need?t('Enter your question to prepare the prompt.','Saisissez votre question pour préparer la demande.'):
   long?t('Long passage. Copy the full prompt, then open ChatGPT and paste it.','Passage long. Copiez la demande entière, ouvrez ChatGPT et collez-la.'):
   t('ChatGPT may send this prompt immediately. The link can appear in browser history. If the chat opens blank, copy and paste the preview.',
     'Le lien vers ChatGPT contient cet aperçu et peut rester dans l’historique. L’envoi peut être immédiat. Si la page est vide, copiez et collez la demande.');
  status.textContent=''
 }
 function selectPrompt(){preview.focus();preview.select();preview.setSelectionRange(0,preview.value.length)}
 async function copyPrompt(){
  if(copy.disabled)return;
  const text=preview.value;
  let ok=false;
  try{await navigator.clipboard.writeText(text);ok=true}catch{
   if(!dlg.open||text!==preview.value)return;
   selectPrompt();
   try{ok=document.execCommand('copy')}catch{}
  }
  if(dlg.open&&text===preview.value)status.textContent=ok?t('Prompt copied. Paste it in ChatGPT.','Demande copiée. Collez-la dans ChatGPT.'):
    t('Select and copy the preview, then paste it in ChatGPT.','Sélectionnez et copiez l’aperçu, puis collez-le dans ChatGPT.')
 }
 for(const b of buttons)b.onclick=()=>{intent=b.dataset.intent;refresh();if(intent==='question')q.focus()};
 scope.onchange=refresh;q.oninput=refresh;copy.onclick=copyPrompt;
 send.onclick=e=>{
  if(!preview.value||navigator.onLine===false){e.preventDefault();refresh();return}
  // A real link preserves a user-initiated navigation in the sandbox. No
  // question appears in a URL until Open is pressed, even while typing.
  send.href=link;
  setTimeout(()=>{if(dlg.open&&send.hasAttribute('href'))send.href=base},0)
 };
 pick('Close').onclick=()=>dlg.close();
 dlg.addEventListener('keydown',e=>e.stopPropagation());
 dlg.addEventListener('click',e=>{
  e.stopPropagation();
  if(e.target!==dlg)return;
  const r=dlg.getBoundingClientRect();
  if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dlg.close()
 });
 const wake=()=>{if(dlg.open)refresh()};
 addEventListener('online',wake);addEventListener('offline',wake);
 dlg.onclose=()=>{
  removeEventListener('online',wake);removeEventListener('offline',wake);
  dlg.remove()
 };
 refresh();dlg.showModal()
}
