// Free-form notebook. No tasks, deadlines, completion states, or financial effects.
const noteTopics=[
 ['lease','Rent & apartment','projects'],['cards','Credit cards','debt'],['kia','Kia','pin'],
 ['crv','Honda CR-V','pin'],['hajj','Hajj (Makkah)','calendar'],['house','Other projects','projects'],
 ['moving','Moving to Senegal','flag'],['living','Daily expenses in Senegal','wallet']
];
const rdIdOK=v=>typeof v==='string'&&/^[a-zA-Z0-9_-]{1,100}$/.test(v);
const rdNewId=()=> 'r'+Date.now().toString(36)+Math.random().toString(36).slice(2,10);
const noteText=v=>typeof v==='string'?v.slice(0,20000):'';
function noteFingerprint(str){let h=2166136261;for(let i=0;i<str.length;i++)h=Math.imul(h^str.charCodeAt(i),16777619);return (h>>>0).toString(16)}
// Fingerprints of stock text from the previous edition; don't import canned task descriptions.
const legacyNoteDefaults={"lease-review":"d934849c","lease-notice":"3519ad93","lease-fee":"30d24c4c","lease-final":"a69b1512","lease-clear":"d5131ba5","debt-review":"6bc7093b","debt-before":"f9e0beff","debt-auto":"32c80073","kia-choice":"b040d7dc","kia-quote":"9d0c74ac","kia-docs":"771f594a","crv-choice":"162d420f","crv-quote":"bdccc0d1","crv-docs":"771f594a","hajj-book":"cdf2d973","hajj-pay":"23e63111","hajj-trip":"9fae1236","house-scope":"fb481a54","house-fund":"295401a5","house-check":"b51a109f","house-handover":"4bd4b721","retire-hr":"96a8ce24","retire-401":"9a68405c","retire-cash":"2261cc14","retire-check":"255fe336","retire-exit":"eb2b2eb6","living-budget":"4ef118b","living-before":"e2a057ff","living-after":"8ecd4d54","living-ss":"481a5a84","moving-list":"25daffee","moving-quote":"6b2b0733","moving-book":"938c0e1b","moving-flights":"d2b2b37f","moving-clear":"7570e32d","moving-pack":"8df0d17f","moving-arrive":"11396949","care-doctors":"487ccb06","care-records":"a8263662","care-banking":"8d42bb6c","care-tax":"97a59b69","care-return":"373c5936","debt-after":"671f379d","kia-after":"ff4cebb1","crv-after":"ff4cebb1","care-after":"863fb6e9","retire-draw":"75a6e4d5"};
function validAttachment(m){
 return !!m && typeof m.name==='string' && m.name.length<=180 &&
  Number.isInteger(m.width)&&m.width>=10&&m.width<=100 &&
  typeof m.data==='string' && m.data.length<=3000000 &&
  /^data:(image\/(webp|jpeg|png)|application\/octet-stream);base64,[A-Za-z0-9+/]+={0,2}$/.test(m.data);
}
function safeStyles(item){
 const result=[];let last=0;
 const allowed={font:['arial','georgia','times','mono'],size:['14','16','18','20','24','28','32'],highlight:['yellow','green','pink','blue','orange'],bold:[true],italic:[true]};
 if(!Array.isArray(item.styles)||typeof item.text!=='string')return result;
 for(const part of item.styles.slice(0,20000)){
  if(!Array.isArray(part))continue;
  const [start,end,attrs]=part;
  if(!Number.isInteger(start)||!Number.isInteger(end)||start<last||end<=start||end>Math.min(item.text.length,20000)||!attrs)continue;
  const valid={};
  if(typeof attrs.table==='string'&&/^[a-zA-Z0-9_-]{1,48}$/.test(attrs.table)&&/^\n+$/.test(item.text.slice(start,end)))valid.table=attrs.table;
  for(const [k,values] of Object.entries(allowed))if(values.includes(attrs[k]))valid[k]=attrs[k];
  if(typeof attrs.link==='string'&&/^https?:\/\//i.test(attrs.link)&&attrs.link.length<=4096)valid.link=attrs.link;
  if(end===start+1&&item.text[start]==='\uFFFC'&&validAttachment(attrs.media)){
   const {name,width,data}=attrs.media;
   const media={name,width,data};
   const {left,top,flow}=attrs.media;
   if(['left','right','center','free','block','position'].includes(flow))media.flow=flow;
   if(Number.isInteger(left)&&left>0)media.left=Math.min(100-width,left);
   if(Number.isInteger(top)&&top>0)media.top=Math.min(2000,top);
   result.push([start,end,{media}]);last=end;continue
  }
  if(Object.keys(valid).length){result.push([start,end,valid]);last=end}
 }
 return result;
}
function moveTopic(book,id,step){
 const index=book.topics.findIndex(t=>t.id===id),dest=index+step;
 if(index<0||dest<0||dest>=book.topics.length||Math.abs(step)!==1)return false;
 book.topics.splice(dest,0,book.topics.splice(index,1)[0]);return true;
}
function formatBar(){
 return '<div id="noteFormat" role="group" aria-label="Note formatting">'+
 '<select aria-label="Font" data-format="font"><option value="">Default font</option><option value="arial">Arial</option><option value="georgia">Georgia</option><option value="times">Times New Roman</option><option value="mono">Monospace</option></select>'+
 '<select aria-label="Font size" data-format="size"><option value="">Size</option>'+[14,16,18,20,24,28,32].map(n=>'<option value="'+n+'">'+n+' px</option>').join('')+'</select>'+
 '<button type="button" data-format="bold" title="Bold" aria-label="Bold"><b>B</b></button><button type="button" data-format="italic" title="Italic" aria-label="Italic"><i>I</i></button>'+
 ['yellow','green','pink','blue','orange'].map(c=>'<button type="button" data-format="highlight" data-value="'+c+'" title="Highlight '+c+'" aria-label="Highlight '+c+'"><span class="note-highlight-'+c+'"></span></button>').join('')+
 '<button type="button" data-format="clear" title="Clear formatting">Clear formatting</button></div>';
}
const topicColors=['blue','teal','green','gold','orange','red','pink','purple','slate'];
const topicEmojiChoices=[
 ['🎯','Target'],['📌','Pin'],['⭐','Star'],['💡','Idea'],['📝','Notes'],
 ['📅','Calendar'],['⏰','Alarm'],['✅','Done'],['🔴','Red circle'],['❤️','Heart'],
 ['🏠','Home'],['🔑','Key'],['🚗','Car'],['📦','Package'],['✈️','Travel'],
 ['🌍','Globe'],['💰','Savings'],['💳','Card'],['☀️','Sun'],['🕋','Kaaba']
];
// One pictograph (including joined emoji and skin tones), flag, or keycap.
const topicEmojiPattern=/^(?:\p{Extended_Pictographic}\uFE0F?\p{Emoji_Modifier}?(?:\u200D\p{Extended_Pictographic}\uFE0F?\p{Emoji_Modifier}?)*|\p{Regional_Indicator}{2}|[0-9#*]\uFE0F?\u20E3)$/u;
function cleanTopicAppearance(value){
 const result={};
 if(topicColors.includes(value?.color))result.color=value.color;
 const emoji=typeof value?.emoji==='string'?value.emoji.trim():'';
 if(emoji.length<=48&&topicEmojiPattern.test(emoji))result.emoji=emoji;
 return result;
}
function topicLabel(title,appearance){
 const prefix=appearance?.emoji&&!title.startsWith(appearance.emoji)?'<span class="topicEmoji" aria-hidden="true">'+escapeHTML(appearance.emoji)+'</span>':'';
 return prefix+escapeHTML(title);
}
function topicTint(appearance){
 return topicColors.includes(appearance?.color)?' data-topic-color="'+appearance.color+'"':'';
}
function migrateNotebook(legacy,provided){
 // Older backups omit some starter topics. Only skip explicitly removed starters.
 const removed=new Set(Array.isArray(provided?.topics)&&Array.isArray(provided.removedDefaults)?provided.removedDefaults:[]);
 const topics=noteTopics.filter(([id])=>!removed.has(id)).map(([id,title])=>({id,title,text:''}));
 const valid=new Set(topics.map(t=>t.id));
 if(provided&&Array.isArray(provided.topics)){
   const order=new Map();
   for(const item of provided.topics.slice(0,500)){
     if(!item||!rdIdOK(item.id))continue;
     if(order.has(item.id))continue;
     order.set(item.id,order.size);
     const styles=safeStyles(item);
     const existing=topics.find(t=>t.id===item.id);
     const title=typeof item.title==='string'?item.title.trim().slice(0,120):'';
     if(!existing&&(!title||valid.has(item.id)))continue;
     const topic=existing||{id:item.id,title,text:''};
     if(title)topic.title=title;
     topic.text=noteText(item.text);
     if(styles.length)topic.styles=styles;
     if(Object.hasOwn(item,'appearance'))topic.appearance=cleanTopicAppearance(item.appearance);
     if(Object.hasOwn(item,'board'))topic.board=cleanBoard(item.board);
     if(!existing){topics.push(topic);valid.add(item.id)}
   }
   topics.sort((a,b)=>(order.get(a.id)??501)-(order.get(b.id)??501));
 }else if(legacy&&typeof legacy==='object'){
   const groupMap={lease:'lease',cards:'cards',kia:'kia',crv:'crv',hajj:'hajj',house:'house',moving:'moving',living:'living',retire:'house',care:'house'};
   function append(id,text){const target=topics.find(t=>t.id===id);if(target&&text.trim())target.text=noteText([target.text,text].filter(Boolean).join('\n\n'))}
   for(const old of Array.isArray(legacy.tasks)?legacy.tasks.slice(0,500):[]){
     if(!old||typeof old.notes!=='string'||!old.notes.trim()||legacyNoteDefaults[old.id]===noteFingerprint(old.notes))continue;
     append(groupMap[old.group]||'house',[(typeof old.title==='string'?old.title:'Previous note'),old.notes].join('\n'));
   }
   for(const [key,label] of [['beforeSource','Before first withdrawal'],['afterSource','After first withdrawal'],['laterSource','Longer-term funding']]){
     const value=legacy.living?.[key];if(typeof value==='string'&&value.trim())append('living',label+': '+value);
   }
   const living=legacy.living;
   if(living&&typeof living.need==='number')append('living','Previous monthly expense estimate: $'+living.need.toLocaleString('en-US'));
 }
 const book={topics,selected:topics.some(t=>t.id===provided?.selected)?provided.selected:topics[0]?.id||''};
 const missing=noteTopics.map(([id])=>id).filter(id=>!valid.has(id));
 if(missing.length)book.removedDefaults=missing;
 if(provided&&Object.hasOwn(provided,'calendar'))book.calendar=cleanCalendar(provided.calendar);
 if(provided?.movePlanner)book.movePlanner=cleanMovePlanner(provided.movePlanner);
 return book;
}
function noteCurrent(book){return book.topics.find(t=>t.id===book.selected)||book.topics[0]}
function withoutNotebookTopic(book,id){
 const index=book.topics.findIndex(t=>t.id===id);
 if(index<0)return null;
 const topics=book.topics.filter(t=>t.id!==id);
 const next={...book,topics};
 if(book.selected===id)next.selected=(topics[index]||topics[index-1])?.id||'';
 if(noteTopics.some(([key])=>key===id)){
  next.removedDefaults=noteTopics.map(([key])=>key).filter(key=>key===id||book.removedDefaults?.includes(key));
 }
 if(book.calendar)next.calendar=book.calendar.map(e=>e.topic===id?{...e,topic:''}:e);
 return next;
}
function noteExcerpt(t){
 const words=[t.text,...(t.board?.boxes||[]).map(b=>b.text||b.name)].join(' ').trim();
 return words.replaceAll('\uFFFC',' [Attachment] ').replace(/\s+/g,' ').slice(0,90)||(t.board?.strokes.length?'Handwritten note':'');
}
function notebookView(){
 const topic=noteCurrent(notebook),position=notebook.topics.indexOf(topic);
 const departure=notebook.movePlanner&&moveSnapshot(notebook).options.departure;
 const sidebar='<section class="notebookIntro"><h1>Notebook</h1><p>Move to Thiès <b>'+escapeHTML(departure?calFmt(departure):date(s.move))+'</b></p></section>'+
 '<section class="panel notebookShell" aria-label="Personal notes">'+
 '<aside class="noteSidebar"><div class="noteSidebarHead"><h2>Topics</h2>'+button('note-add','Add topic','plus','noteAdd')+'</div>'+
 '<a id="noteMove" href="#move">'+icon('calendar',20)+'Move planner'+icon('next',16)+'</a>'+
 '<a id="noteSolar" data-hosted href="#solar"'+(typeof solarLinked==='function'&&solarLinked()?'':' hidden')+'>'+icon('solar',20)+'Solar planner'+icon('next',16)+'</a>'+
 '<button type="button" id="noteWhatIf" data-hosted data-act="note-what-if" aria-haspopup="dialog"'+(typeof whatIfLink==='function'&&whatIfLink()?'':' hidden')+'>'+icon('calculator',20)+'What-If Calculator'+icon('next',16)+'</button>'+
 (typeof tmBudgetButton==='function'?tmBudgetButton():'')+
 (typeof royalButton==='function'?royalButton():'')+
 (typeof nourButton==='function'?nourButton():'')+
 '<form id="newTopicForm" hidden><label for="newTopic">New topic</label><input id="newTopic" name="topic" maxlength="120" placeholder="Topic name" required><div class="newTopicActions">'+button('note-cancel','Cancel','','link')+'<button class="primary" type="submit">Add</button></div></form>'+
 '<div id="noteTopics" aria-label="Notebook topics">'+notebook.topics.map(t=>{
    const preview=noteExcerpt(t);
    return '<button type="button" class="noteTopic" data-act="note-select:'+t.id+'" aria-current="'+(t.id===topic.id)+'"'+topicTint(t.appearance)+'><span class="topicName">'+topicLabel(t.title,t.appearance)+'</span><small class="notePreview" '+(preview?'':'hidden')+'>'+escapeHTML(preview)+'</small></button>';
 }).join('')+'</div></aside>';
 if(!topic)return sidebar+'<div class="noteBody noteEmpty"><h2>No topics yet</h2>'+button('note-add','Add a topic','plus','primary')+'</div></section>';
 return sidebar+'<div class="noteBody"><div class="noteBodyHead"><h2 id="noteHeading"'+topicTint(topic.appearance)+'>'+topicLabel(topic.title,topic.appearance)+'</h2><div class="noteTitleActions">'+
 button('note-up','↑','','moveTopic','aria-label="Move topic up" title="Move topic up" '+(position===0?'disabled':''))+
 button('note-down','↓','','moveTopic','aria-label="Move topic down" title="Move topic down" '+(position===notebook.topics.length-1?'disabled':''))+
 button('note-appearance','Color &amp; emoji','palette','noteRename topicStyleButton','aria-haspopup="dialog"')+
 button('note-rename','Rename','edit','noteRename','id="renameTopicButton" aria-controls="renameTopicForm" aria-expanded="false"')+
 button('note-delete','Delete','bin','noteRename topicDelete','aria-label="Delete topic" aria-haspopup="dialog"')+
 '<span class="noteSave" id="noteSave" aria-live="polite">'+(saved?'Saved':'Not saved — export a backup')+'</span></div></div>'+
 (typeof calendarNotebookBar==='function'?calendarNotebookBar(topic):'')+
 '<form id="renameTopicForm" hidden><label for="renameTopic">Topic name</label><div class="renameTopicFields"><input id="renameTopic" name="title" maxlength="120" required value="'+escapeHTML(topic.title)+'">'+button('note-rename-cancel','Cancel','','outline')+'<button class="primary" type="submit">Save name</button></div><p id="renameTopicError" role="alert" hidden></p></form>'+
 '<div id="noteModes"></div><div class="noteDocument">'+dictationToolbar()+formatBar()+
 '<div id="noteHost">'+escapeHTML(topic.text)+'</div><small id="noteLimit" role="status" hidden>20,000 character limit reached.</small></div><div id="freeform" hidden></div></div></section>';
}
function openTopicAppearance(){
 const topic=noteCurrent(notebook),current=topic.appearance||{};
 let color=current.color||'';
 const colorName=c=>c?c[0].toUpperCase()+c.slice(1):'Default';
 const swatches=['',...topicColors].map(c=>
  '<button type="button" data-swatch="'+c+'"'+topicTint({color:c})+' aria-label="'+colorName(c)+'" title="'+colorName(c)+'"><span>'+icon('done',19)+'</span></button>'
 ).join('');
 const choices=topicEmojiChoices.map(([emoji,name])=>
  '<button type="button" data-emoji="'+emoji+'" title="'+name+'" aria-label="'+name+'">'+emoji+'</button>'
 ).join('');
 const preview=noteExcerpt(topic);
 dialog('Topic color &amp; emoji',
  '<div class="modalBody topicPicker">'+
   '<div class="noteTopic topicExample"><span class="topicName"></span>'+(preview?'<small class="notePreview">'+escapeHTML(preview)+'</small>':'')+'</div>'+
   '<div class="topicPickerTitle"><b id="topicColorTitle">Color</b><span id="topicColorName"></span></div>'+
   '<div class="topicSwatches" role="group" aria-labelledby="topicColorTitle">'+swatches+'</div>'+
   '<div class="topicPickerTitle"><b id="topicEmojiTitle">Emoji</b><button type="button" class="link" data-clear-emoji>Remove emoji</button></div>'+
   '<div class="topicChoices" role="group" aria-labelledby="topicEmojiTitle">'+choices+'</div>'+
   '<label class="topicCustom">Use your own emoji<input type="text" autocomplete="off" spellcheck="false" aria-describedby="err" placeholder="Paste one" maxlength="48" value="'+escapeHTML(current.emoji||'')+'"></label></div>',
  '<button type="button" class="link" data-topic-reset>Reset</button>'+button('cancel','Cancel')+'<button type="submit" class="primary">Save</button>');
 const form=modal.querySelector('form'),example=form.querySelector('.topicExample'),field=form.querySelector('.topicCustom input');
 function paint(){
  const next=cleanTopicAppearance({color,emoji:field.value});
  if(color)example.dataset.topicColor=color;else delete example.dataset.topicColor;
  example.querySelector('.topicName').innerHTML=topicLabel(topic.title,next);
  form.querySelector('#topicColorName').textContent=colorName(color);
  for(const b of form.querySelectorAll('[data-swatch]'))b.setAttribute('aria-pressed',String(b.dataset.swatch===color));
  for(const b of form.querySelectorAll('[data-emoji]'))b.setAttribute('aria-pressed',String(b.dataset.emoji===next.emoji));
  form.querySelector('[data-clear-emoji]').disabled=!field.value;
  const invalid=!!field.value.trim()&&!next.emoji;
  field.setAttribute('aria-invalid',String(invalid));
  if(invalid)showError('Choose one emoji or leave the box empty.');else $('#err').hidden=true;
  return invalid?null:next;
 }
 form.onclick=e=>{
  const b=e.target.closest('button');
  if(!b)return;
  if(b.hasAttribute('data-swatch'))color=b.dataset.swatch;
  else if(b.hasAttribute('data-emoji'))field.value=b.dataset.emoji;
  else if(b.hasAttribute('data-clear-emoji'))field.value='';
  else if(b.hasAttribute('data-topic-reset')){color='';field.value=''}
  else return;
  paint();
 };
 field.oninput=paint;
 form.onsubmit=e=>{
  e.preventDefault();e.stopPropagation();
  const next=paint();
  if(!next){field.focus();return}
  if(view!=='roadmap'||topic!==noteCurrent(notebook)||window.tmPin?.locked){modal.close();return}
  modal.close();
  if(current.color===next.color&&current.emoji===next.emoji)return;
  // Keep the mounted document and Freeform editor, including their undo history.
  topic.appearance=next;
  const row=$('.noteTopic[aria-current="true"]'),heading=$('#noteHeading');
  for(const el of [row,heading]){
   if(next.color)el.dataset.topicColor=next.color;else delete el.dataset.topicColor;
  }
  row.querySelector('.topicName').innerHTML=heading.innerHTML=topicLabel(topic.title,next);
  persistNotebook();
 };
 paint();
}
function askTopicDelete(){
 const topic=noteCurrent(notebook);
 if(!topic||modal.open)return;
 const count=calendarEntries().filter(e=>e.topic===topic.id).length;
 const linked=count===1?'The linked event will stay on your calendar.':count+' linked events will stay on your calendar.';
 dialog('Delete topic?',
  '<div class="modalBody projectWarning"><strong>'+topicLabel(topic.title,topic.appearance)+'</strong>'+
  '<p>This will permanently delete this topic, including its notes, attachments and Freeform page.</p>'+
  (count?'<p>'+linked+'</p>':'')+'</div>',
  button('cancel','Cancel')+'<button type="submit" class="primary confirmProjectDelete">Delete topic</button>');
 modal.querySelector('.actions button').focus();
 modal.querySelector('form').onsubmit=e=>{
  e.preventDefault();e.stopPropagation();
  if(!modal.open||view!=='roadmap'||topic!==noteCurrent(notebook)||window.tmPin?.locked){modal.close();return}
  if(loadIssue&&!cloudEngine?.ready){showError('Storage unavailable. Check your saved notebook before deleting a topic.');return}
  endDictation(true);
  const previous=notebook;
  notebook=withoutNotebookTopic(previous,topic.id);
  persist();
  if(!saved&&!cloudEngine?.ready){
   notebook=previous;
   showError('Could not save on this device. Your topic was kept.');return;
  }
  modal.close();render();
  ($('.noteTopic[aria-current="true"]')||$('.noteAdd')).focus({preventScroll:true});
  toast('Topic deleted.');
 };
}
function notebookAction(key,id){
 if(key==='note-delete'){askTopicDelete();return}
 if(key==='note-appearance'){openTopicAppearance();return}
 if(key==='note-what-if'){void openWhatIf();return}
 if(key==='note-royal'){if(dictationSession){toast('Stop dictation first.');return}void openRoyal();return}
 if(key==='note-tm-budget'){void openTmBudget();return}
 if(key==='note-nour'){
  if(dictationSession){toast('Stop dictation before opening Nour Quran.');return}
  void openNour();return;
 }
 if(key==='note-up'||key==='note-down'){
  if(moveTopic(notebook,notebook.selected,key==='note-up'?-1:1)){
   persist();
   const active=$('.noteTopic[aria-current="true"]');
   const list=$('#noteTopics');
   const i=notebook.topics.indexOf(noteCurrent(notebook));
   active.remove();list.insertBefore(active,list.children[i]||null);
   $('[data-act="note-up"]').disabled=i===0;
   $('[data-act="note-down"]').disabled=i===notebook.topics.length-1;
   updateStorageLabel();
  }
  return;
 }
 if(key==='note-dictate'){toggleDictation();return;}
 if(key==='note-rename'){
   const field=$('#renameTopic'),form=$('#renameTopicForm');form.hidden=false;
   field.value=noteCurrent(notebook).title;$('#renameTopicError').hidden=true;
   $('#renameTopicButton').setAttribute('aria-expanded','true');field.focus();field.select();return;
 }
 if(key==='note-rename-cancel'){
   $('#renameTopicForm').hidden=true;$('#renameTopicButton').setAttribute('aria-expanded','false');
   $('#renameTopicButton').focus();return;
 }
 if(key==='note-select'){
   if(!notebook.topics.some(t=>t.id===id))return;
   notebook.selected=id;persist();render();
   const active=$('.noteTopic[aria-current="true"]');active?.focus({preventScroll:true});
   if(window.innerWidth<=650)$('#noteHeading')?.scrollIntoView({block:'nearest',behavior:'smooth'});
 }else if(key==='note-add'){
   $('#newTopicForm').hidden=false;$('#newTopic').focus();
 }else if(key==='note-cancel'){
   $('#newTopicForm').hidden=true;$('#newTopic').value='';$('.noteAdd').focus();
 }
}
function addNotebookTopic(title){
 title=title.trim().slice(0,120);if(!title)return false;
 const existing=notebook.topics.find(t=>t.title.toLowerCase()===title.toLowerCase());
 if(existing){notebook.selected=existing.id;return true}
 if(notebook.topics.length>=500)return false;
 const topic={id:rdNewId(),title,text:''};notebook.topics.push(topic);notebook.selected=topic.id;return true;
}
function renameNotebookTopic(book,id,title){
 const topic=book.topics.find(t=>t.id===id);
 const name=typeof title==='string'?title.trim().slice(0,120):'';
 if(!topic||!name)return 'Enter a topic name.';
 if(book.topics.some(t=>t.id!==id&&t.title.toLowerCase()===name.toLowerCase()))return 'A topic with that name already exists.';
 topic.title=name;
 return '';
}
function saveNotebookText(text,styles){
 if(styles?.length)noteCurrent(notebook).styles=safeStyles({text,styles});else delete noteCurrent(notebook).styles;
 noteCurrent(notebook).text=noteText(text);
 persistNotebook();
}
function noteSaveStatus(){
 const label=$('#noteSave');
 if(label)label.textContent=cloudUser?cloudText():saved?'Saved on device':'Not saved — export a backup';
}
function persistNotebook(){
 persist();
 noteSaveStatus();
 const preview=$('.noteTopic[aria-current="true"] .notePreview');
 if(preview){const excerpt=noteExcerpt(noteCurrent(notebook));preview.textContent=excerpt;preview.hidden=!excerpt;}
 updateStorageLabel();
}
