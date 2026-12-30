;(()=>{
 const launch=$('#workspaceSearch');
 launch.innerHTML=icon('search',18)+'Search<kbd>Ctrl K</kbd>';
 const fold=x=>String(x).normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
 const months='january february march april may june july august september october november december'.split(' ');
 const words=x=>(fold(x).match(/[\p{L}\p{N}]+/gu)||[]).map(t=>months.includes(t)?t.slice(0,3):t);
 const dates=d=>d&&calendarDay(d)?d+' '+calFmt(d,{month:'long',day:'numeric',year:'numeric'}):d;
 // Rebuild from active data on open. Never index file contents, saved accounts or URLs.
 function collect(){
  const items=[];
  function add(kind,key,title,parts=[],id,meta=''){
   const body=parts.filter(Boolean).join(' · ').replace(/[\s\uFFFC]+/g,' ');
   items.push({kind,key,id,title,meta,body,name:fold(title),hay:fold([meta,body].join(' '))});
  }
  for(const t of notebook.topics)add('Notes','roadmap',t.title,[t.text,...(t.styles||[]).map(x=>x[2].media?.name),...(t.board?.boxes||[]).map(b=>b.text||b.name)],t.id);
  for(const e of [...calendarEntries()].sort(calSort)){
   const status=e.done?'Done':calWaiting(e)?'Waiting':'Open';
   add('Events','calendar',e.title,[e.note,calendarLabel(e),dates(e.date),e.follow&&'Follow up '+dates(e.follow),...e.files.map(f=>f.name)],e.id,calFmt(e.date,{month:'short',day:'numeric',year:'numeric'})+' · '+status);
  }
  for(const [key,list] of [['projects',s.projects],['debt',s.debts]])
   list.forEach((r,i)=>add('Plan',key,r.name,[r.note,r.due,r.from,r.done,r.balance,r.cost],i,tabs[key]));
  for(const [key,title] of Object.entries(tabs))if(key!=='solar')add('Pages',key,title,key==='budget'?['budget expenses spending']:key==='invest'?['Road to Thiès · Halal · Zakat · Zackat · protect investments · years · return · placement · rendement']:[]);
  for(const [key,[title,group,,desc]] of Object.entries(workApps))add('Apps',key,title,[desc],undefined,group);
  const links=typeof homeEntries==='function'?homeEntries():[];
  if(typeof solarLinked==='function'&&solarLinked())
   add('Apps','solar',tabs.solar,[...links.filter(l=>l.url==='#solar').map(l=>l.label),'Panels and batteries','Énergie solaire'],undefined,'Road to Thiès');
  for(const l of links){
   if(l.url==='#what-if')add('Apps','what-if',l.label,fold(l.label)==='what-if calculator'?[]:['What-If Calculator'],l.id,'Notebook');
   else if(l.url==='#tm-budget')add('Apps','tm-budget',l.label,fold(l.label)==='tm budget'?[]:['TM Budget'],l.id,'Notebook');
   else if(l.url==='#nour')add('Apps','nour',l.label,['Nour Quran','Coran','Tafsir','Tajweed'],l.id,'Notebook');
   else if(l.url!=='#solar')add('Links','home',l.label,[],l.id,homeGroups[l.group][0]);
  }
  return items;
 }
 function rank(item,terms,phrase){
  let score=item.name===phrase?100:item.name.startsWith(phrase)?50:item.name.includes(phrase)?25:0;
  for(const term of terms){
   if(item.name.includes(term))score+=10;
   else if(!item.hay.includes(term))return -1;
  }
  return score+(item.hay.includes(phrase)?5:0);
 }
 // Map normalized matches back to UTF-16 offsets, including accented text and emoji.
 function spans(str,terms){
  if(!terms.length||!str)return [];
  const text=fold(str),matches=[];
  for(const term of terms){
   let at=text.indexOf(term);
   while(at>=0&&matches.length<120){
    matches.push([at,at+term.length]);at=text.indexOf(term,at+term.length);
   }
  }
  matches.sort((a,b)=>a[0]-b[0]||b[1]-a[1]);
  if(text.length===str.length)return matches;
  const offsets=[];let pos=0;
  for(const ch of str){for(let j=0;j<fold(ch).length;j++)offsets.push(pos);pos+=ch.length}
  offsets.push(pos);
  return matches.map(([a,b])=>[offsets[a],offsets[b]]);
 }
 function snippet(str,terms,trim=false){
  const hits=spans(str,terms);
  const start=trim?Math.max(0,(hits[0]?.[0]||0)-34):0;
  const end=trim?Math.min(str.length,start+155):str.length;
  let out=start?'…':'',at=start;
  for(const [a,b] of hits){
   if(a<at||a>=end)continue;
   out+=escapeHTML(str.slice(at,a))+'<mark>'+escapeHTML(str.slice(a,b))+'</mark>';at=b;
  }
  return out+escapeHTML(str.slice(at,end))+(end<str.length?'…':'');
 }
 function locate(terms){
  const root=$('#personalNote');if(!root)return;
  const box=[...document.querySelectorAll('.ff-box')].find(el=>spans(el.querySelector('textarea')?.value||el.querySelector('img')?.alt,terms).length);
  if(box){
   box.scrollIntoView({block:'center',inline:'center'});
   box.animate([{background:'#ffeca5'},{background:'transparent'}],3200);
   return;
  }
  const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT),ranges=[];
  while(walker.nextNode()&&ranges.length<100){
   const node=walker.currentNode;
   for(const [a,b] of spans(node.data,terms)){
    const r=new Range();r.setStart(node,a);r.setEnd(node,b);ranges.push(r);
   }
  }
  if(!ranges.length){root.scrollIntoView({block:'nearest'});return}
  const hit=ranges[0],rect=root.getBoundingClientRect();
  root.scrollTop+=hit.getBoundingClientRect().top-rect.top-root.clientHeight/3;
  hit.startContainer.parentElement.scrollIntoView({block:'center'});
  if(window.Highlight&&CSS.highlights){
   const group=new Highlight(...ranges);
   CSS.highlights.set('workspace-match',group);
   setTimeout(()=>{if(CSS.highlights.get('workspace-match')===group)CSS.highlights.delete('workspace-match')},6000);
  }
 }
 function go(item,terms){
  const {key,id,kind}=item;
  setNav(false);
  if(key==='solar'&&(typeof solarLinked!=='function'||!solarLinked())){toast('That shortcut changed. Search again.');return}
  if(key==='what-if'||key==='tm-budget'||key==='nour'){
   if(!homeEntries().some(l=>l.id===id&&l.url==='#'+key&&l.label===item.title)){
    toast('That shortcut changed. Search again.');return;
   }
   if(key==='nour'&&view==='roadmap'){void openNour();return}
   location.hash='#'+key;return;
  }
  if(kind==='Links'){
   const link=homeEntries().find(l=>l.id===id&&l.label===item.title);
   if(!link){toast('That shortcut changed. Search again.');return}
   if(id==='banks')homeList('Banking');
   else if(link.url.startsWith('#'))location.hash=link.url;
   else window.open(link.url,'_blank','noopener,noreferrer');
   return;
  }
  if(kind==='Notes')notebook.selected=id;
  if(kind==='Events'){cal.mode='today';calJump(calGet(id));window.scrollTo(0,0);return}
  function focus(){
   if(view!==key)return;
   if(kind==='Notes')locate(terms);
   if(kind==='Plan'){
    const btn=$('[data-act="'+(key==='projects'?'project':'debt')+':'+id+'"]');
    btn?.scrollIntoView({block:'center'});btn?.focus({preventScroll:true});
    btn?.closest('tr')?.animate([{background:'#ffeda4'},{background:'transparent'}],2400);
   }
  }
  if(location.hash==='#'+key){render();window.scrollTo(0,0);focus()}
  else {window.addEventListener('hashchange',focus,{once:true});location.hash=key}
 }
 function spokenQuery(text){
  const raw=text.trim().replace(/[.?!。]+$/u,'').trim();
  return (raw.replace(/^(?:please\s+)?(?:find(?: me)?|search(?: for)?|show me|look up|(?:re)?cherche(?:r|z)?|trouve(?:r|z)?|montre-moi)\s+(?:(?:my|the|mon|ma|mes|le|la|les)\s+)?/i,'').trim()||raw).slice(0,120);
 }
 function setupVoice(dialog,input,paint,stale){
  const mic=dialog.querySelector('#voiceToggle'),language=dialog.querySelector('#voiceLang'),hint=dialog.querySelector('#voiceHint');
  let active=null,timeout;
  const Speech=window.SpeechRecognition||window.webkitSpeechRecognition;
  const auto=bilingualSearch.supported();
  let manual=dictationLanguage;
  if(auto)language.prepend(new Option('Auto · EN / FR','auto'));
  try{
   const pref=localStorage.getItem('workspace.searchLanguage');
   if(voiceLanguages.includes(pref))manual=pref;
   autoConsent=autoConsent||localStorage.getItem('workspace.autoConsent')==='yes';
   language.value=auto&&localStorage.getItem('workspace.voiceMode')!=='manual'?'auto':manual;
  }catch{language.value=auto?'auto':manual}
  function saveMode(){
   const local=language.value==='auto';
   if(!local)manual=language.value;
   try{
    localStorage.setItem('workspace.voiceMode',local?'auto':'manual');
    localStorage.setItem('workspace.searchLanguage',manual);
   }catch{}
   status(local?'English or French · on device':'');
  }
  language.onchange=saveMode;
  function status(message){
   mic.innerHTML=icon(active?'stop':'mic',19)+(active?'Stop':'Speak');
   mic.setAttribute('aria-pressed',String(!!active));
   language.disabled=!!active;
   hint.textContent=message;
  }
  function cancel(message=''){
   const rec=active;active=null;clearTimeout(timeout);
   if(rec)try{rec.abort()}catch{}
   status(message);
  }
  function toggle(){
   if(active){
    if(language.value==='auto'&&active.stop())return;
    cancel();return;
   }
   if(language.value==='auto'){
    if(!autoConsent){
     if(!window.confirm('Enable automatic English and French voice search? Download about 66 MB on this device. Audio stays on the device. Use Wi-Fi if possible. Cancel to keep manual search.')){
      language.value=manual;saveMode();status('Manual mode. Tap Speak or select Auto later.');return;
     }
     autoConsent=true;
     try{localStorage.setItem('workspace.autoConsent','yes')}catch{}
    }
    const session=bilingualSearch.run(status,(message,text)=>{
     active=null;
     if(text===undefined)return status(message);
     const query=spokenQuery(text);
     if(!query)return status('No words recognized. Try a longer phrase.');
     input.value=query;paint();status(message+' · Edit or select a result.');
    },()=>active===session&&dialog.open&&!stale()&&!document.hidden);
    active=session;return;
   }
   if(!Speech){status('Voice unavailable here. Type or use your keyboard microphone.');input.focus();return}
   if(dictationSession){status('Finish dictation before starting voice search.');return}
   if(!consent){
    if(!window.confirm('Your browser may send audio to its speech service. Voice search uses the words only for this search. Start listening?'))return;
    consent=true;
    try{localStorage.setItem('workspace.searchConsent','yes')}catch{}
   }
   let rec,heard=false;
   const current=()=>active===rec&&dialog.open&&!stale()&&!document.hidden;
   try{
    rec=new Speech();active=rec;
    rec.lang=language.value;rec.continuous=false;rec.interimResults=true;rec.maxAlternatives=1;
    status('Starting microphone…');
    rec.onstart=()=>{if(current())status('Listening…')};
    rec.onresult=e=>{
     if(!current())return;
     const results=Array.from(e.results);
     const query=spokenQuery(results.map(r=>r[0]?.transcript||'').join(' '));
     if(!query)return;
     heard=true;input.value=query;paint();
     if(results.at(-1)?.isFinal)cancel('Select a result or speak again.');
    };
    rec.onerror=e=>{
     if(!current())return;
     const messages={'not-allowed':'Allow microphone access for this site or type your search.',
      'service-not-allowed':'Speech service blocked. Try keyboard voice typing.',
      'audio-capture':'Microphone unavailable. Check your microphone settings.',
      'no-speech':'No speech detected. Tap Speak to retry.',
      'network':'Speech service unavailable. Check your connection or type.',
      'language-not-supported':'Try the other language or type your search.'};
     cancel(messages[e.error]||'Voice search stopped. Try again or type.');
    };
    rec.onend=()=>{if(current())cancel(heard?'Select a result or speak again.':'No speech detected. Tap Speak to retry.')};
    timeout=setTimeout(()=>cancel('Listening stopped. Tap Speak to retry.'),20000);
    rec.start();
   }catch{cancel('Microphone unavailable. Try keyboard voice typing.')}
  }
  function visibility(){if(document.hidden)cancel()}
  document.addEventListener('visibilitychange',visibility);
  dialog.addEventListener('close',()=>{document.removeEventListener('visibilitychange',visibility);cancel()},{once:true});
  input.addEventListener('input',()=>cancel());
  mic.onclick=toggle;status(language.value==='auto'?'English or French · on device':Speech?'':'Use keyboard voice typing in this browser.');
  return toggle;
 }
 let consent=false,autoConsent=false;
 try{consent=localStorage.getItem('workspace.searchConsent')==='yes'}catch{}
 $('#workspaceVoice').innerHTML=icon('mic',22);
 $('#workspaceVoice').onclick=()=>open(true);
 function open(voice=false){
  if($('dialog[open]'))return;
  if(workspaceHasDraft()){
   toast('Finish your current edit before searching.');return;
  }
  if(dictationSession){toast('Stop dictation before searching.');return}
  const dialog=document.createElement('dialog');
  dialog.id='finder';dialog.setAttribute('aria-label','Search workspace');
  dialog.innerHTML='<div class="findEntry">'+icon('search',22)+'<input id="findQuery" type="search" autofocus autocomplete="off" spellcheck="false" maxlength="120" aria-label="Search workspace" placeholder="Type or speak…" role="combobox" aria-expanded="true" aria-controls="findList"><button aria-label="Close search">×</button></div><div class="findVoice"><button type="button" id="voiceToggle"></button><select id="voiceLang" aria-label="Voice search language"><option value="en-US">English</option><option value="fr-FR">Français</option></select><span id="voiceHint" role="status"></span></div><div class="findKinds"></div><div id="findCount" role="status"></div><div id="findList" role="listbox" aria-label="Search results"></div>';
  document.body.append(dialog);
  const input=$('#findQuery'),list=$('#findList'),filters=$('.findKinds'),source=collect();
  const owner=cloudUser?.id,book=notebook,plan=s;
  let kind='All',active=0,rows=[],terms=[];
  function stale(){return notebook!==book||plan!==s||cloudUser?.id!==owner}
  const observer=new MutationObserver(()=>{if(stale())dialog.close()});
  observer.observe($('#page'),{childList:true});
  dialog.onclose=()=>{observer.disconnect();dialog.remove()};
  dialog.querySelector('button').onclick=()=>dialog.close();
  dialog.onclick=e=>{if(e.target===dialog)dialog.close()};
  function select(index){
   list.children[active]?.setAttribute('aria-selected','false');
   active=index;
   const el=list.children[index];
   if(!el){input.removeAttribute('aria-activedescendant');return}
   el.setAttribute('aria-selected','true');input.setAttribute('aria-activedescendant',el.id);
   el.scrollIntoView({block:'nearest'});
  }
  function paint(){
   const phrase=fold(input.value.trim());
   terms=[...new Set(words(phrase))];
   const hits=source.map(item=>({item,score:rank(item,terms,phrase)})).filter(h=>h.score>=0).sort((a,b)=>b.score-a.score).map(h=>h.item);
   filters.innerHTML=['All','Notes','Events','Plan','Links','Apps','Pages'].map(k=>'<button aria-pressed="'+(kind===k)+'">'+k+'</button>').join('');
   rows=hits.filter(r=>kind==='All'||r.kind===kind);
   $('#findCount').textContent=rows.length?rows.length+' result'+(rows.length===1?'':'s'):'No matches. Try fewer words or select All.';
   list.innerHTML=rows.map((r,i)=>'<div role="option" id="find-'+i+'" data-index="'+i+'"><span>'+r.kind+'</span><div><strong>'+snippet(r.title,terms)+'</strong> <small>'+escapeHTML(r.meta)+'</small>'+(r.body?'<p>'+snippet(r.body,terms,true)+'</p>':'')+'</div></div>').join('');
   list.scrollTop=0;select(0);
  }
  function choose(i){
   if(!rows[i])return;
   dialog.close();if(!stale())go(rows[i],terms);
  }
  filters.onclick=e=>{if(e.target.matches('button')){kind=e.target.textContent;paint();input.focus()}};
  list.onclick=e=>{const el=e.target.closest('[data-index]');if(el)choose(+el.dataset.index)};
  input.oninput=paint;
  input.onkeydown=e=>{
   if(e.isComposing)return;
   if(e.key==='Escape'){e.preventDefault();dialog.close();return}
   if(e.key==='Enter'){e.preventDefault();choose(active)}
   if(rows.length&&['ArrowUp','ArrowDown'].includes(e.key)){
    e.preventDefault();select((active+(e.key==='ArrowDown'?1:-1)+rows.length)%rows.length);
   }
  };
  const speak=setupVoice(dialog,input,paint,stale);
  if(voice===true)dialog.querySelector('#voiceToggle').autofocus=true;
  input.autofocus=voice!==true;
  dialog.showModal();paint();
  if(voice===true)speak();else input.focus();
 }
 launch.onclick=open;
 document.addEventListener('keydown',e=>{
  if(e.defaultPrevented||e.isComposing||e.altKey||e.shiftKey)return;
  if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'&& !$('dialog[open]')){e.preventDefault();open()}
 });
})();
