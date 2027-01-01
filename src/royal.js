// Private, versioned book assets. Only a digest and the Notebook adapter ship publicly.
const royalDigest='741837f569bd7bb11dd8e6bef631629d51eef37ffbee98bdb7c133621ffad9c0';
const royalBookmarkCode="function royalBookmarks(){\n const d=document.createElement('dialog');d.id='royalMarks';d.setAttribute('aria-label','Bookmarks');document.body.append(d);\n const css=document.createElement('style');css.textContent=`body.book header .nav #royalShelf.keep{flex:none;gap:7px;height:38px;padding:0 12px;border:1px solid #f7e4ab;border-radius:13px;color:#093e35;background:linear-gradient(120deg,#fff0c0,#edc574);box-shadow:inset 0 1px #fff9,0 2px 5px #001d1926;position:relative;white-space:nowrap}\n #royalShelf svg{width:18px;height:21px;fill:currentColor;stroke-width:1}\n #royalShelf b{background:#06473d;color:white;font:600 12px/20px system-ui;min-width:20px;border-radius:14px;padding:0 3px}\n #royalShelf:active{transform:translateY(1px)}\n @media(max-width:680px){body.book header .nav #royalShelf.keep{padding:0 8px;gap:3px;font-size:12px}#royalShelf span{display:none}}\n @media(max-width:430px){body.book header .nav #royalShelf.keep{padding:0 10px;margin-right:4px}#royalShelf b{position:absolute;right:-7px;top:-4px;font:600 10px/16px system-ui;min-width:16px;box-shadow:0 0 0 1px #ffe8a6}}\n #royalMarks>.row:first-child{margin:-18px -18px 14px;padding:14px 18px;background:linear-gradient(115deg,#074e42,#06352e);border-bottom:3px solid #dfbb70;color:#ffe5a5}\n #royalMarks>.row:first-child button{color:white;border-color:#ffffff55;background:#ffffff12;min-height:36px;padding:6px 14px}\n #royalMarks .entry summary{color:#126152}\n #royalMarks{width:min(420px,88vw);max-height:82dvh;box-sizing:border-box;overflow:auto;border:1px solid #bc9957;border-radius:20px;padding:18px;background:white;color:#103e34;font:15px system-ui}\n #royalMarks button,#royalMarks select{background:white;color:#12483c;border:1px solid #cadbd5;padding:11px;border-radius:11px;font:inherit;min-height:44px;min-width:0;white-space:normal}\n #royalMarks .row{display:flex;gap:7px;margin:7px 0;align-items:center}#royalMarks .row>:first-child{flex:1;text-align:left}\n #royalMarks .pick{display:grid;grid-template-columns:1fr 1fr;gap:7px;margin:12px 0}\n #royalMarks button.on{background:#075144;color:white;border-color:#075144}\n #royalMarks .categories{display:grid;grid-template-columns:repeat(4,1fr);gap:3px;margin:18px 0 10px;border-bottom:1px solid #bbcec7}\n #royalMarks .categories button{border:0;border-bottom:3px solid transparent;border-radius:0;padding:7px 0;font-size:13px}\n #royalMarks .categories button.on{background:#e9f6f1;color:#074537;font-weight:bold;border-color:#08765c}\n #royalMarks .entry{border-bottom:1px solid #dae4df;padding-bottom:12px;margin-bottom:10px}\n #royalMarks .entry summary{cursor:pointer;color:#075144;font-size:14px;padding:7px 2px;overflow-wrap:anywhere}\n #royalMarks textarea{display:block;width:100%;box-sizing:border-box;resize:vertical;min-height:96px;background:#f8fcfa;border:1px solid #91bbae;border-radius:10px;color:#163d32;padding:10px;font:16px/1.45 system-ui;margin-bottom:5px}\n #royalMarks small{display:block;font-size:13px;opacity:.9}\n #royalMarks h2{font:26px Georgia;margin:0}#royalMarks select{width:100%}\n body.book #panBook .word.active,body.book #panBook .english.active,body.book #large .word.active,body.book #large .english.active{background:#c5ecdb!important;box-shadow:inset 0 -2px #268469}body.book #panBook .word.active.pinFocus,body.book #large .word.active.pinFocus,main .word.pinFocus{outline:2px solid #a37113!important;outline-offset:-2px;background:#fff0b8!important;border-radius:6px}\n dialog[open]{max-width:94vw!important;max-height:91dvh!important;box-sizing:border-box}\n `;document.head.append(css);\n let tab=0;state.pinNotes??={};let selected='',idx=0;\n const words=(s,n)=>[...document.querySelectorAll('main .word:not(.marker)[data-v=\"'+s+'-'+n+'\"]')];\n function focus(s,n,i){\n  document.querySelectorAll('.pinFocus').forEach(x=>x.classList.remove('pinFocus'));\n  selected=s+':'+n;idx=i;\n  const b=words(s,n)[i];if(b)b.classList.add('pinFocus');return b\n }\n document.querySelector('main').addEventListener('click',e=>{\n  const t=e.target.closest('[data-v]');if(!t)return;\n  const [s,n]=t.dataset.v.split('-').map(Number);focus(s,n,words(s,n).indexOf(t))\n },true);\n const row=(p,c='row')=>el('div',c,p);\n function button(p,label,fn){const b=el('button','',p,label);b.type='button';b.onclick=fn;return b}\n const verse=(s,n)=>pages[locations[s]?.[n]]?.find(v=>v[0]===s&&v[1]===n);\n const word=(v,i)=>v[3].slice(v[5][i][0],v[5][i+1]?.[0]??v[3].length).trim();\n state.pins=(state.pins||[]).filter(k=>target(k));\n function target(k){\n  const [type,s,n,i]=k.split(':').map(Number),v=verse(s,n||1);\n  if(type===0)return ['Page '+s,()=>{state.verse=null;go(s)}];\n  if(!v)return;\n  const name=M[s-1][0];\n  if(type===1)return ['Surah '+s+' · '+name,()=>jumpVerse(s,1)];\n  if(type===2)return [name+' '+s+':'+n,()=>jumpVerse(s,n)];\n  if(type===3&&v[5][i])return [name+' '+s+':'+n+' · Word '+(i+1)+' · '+word(v,i),()=>{\n   jumpVerse(s,n);requestAnimationFrame(()=>requestAnimationFrame(()=>focus(s,n,i)?.scrollIntoView({block:'center',inline:'center'})))\n  }]\n }\n const shelf=button(nav,'',openMarks);shelf.id='royalShelf';shelf.className='keep';shelf.setAttribute('aria-haspopup','dialog');shelf.setAttribute('aria-controls',d.id);\n shelf.innerHTML=save.innerHTML;el('span','',shelf,'Bookmarks');const tally=el('b','',shelf);\n progress.before(shelf);\n function refreshShelf(){\n  const total=state.pins.length+state.marks.length;\n  tally.textContent=total>99?'99+':String(total);\n  shelf.title='Bookmarks · '+total+' saved';shelf.setAttribute('aria-label',shelf.title)\n }\n refreshShelf();\n const noteBox=el('dialog','',document.body);noteBox.id='pagePinNote';noteBox.setAttribute('aria-label','Bookmark note');\n const ribbonStyle=el('style','',document.head);\n ribbonStyle.textContent=`\n body.book main .word.savedVerse{box-shadow:inset 0 -3px #098463}\n body.book main .word.savedWord{box-shadow:inset 0 -4px #c78a18;background-color:#ffe4a657}\n body.book main .word .pageRibbon{position:absolute;left:0;top:0;width:26px;height:30px;cursor:pointer!important;z-index:2;display:flex;align-items:flex-start;justify-content:flex-start}\n .pageRibbon:before{content:\"\";width:15px;height:21px;clip-path:polygon(0 0,100% 0,100% 100%,50% 74%,0 100%);background:#087558}\n .savedWord .pageRibbon:before{background:linear-gradient(110deg,#965d06,#e9b84c)}\n #pinWarning{width:min(370px,88vw);padding:22px;border-radius:18px;border:1px solid #d2b582;background:#fffdf7;color:#133e35;font:16px/1.45 system-ui}\n #pinWarning::backdrop{background:#001f1acc}\n #pinWarning h2{font:25px Georgia;margin:0 0 15px}\n #pinWarning p{color:#813524}\n #pinWarning .row{display:flex;gap:10px;flex-wrap:wrap}\n #pinWarning button{flex:auto;min-height:46px;border:1px solid #075144;color:white;background:#075144;padding:10px;border-radius:10px;font:600 15px system-ui}\n #pinWarning button:last-child{color:#922d20;background:white;border-color:#c67e74}\n #royalMarks button[data-noted=yes]::before,body.book main .pageRibbon[data-noted=yes]::after{content:\"\";display:inline-block;width:16px;height:16px;vertical-align:-2px;margin-right:5px;pointer-events:none;background:center/contain no-repeat url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 18 18'%3E%3Cpath d='M2 1H16V12L11 17H2Z' fill='%23fff2b9' stroke='%23714c12'/%3E%3Cpath d='M11 17V12H16M5 5H13M5 8H13M5 11H9' fill='none' stroke='%23714c12' stroke-width='1.4'/%3E%3C/svg%3E\")}\n body.book main .pageRibbon[data-noted=yes]::after{position:absolute;top:1px;left:1px;width:13px;height:13px}\n #pagePinNote{width:min(400px,88vw);border:1px solid #cead65;border-radius:20px;padding:20px;background:#fffef9;color:#113f35;font:16px system-ui}\n #pagePinNote::backdrop{background:#06292080}\n #pagePinNote h2{font:24px Georgia;margin:0 0 12px}\n #pagePinNote textarea{box-sizing:border-box;width:100%;padding:12px;min-height:160px;font:17px/1.55 system-ui;color:#173b34;background:white;border:1px solid #aac7ba;border-radius:10px;margin:12px 0}\n #pagePinNote button{border-radius:10px;padding:10px 18px;background:#075144;color:white;font:600 15px system-ui}\n #pagePinNote small{display:block;margin-bottom:12px}`;\n const warning=el('dialog','',document.body);warning.id='pinWarning';warning.setAttribute('role','alertdialog');warning.setAttribute('aria-labelledby','pinWarnTitle');warning.setAttribute('aria-describedby','pinWarnBody');\n warning.oncancel=e=>e.preventDefault();warning.onkeydown=e=>e.stopPropagation();\n function askRemoval(k,remove){\n  if(warning.open)return;\n  warning.replaceChildren();\n  const title=el('h2','',warning,'Remove bookmark?');title.id='pinWarnTitle';\n  const desc=el('div','',warning);desc.id='pinWarnBody';\n  el('strong','',desc,target(k)[0]);\n  el('p','',desc,state.pinNotes[k]?'This will delete the bookmark and your personal note. This cannot be undone.':'This will remove the bookmark from your saved list.');\n  const actions=row(warning);\n  const keep=button(actions,'Keep bookmark',()=>warning.close());keep.autofocus=true;\n  button(actions,state.pinNotes[k]?'Remove both':'Remove',()=>{if(warning.open){warning.close();remove()}});\n  warning.showModal();keep.focus({preventScroll:true})\n }\n function noteBadge(node,k,label){\n  const has=!!state.pinNotes[k]?.trim();\n  node.dataset.noted=has?'yes':'no';\n  node.setAttribute('aria-label',label+(has?' · Personal note saved':''))\n }\n function openNote(k){\n  const item=target(k);if(!item)return;\n  noteBox.replaceChildren();\n  el('h2','',noteBox,k.startsWith('2:')?'Ayah note':'Word note');\n  el('strong','',noteBox,item[0]);\n  const field=el('textarea','',noteBox);field.value=state.pinNotes[k]||'';field.dir='auto';field.placeholder='Add a personal note…';field.setAttribute('aria-label','Personal note');\n  const hint=el('small','',noteBox,'Changes save as you type.');\n  const done=button(noteBox,'Done',()=>noteBox.close());done.autofocus=true;\n  field.oninput=()=>{\n   if(field.value.trim())state.pinNotes[k]=field.value;else delete state.pinNotes[k];\n   decoratePins();\n   try{royalStorage.setItem('karim-standalone-v1',JSON.stringify(state));hint.textContent=royalHost?'Check sync status above.':'Saved on this device.'}\n   catch{hint.textContent='Could not save. Copy your note before leaving.'}\n  };\n  noteBox.showModal();done.focus({preventScroll:true})\n }\n function decoratePins(){\n  const saved=new Set(state.pins),indices={};\n  for(const cell of document.querySelectorAll('main .word[data-v]')){\n   const ref=cell.dataset.v.replace('-',':'),seal=cell.classList.contains('marker');\n   const i=indices[ref]||0;if(!seal)indices[ref]=i+1;\n   const ayah='2:'+ref,key=seal?ayah:'3:'+ref+':'+i;\n   cell.classList.toggle('savedVerse',saved.has(ayah));cell.classList.toggle('savedWord',!seal&&saved.has(key));\n   const old=cell.querySelector('.pageRibbon');\n   if(!saved.has(key)){old?.remove();continue}\n   const flag=old||el('span','pageRibbon',cell);flag.dataset.pin=key;flag.tabIndex=0;flag.setAttribute('role','button');\n   flag.title=seal?'Open ayah note':'Open word note';noteBadge(flag,key,flag.title+' · '+ref+(seal?'':' · '+(i+1)));\n   flag.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();e.stopPropagation();openNote(key)}}\n  }\n }\n const pinObserver=new MutationObserver(decoratePins);\n for(const id of ['frame','large'])pinObserver.observe($(id),{childList:true});\n decoratePins();\n window.addEventListener('pointerdown',e=>{if(e.target.closest('main .pageRibbon'))e.stopImmediatePropagation()},true);\n window.addEventListener('click',e=>{\n  const flag=e.target.closest('main .pageRibbon');if(!flag)return;\n  e.preventDefault();e.stopImmediatePropagation();if(!e.detail||performance.now()>=blockUntil)openNote(flag.dataset.pin)\n },true);\n noteBox.onkeydown=e=>e.stopPropagation();\n function draw(){\n  refreshShelf();\n  d.replaceChildren();\n  const [s,n]=state.verse||pages[state.p][0],v=verse(s,n);\n  let i=selected===s+':'+n&&v[5][idx]?idx:0;\n  const head=row(d);el('h2','',head,'Bookmarks');button(head,'Done',()=>d.close());\n  el('small','',d,M[s-1][0]+' · '+s+':'+n+' · Page '+state.p);\n  const box=row(d,'pick'),pickWord=el('select','',d);pickWord.setAttribute('aria-label','Choose word to bookmark');\n  v[5].forEach((w,j)=>pickWord.add(new Option((j+1)+' · '+word(v,j)+' — '+w[2],j)));pickWord.selectedIndex=i;\n  pickWord.onchange=()=>{focus(s,n,pickWord.selectedIndex);draw()};\n  function change(k,remove,confirmed=false){\n   if(remove&&!confirmed)return askRemoval(k,()=>change(k,true,true));\n   if(remove)delete state.pinNotes[k];\n   tab=+k[0];\n   if(k.startsWith('0:')){const p=+k.slice(2);state.marks=state.marks.filter(x=>x!==p);if(!remove)state.marks.unshift(p)}\n   else{state.pins=state.pins.filter(x=>x!==k);if(!remove)state.pins.unshift(k)}\n   persist();update();decoratePins();draw()\n  }\n  const all=[...state.pins,...state.marks.map(x=>'0:'+x)];\n  const choices=new Map();\n  for(const [key,title] of [['0:'+state.p,'Page '+state.p],['1:'+s,'Surah '+s],['2:'+s+':'+n,'Ayah '+n],['3:'+s+':'+n+':'+i,'Word '+(i+1)]]){\n   const saved=all.includes(key),b=button(box,(saved?'✓ ':'＋ ')+title,()=>change(key,saved));choices.set(key,[b,title]);noteBadge(b,key,title);b.classList.toggle('on',saved);b.setAttribute('aria-pressed',String(saved))\n  }\n  const labels=['Pages','Surahs','Ayahs','Words'],tabs=row(d,'categories');\n  tabs.setAttribute('role','tablist');tabs.setAttribute('aria-label','Saved bookmarks');\n  const groups=labels.map((_,j)=>all.filter(k=>+k[0]===j));\n  labels.forEach((title,j)=>{\n   const b=button(tabs,title,()=>{tab=j;draw();d.querySelector('.categories .on')?.focus({preventScroll:true})});\n   el('small','',b,groups[j].length);b.classList.toggle('on',tab===j);b.setAttribute('role','tab');b.setAttribute('aria-selected',String(tab===j));\n   b.onkeydown=e=>{if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();tabs.children[(j+(e.key==='ArrowLeft'?3:1))%4].click()}}\n  });\n  const panel=row(d,'entries');panel.setAttribute('role','tabpanel');panel.setAttribute('aria-label',labels[tab]);\n  if(!groups[tab].length)el('small','',panel,'No saved '+labels[tab].toLowerCase()+' yet. Use the buttons above to save your place.');\n  for(const key of groups[tab]){\n   const item=target(key);if(!item)continue;\n   const entry=row(panel,'entry'),line=row(entry),jump=button(line,item[0],()=>{d.close();item[1]()});\n   button(line,'Remove',()=>change(key,true)).setAttribute('aria-label','Remove '+item[0]);\n   const detail=el('details','',entry),summary=el('summary','',detail),field=el('textarea','',detail),hint=el('small','',detail,'Notes save as you type.');\n   field.value=state.pinNotes[key]||'';field.dir='auto';field.placeholder='Write a personal note…';field.setAttribute('aria-label','Note for '+item[0]);\n   function preview(){noteBadge(jump,key,item[0]);if(choices.has(key)){const [b,label]=choices.get(key);noteBadge(b,key,label)}const t=field.value.trim();summary.textContent=detail.open?'Personal note':t?'Edit note · '+t.slice(0,68)+(t.length>68?'…':''):'＋ Add note'}\n   detail.ontoggle=preview;preview();\n   field.oninput=()=>{\n    if(field.value.trim())state.pinNotes[key]=field.value;else delete state.pinNotes[key];\n    decoratePins();\n    preview();\n    try{royalStorage.setItem('karim-standalone-v1',JSON.stringify(state));hint.textContent=royalHost?'Check sync status above.':'Saved on this device.'}\n    catch{hint.textContent='Could not save. Copy your note before leaving.'}\n   }\n  }\n }\n function openMarks(){if(!state.marks.length&&state.pins.length&&tab===0)tab=+state.pins[0][0];draw();d.showModal();d.scrollTop=0}\n save.onclick=openMarks;save.title='Bookmarks';save.setAttribute('aria-label','Bookmarks');\n $('save').onclick=openMarks;\n $('menu').onclick=()=>{$('marks').replaceChildren();button($('marks'),'Open all bookmarks',()=>{$('options').close();openMarks()});show($('options'))};\n const studyBtn=button($('study'),'Bookmarks',()=>{const i=$('wordStudy').selectedIndex;$('study').close();const [s,n]=state.verse||pages[state.p][0];focus(s,n,i);openMarks()});\n $('refStudy').after(studyBtn);\n for(const modal of document.querySelectorAll('dialog')){\n  if(modal===warning)continue;\n  const outside=e=>{const r=modal.getBoundingClientRect();return e.target===modal&&(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)};\n  let down=false;\n  modal.addEventListener('pointerdown',e=>down=outside(e));\n  modal.addEventListener('click',e=>{if(down&&outside(e)){e.stopPropagation();modal.close()}down=false});\n  if(modal===d)modal.addEventListener('keydown',e=>e.stopPropagation())\n }\n document.addEventListener('click',e=>{if(!zoom.hidden&&!zoom.contains(e.target)&&!e.target.closest('[aria-label=\"Page zoom\"]'))zoom.hidden=true},true)\n return focus\n}\nconst focusRoyalWord=royalBookmarks();\nfunction quickGo(){\n compass.textContent='Go to';compass.setAttribute('aria-label','Go to');compass.style.cssText='background:var(--foil);color:#063a32;white-space:nowrap;padding:0 10px;height:36px';\n hub.querySelector('strong').textContent='Go to';\n const form=el('div','',hub);form.setAttribute('role','search');$('jumpers').before(form);\n form.style.cssText='margin:12px 0 18px;padding:12px;background:#eef5f0;border-radius:14px;color:#103f34';\n const types=el('div','',form);types.style.cssText='display:flex;flex-wrap:wrap;gap:5px';\n const line=el('div','',form);line.style.cssText='display:flex;gap:6px;margin:12px 0 6px';\n const input=el('input','',line);input.style.cssText='min-width:0;flex:1;border:1px solid #83a298;background:white;color:#103f34;border-radius:9px;padding:10px;font:16px system-ui';input.autocomplete='off';input.enterKeyHint='go';\n const goBtn=el('button','',line,'Go');goBtn.style.cssText='background:#064b3d;color:white;padding:10px 16px;border-radius:9px;font-weight:bold';\n const hint=el('small','',form);hint.setAttribute('role','status');\n const labels=['Page','Ayah','Surah','Juz','Hizb','Rubʿ','Manzil','Word'],limits=[604,0,114,30,60,240,7];\n let mode=0;\n const list=el('select','',form);list.setAttribute('aria-label','Word in this ayah');list.style.cssText='width:100%;padding:10px;background:white;color:#073e33;font-size:16px;border-radius:8px;margin-top:8px';\n function lookup(a,b){return pages[locations[a]?.[b]]?.find(v=>v[0]===a&&v[1]===b)}\n input.oninput=()=>{\n  list.hidden=true;list.replaceChildren();\n  if(mode!==7)return;\n  const dest=resolve(input.value,mode,current());\n  if(!dest||dest.length!==2)return;\n  const v=lookup(...dest);\n  list.add(new Option('Whole ayah or choose a word…',''));\n  v[5].forEach(([a,b,g],i)=>list.add(new Option((i+1)+' · '+v[3].slice(a,v[5][i+1]?.[0]??v[3].length).trim()+' — '+g,i+1)));\n  list.hidden=false\n };\n const current=()=>state.verse?.[0]||pages[state.p][0][0];\n function resolve(text,mode,s){\n  const raw=text.trim().replace(/[٠-٩۰-۹]/g,c=>c.charCodeAt(0)%16).replace(/\\s*[:/]\\s*|\\s+/g,':');\n  if(/^\\d{1,3}:\\d{1,3}:\\d{1,3}$/.test(raw)){\n   const [a,b,w]=raw.split(':').map(Number);\n   return lookup(a,b)?.[5][w-1]?[a,b,w]:null\n  }\n  if(/^\\d{1,3}:\\d{1,3}$/.test(raw)){\n   const [a,b]=raw.split(':').map(Number);return locations[a]?.[b]?[a,b]:null\n  }\n  if(!/^\\d{1,3}$/.test(raw))return null;\n  const n=Number(raw);if(!n)return null;\n  if(mode===1)return locations[s]?.[n]?[s,n]:null;\n  if(mode===7)return null;\n  if(n>limits[mode])return null;\n  return mode===0?n:mode===2?[n,1]:mode===6?[manzilStarts[n-1],1]:[juzStarts,hizbStarts,rubStarts][mode-3][n]\n }\n function choose(i){\n  list.hidden=true;mode=i;input.value='';input.inputMode=i===0||i===1||i===7?'text':'numeric';input.setAttribute('aria-label',labels[i]+' number or surah:ayah');\n  input.placeholder=i===7?'2 19 or 2 19 3':i===1?'19 or 2 19':labels[i]+' 1–'+limits[i];\n  hint.textContent=i===7?'Enter 2 19 to choose a word, or 2 19 3 for the third word. Colons work too.':i===1?'Ayah in '+M[current()-1][0]+' or enter 2 19 or 2:19.':'Enter a reference like 2 19 or 2:19.';\n  hint.style.color='#315348';\n  Array.from(types.children).forEach((b,j)=>{b.setAttribute('aria-pressed',String(i===j));b.style.cssText='padding:8px;border-radius:9px;font:600 14px system-ui;background:'+(i===j?'#075144;color:white':'white;color:#174839')})\n }\n labels.forEach((x,i)=>{const b=el('button','',types,x);b.type='button';b.onclick=()=>{choose(i);input.focus()}});\n compass.onclick=()=>{choose(mode);show(hub);input.focus()};\n goBtn.type='button';input.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();e.stopPropagation();goBtn.click()}};goBtn.onclick=e=>{\n  e.preventDefault();const dest=resolve(input.value,mode,current());\n  if(!dest){hint.style.color='#a32835';hint.textContent=mode===7?'Check the surah, ayah and word number. Try 2:19:3.':'Check the '+labels[mode].toLowerCase()+' number or enter a valid reference such as 2:19.';input.focus();return}\n  if(mode===7&&dest.length===2&&!list.hidden&&list.value)dest.push(+list.value);\n  hub.close();if(Array.isArray(dest)){\n   const [a,b,w]=dest;\n   jumpVerse(a,b);\n   requestAnimationFrame(()=>requestAnimationFrame(()=>{\n    if(state.verse?.join(':')!==a+':'+b)return;\n    pick(a+'-'+b);\n    const selected=focusRoyalWord(a,b,w?w-1:-1);\n    const node=selected||document.querySelector('main .word[data-v=\"'+a+'-'+b+'\"]');\n    node?.scrollIntoView({block:'center',inline:'center'})\n   }))\n  }else{state.verse=null;go(dest)}\n };\n choose(0)\n}\nquickGo();\nfunction royalMousePan(){\n const pan=$('panBook'),root=document.documentElement,css=document.createElement('style');\n css.textContent='@media(any-pointer:fine){html.zoomed #panBook :is(#frame,#large,.word,.english,.word *,.english *){cursor:grab!important;user-select:none;-webkit-user-select:none}html.royalDragging #panBook,html.royalDragging #panBook *{cursor:grabbing!important}}';\n document.head.append(css);\n let drag=null,skip=false;\n function finish(e){\n  if(!drag||(e.pointerId!=null&&e.pointerId!==drag.id))return;\n  const old=drag;drag=null;\n  root.classList.remove('royalDragging');\n  if(old.moved){\n   skip=true;\n   if(pan.hasPointerCapture(old.id))pan.releasePointerCapture(old.id)\n  }\n }\n window.addEventListener('pointerdown',e=>{\n  skip=false;\n  if(e.pointerType!=='mouse'||!e.isPrimary||e.button!==0||!zoomed()||!e.target.closest('#panBook #frame,#panBook #large')||e.target.closest('a,input,textarea,select,.legendBar,button:not(.word):not(.english)'))return;\n  gesture=null;\n  drag={id:e.pointerId,x:e.clientX,y:e.clientY,moved:false};\n  e.stopPropagation()\n },true);\n window.addEventListener('pointermove',e=>{\n  if(!drag||drag.id!==e.pointerId)return;\n  if(!(e.buttons&1)||!zoomed()){finish(e);return}\n  const dx=drag.x-e.clientX,dy=drag.y-e.clientY;\n  if(!drag.moved){\n   if(Math.hypot(dx,dy)<5)return;\n   drag.moved=true;root.classList.add('royalDragging');\n   try{pan.setPointerCapture(drag.id)}catch{}\n  }\n  e.preventDefault();pan.scrollLeft+=dx;document.scrollingElement.scrollTop+=dy;\n  drag.x=e.clientX;drag.y=e.clientY\n },true);\n window.addEventListener('click',e=>{\n  if(skip&&e.detail){skip=false;e.preventDefault();e.stopImmediatePropagation()}\n },true);\n for(const name of ['pointerup','pointercancel','blur','pagehide'])window.addEventListener(name,finish,true);\n pan.addEventListener('lostpointercapture',finish);\n pan.addEventListener('dragstart',e=>{if(drag)e.preventDefault()});\n const label=$('zoomStrip').querySelector('label');\n if(label&&matchMedia('(any-pointer:fine)').matches)label.title='Zoom in, then drag the page with the left mouse button.'\n}\nroyalMousePan();";
function royalButton(){
 return '<button type="button" data-hosted id="noteRoyal" data-act="note-royal" style="display:flex;align-items:center;gap:10px;width:calc(100% - 20px);margin:10px;padding:12px;border:1px solid #dfc08a;border-radius:11px;background:#064639;color:#ffedc0;font-weight:600">'+icon('book',20)+'Royal Emerald Quran</button>'
}
function royalAllowed(id){
 return !!id&&cloudUser?.id===id&&!!window.tmPin&&!window.tmPin.locked&&!document.documentElement.hasAttribute('data-tm-locked')
}
function royalReady(){
 if(location.hash==='#royal'&&view==='roadmap'&&royalAllowed(cloudUser?.id)&&!$('#royalDialog'))void openRoyal()
}
function dismissRoyal(){$('#royalDialog')?.stopRoyal?.()}
async function royalBook(id,active,progress){
 const cachePath='/__royal/'+id+'/'+royalDigest;
 let cache;
 async function decode(bytes){
  if(!bytes||bytes.length!==4509287)throw Error('Incomplete reader');
  const hash=await crypto.subtle.digest('SHA-256',bytes);
  if(Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('')!==royalDigest)throw Error('Invalid edition');
  return (await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).text()).replace('pages[state.p][0]).join','pages[state.p][0].slice(0,2)).join').replace('render();update();wake()',()=>royalBookmarkCode+'\nrender();update();wake()').replace('Offline edition · 1.0','Offline edition · 1.10')
 }
 try{
  cache=await caches.open('tm-royal-v1');
  const hit=await cache.match(cachePath);
  if(hit)return await decode(await pinCache.bookBytes(id,royalDigest,new Uint8Array(await hit.arrayBuffer()),false))
 }catch{}
 const parts=Array(26);let pos=0,n=0;
 async function fetchPart(){
  while(pos<26&&active()){
   const i=pos++;
   const {data,error}=await cloudClient.from('thies_workspace_data').select('payload').eq('user_id',id).eq('app_id','royal-book-'+royalDigest.slice(0,16)+'-'+i).abortSignal(AbortSignal.timeout(30000)).single();
   if(error||!data?.payload?.chunk)throw Error('Reader unavailable');
   parts[i]=atob(data.payload.chunk);progress(++n)
  }
 }
 await Promise.all(Array.from({length:4},fetchPart));
 if(!active())throw Error('Closed');
 const bytes=Uint8Array.from(parts.join(''),x=>x.charCodeAt(0)),html=await decode(bytes);
 if(cache&&active())void pinCache.bookBytes(id,royalDigest,bytes,true).then(b=>b&&active()&&cache.put(cachePath,new Response(b))).catch(()=>{});
 return html
}
function royalClean(raw){
 const s=raw?.['karim-standalone-v1'],notes=raw?.karimStudyNotes||{};
 const page=p=>Number.isInteger(p)&&p>=1&&p<=604;
 const verse=x=>typeof x==='string'&&/^[1-9]\d{0,2}:[1-9]\d{0,2}$/.test(x)&&+x.split(':')[0]<=114&&+x.split(':')[1]<=286;
 if(!s||!page(s.p)||JSON.stringify(raw).length>2000000)throw Error('Invalid reader data');
 const v={p:s.p,days:{}};
 if(Array.isArray(s.verse)&&s.verse.length===2&&s.verse.every(Number.isInteger)&&verse(s.verse.join(':')))v.verse=s.verse;
 v.pins=[...new Set((s.pins||[]).filter(k=>{
  if(typeof k!=='string'||!/^[123]:\d{1,3}(:\d{1,3}){0,2}$/.test(k))return false;
  const [t,a,b,c]=k.split(':').map(Number);
  return t===1?a>=1&&a<=114&&b===undefined:verse(a+':'+b)&&(t===2?c===undefined:c>=0&&c<500)
 }))];
 for(const k of ['marks','done','seen','stars'])v[k]=[...new Set((s[k]||[]).filter(['marks','done'].includes(k)?page:verse))];
 const validPins=new Set([...v.pins,...v.marks.map(p=>'0:'+p)]);
 v.pinNotes=Object.fromEntries(Object.entries(s.pinNotes||{}).filter(([k,t])=>validPins.has(k)&&typeof t==='string'&&t.trim()));
 for(const [key,a] of Object.entries(s.days||{}))if(/^\d{4}-\d\d-\d\d$/.test(key))v.days[key]=[...new Set(a.filter(page))];
 for(const k of ['gold','colors','gl','showEnglish','whitePaper','hide','reader','boldDefaultApplied'])if(typeof s[k]==='boolean')v[k]=s[k];
 for(const k of ['ra','re'])if(Number.isInteger(s[k])&&s[k]>=80&&s[k]<=145)v[k]=s[k];
 if(page(s.goal))v.goal=s.goal;
 for(const k of ['edition','intensity','look','paper','studyLanguage'])if(typeof s[k]==='string'&&/^[a-zA-Z ]{1,40}$/.test(s[k]))v[k]=s[k];
 return {'karim-standalone-v1':v,karimStudyNotes:Object.fromEntries(Object.entries(notes).filter(([k,x])=>verse(k)&&typeof x==='string'))}
}
function royalMerge(old,add){
 const a=royalClean(old),b=royalClean(add),x=a['karim-standalone-v1'],y=b['karim-standalone-v1'];
 x.p=y.p;x.verse=y.verse||null;
 for(const k of ['marks','done','stars','seen','pins'])x[k]=[...new Set([...y[k],...x[k]])];
 for(const [k,t] of Object.entries(y.pinNotes)){
  const prev=x.pinNotes[k];if(!prev)x.pinNotes[k]=t;
  else if(prev!==t&&!prev.endsWith('\n\n'+t)&&!prev.startsWith(t+'\n\n'))x.pinNotes[k]=prev+'\n\n'+t
 }
 x.seen=x.seen.slice(0,32);
 const counted=new Set(Object.values(x.days).flat());
 for(const [day,list] of Object.entries(y.days))for(const p of list)if(!counted.has(p)){(x.days[day]??=[]).push(p);counted.add(p)}
 for(const [k,value] of Object.entries(b.karimStudyNotes)){
  const prev=a.karimStudyNotes[k];if(!prev)a.karimStudyNotes[k]=value;
  else if(!prev.includes(value))a.karimStudyNotes[k]=prev+'\n\n'+value
 }
 return royalClean(a)
}
async function openRoyal(){
 const id=cloudUser?.id;if(!royalAllowed(id)||$('#royalDialog'))return;
 const d=document.createElement('dialog');d.id='royalDialog';d.dataset.hosted='';
 d.setAttribute('aria-label','Royal Emerald Quran');
 d.style.cssText='padding:0;margin:auto;border:0;max-width:100vw;max-height:100dvh;width:100vw;height:100dvh;background:#fff;display:flex;flex-direction:column';
 d.innerHTML='<div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;background:#073d34;color:white;padding:6px;font:13px system-ui"><button>Notebook</button><span role="status" style="flex:auto">Opening…</span><button disabled>Import progress</button><button disabled>Download HTML</button><input type="file" accept=".json,application/json" hidden></div><div style="margin:auto;padding:18px">Royal Emerald · Loading your private edition…</div>';
 const [back,imp,download]=d.querySelectorAll('button'),file=d.querySelector('input'),status=d.querySelector('span'),wait=d.lastElementChild;
 for(const b of [back,imp,download])b.style.cssText='border:1px solid #ffefbd77;background:#145247;color:white;border-radius:8px;padding:8px;font:13px system-ui';
 const key=storeKey+'.royal.'+id,table=()=>cloudClient.from('thies_workspace_data'),own=q=>q.eq('user_id',id).eq('app_id','royal-progress');
 let frame,html,closed=false,busy=false,timer,poll,ready=false;
 let local={rev:0,data:null,dirty:false};
 const active=()=>!closed&&d.open&&royalAllowed(id);
 const tell=t=>{if(active())status.textContent=t};
 function cache(){try{pinCache.setItem(key,JSON.stringify(local));void pinCache.flush().catch(()=>tell('Device save failed'))}catch{tell('Device save failed')}}
 function mount(){
  frame?.remove();frame=document.createElement('iframe');frame.title='Royal Emerald';
  frame.style.cssText='border:0;width:100%;flex:1;min-height:0';
  frame.setAttribute('sandbox','allow-scripts allow-modals allow-popups allow-popups-to-escape-sandbox allow-downloads');
  frame.allow='fullscreen';frame.referrerPolicy='no-referrer';
  const json=JSON.stringify(local.data||{}).replaceAll('<','\\u003c');
  frame.srcdoc=html.replace('/*royal-data*/null',()=>json);
  d.append(frame);wait.hidden=true
 }
 function edit(data){
  if(JSON.stringify(local.data)===JSON.stringify(data))return;
  local.data=data;local.dirty=true;cache();tell('Saving…');clearTimeout(timer);timer=setTimeout(sync,650)
 }
 function receive(e){
  if(!active()||!frame||e.source!==frame.contentWindow||e.origin!=='null'||e.data?.type!=='royal-save-v1')return;
  try{window.tmPin.activity();edit(royalClean(e.data.data))}catch{tell('Check progress data')}
 }
 async function sync(){
  if(!active()||busy)return;
  busy=true;
  try{
   const {data:row,error}=await own(table().select('revision,payload')).abortSignal(AbortSignal.timeout(12000)).maybeSingle();
   if(!active())return;if(error)throw error;
   if(row&&row.revision>local.rev){
    if(ready){tell('New progress · reopen to merge');return true}
    const cloud=royalClean(row.payload);
    if(local.dirty&&local.data){
     if(JSON.stringify(local.data)===JSON.stringify(cloud))local.dirty=false;
     else{local.data=royalMerge(cloud,local.data)}
    }else local.data=cloud;
    local.rev=row.revision;cache();
   }
   if(!row&&local.rev)throw Error('Missing cloud data');
   if(local.dirty){
    const sent=local.data,revision=local.rev+1,values={payload:sent,revision,updated_at:new Date().toISOString()};
    const req=local.rev?own(table().update(values)).eq('revision',local.rev):table().insert({...values,user_id:id,app_id:'royal-progress'});
    const res=await req.select('revision').abortSignal(AbortSignal.timeout(12000)).single();
    if(!active())return;
    if(res.error||res.data?.revision!==revision)throw Error('Retry');
    local.rev=revision;local.dirty=sent!==local.data;cache()
   }
   tell(local.dirty?'Pending':'Synced');return true
  }catch{tell(local.dirty?'Pending · retrying':'Offline copy');return !!local.data}
  finally{busy=false}
 }
 function close(){
  if(closed)return;closed=true;clearTimeout(timer);clearInterval(poll);window.removeEventListener('message',receive);window.removeEventListener('online',sync);
  d.close();d.remove()
 }
 d.stopRoyal=close;
 back.onclick=async()=>{if(!ready&&!local.dirty){close()}else{if(local.dirty&&!busy)await sync();if(local.dirty&&active()&&!confirm('Changes are pending. Reopen this reader online on this device to finish syncing. Leave now?'))return;close()}
 if(location.hash==='#royal')history.replaceState(null,'','#roadmap')};
 d.oncancel=e=>{e.preventDefault();back.click()};
 document.body.append(d);d.showModal();
 try{
  const saved=pinCache.getItem(key);if(saved){local=JSON.parse(saved);if(local.data)local.data=royalClean(local.data)}
  html=await royalBook(id,active,n=>tell('Loading '+n+'/26'));
  if(!active())return;
  if(!await sync()||!active())throw Error('Connect to load progress');
  ready=true;window.addEventListener('message',receive);window.addEventListener('online',sync);
  poll=setInterval(()=>{if(!document.hidden)void sync()},15000);
  mount();download.disabled=imp.disabled=false;
  download.onclick=()=>{
   let copy=html;
   if(local.data&&confirm('Include your private progress and study notes? Cancel downloads a clean copy.')){
    const seed=JSON.stringify(local.data).replaceAll('<','\\u003c');
    copy=html.replace('/*royal-data*/null',()=>seed).replace(':localStorage.getItem(k)',':(localStorage.getItem(k)??JSON.stringify(royalCurrent[k]))')
   }
   const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([copy],{type:'text/html;charset=utf-8'}));a.download='Royal-Emerald-Notebook.html';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000)
  };
  imp.onclick=()=>file.click();
  file.onchange=async()=>{
   const f=file.files[0];file.value='';if(!f)return;
   try{
    if(f.size>4000000)throw Error();
    const data=JSON.parse(await f.text());if(!active())return;
    if(data.format!=='royal-progress-1'||!local.data)throw Error();
    const next=royalMerge(local.data,{'karim-standalone-v1':data.state,karimStudyNotes:data.notes});
    if(!confirm('Combine bookmarks, notes, favorites and completed pages and resume at page '+data.state.p+'?'))return;
    edit(next);mount();void sync()
   }catch{tell('Choose Royal-Progress.json')}
  }
 }catch{if(active()){tell('Unavailable');wait.textContent='Connect to the internet, unlock Notebook and reopen Royal Emerald.'}}
}