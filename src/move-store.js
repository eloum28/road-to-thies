// One calendar, two views. Keep planner-only preferences and costs in the notebook.
// Never duplicate calendar notes, attachment bodies, completion or deadlines.
const moveGroups=['Passports & IDs','Travel','Apartment exit','Office transition','SenCargo shipments','Vehicles','Home repairs','Solar planning','Hajj','Finances','Healthcare','Life in Thiès','US ties'];
function cleanMovePlanner(raw){
 const name=(n,len=80)=>typeof n==='string'?n.trim().slice(0,len):'';
 const groups=[...new Set((Array.isArray(raw.groups)?raw.groups:[]).map(g=>name(g)).filter(Boolean))];
 if(!groups.length)groups.push(...moveGroups);
 const extra=[];
 for(const x of Array.isArray(raw.extra)?raw.extra:[]){
  if(!rdIdOK(x?.id))continue;
  const links=[];
  for(const a of Array.isArray(x.links)?x.links:[]){
   const url=name(a?.url,4096);
   if(/^https?:\/\//i.test(url))links.push({name:name(a.name,200),url});
  }
  extra.push({id:x.id,group:name(x.group),unit:x.unit==='USD'?'USD':'CFA',
   amount:Number.isFinite(x.amount)&&x.amount>=0?x.amount:null,links:links.slice(0,30)});
 }
 return {title:name(raw.title,42)||'Move to Thiès',origin:name(raw.origin,45),destination:name(raw.destination,45)||'Senegal',
  departure:calendarDay(raw.departure)?raw.departure:'',flight:rdIdOK(raw.flight)?raw.flight:'',
  rate:raw.rate>0&&Number.isFinite(raw.rate)?raw.rate:540,
  horizon:[3,7,14,30,60].includes(raw.horizon)?raw.horizon:7,
  accent:['blue','forest','plum','clay'].includes(raw.accent)?raw.accent:'blue',
  compact:!!raw.compact,showBanner:raw.showBanner!==false,showCalendar:raw.showCalendar!==false,
  groups,defaultGroup:groups.includes(raw.defaultGroup)?raw.defaultGroup:groups[0],extra};
}
function moveSnapshot(book){
 const {extra,...options}=cleanMovePlanner(book.movePlanner||{});
 const details=new Map(extra.map(x=>[x.id,x])),events=book.calendar||[],lookup=new Map(events.map(e=>[e.id,e]));
 const items=events.map(e=>{
  const {files,done,waiting,...data}=e,x=details.get(e.id);
  const group=x?.group||e.area||options.defaultGroup;
  if(!options.groups.includes(group))options.groups.push(group);
  return {...data,group,unit:x?.unit||'CFA',amount:x?.amount??null,links:x?.links||[],
   status:done?'Complete':waiting||e.after&&!lookup.get(e.after)?.done?'Waiting':'Open',
   attachments:files.map(file=>file.name)};
 });
 if(!lookup.has(options.flight))options.flight='';
 if(options.flight)options.departure=lookup.get(options.flight).date;
 return {items,options,topics:book.topics.map(({id,title})=>({id,title}))};
}
function moveRevision(book,change){
 const state=moveSnapshot(book);
 let events=book.calendar||[],options=state.options;
 let extras=state.items.map(({id,group,unit,amount,links})=>({id,group,unit,amount,links}));
 if(change.options){
  const {names,...next}=change.options;
  const groups=names.map(n=>n.label.trim());
  if(!groups.length||groups.some(g=>!g||g.length>80)||new Set(groups.map(g=>g.toLowerCase())).size!==groups.length)
   throw Error('Enter a unique name for each group.');
  const renamed=new Map(names.filter(n=>n.old).map(n=>[n.old,n.label.trim()]));
  for(const x of extras){
   if(!renamed.has(x.group))throw Error('Move all tasks out of a group before removing it.');
   x.group=renamed.get(x.group);
  }
  if(!next.title.trim()||!next.destination.trim()||(next.departure||next.flight)&&!calendarDay(next.departure)||!Number.isFinite(next.rate)||next.rate<=0)throw Error('Check your title, destination, date and exchange rate.');
  options={...next,groups};
  if(options.flight)events=events.map(e=>e.id===options.flight?{...e,date:options.departure}:e);
 }else if(change.remove){
  if(!events.some(e=>e.id===change.remove))throw Error('This task is no longer on the calendar.');
  events=events.filter(e=>e.id!==change.remove).map(e=>e.after===change.remove?{...e,after:''}:e);
  extras=extras.filter(x=>x.id!==change.remove);
  if(options.flight===change.remove)options.flight='';
 }else{
  const t=change.item,old=events.find(e=>e.id===t.id);
  if(!t.title.trim()||!options.groups.includes(t.group))throw Error('Enter a task name and select a group.');
  if(t.topic&&!book.topics.some(x=>x.id===t.topic)&&t.topic!==old?.topic)throw Error('Choose a current notebook topic.');
  if(t.links.some(a=>!/^https?:\/\//i.test(a.url)||a.url.length>4096))throw Error('Use an HTTP or HTTPS document address.');
  if(t.amount!==null&&(!Number.isFinite(t.amount)||t.amount<0))throw Error('Enter a valid cost.');
  const parent=events.find(e=>e.id===t.after);
  const e={...old,id:t.id,title:t.title,date:t.date,time:t.time||'',note:t.note,topic:t.topic||'',follow:t.follow,
   area:old&&state.items.find(x=>x.id===t.id).group===t.group?old.area:t.group,
   done:t.status==='Complete',after:t.status==='Open'&&!parent?.done?'':t.after,
   waiting:t.status==='Waiting'&&(!parent||parent.done)};
  events=old?events.map(x=>x.id===t.id?e:x):[...events,e];
  extras=extras.filter(x=>x.id!==t.id);
  extras.push({id:t.id,group:t.group,amount:t.amount,unit:t.unit,links:t.links});
  if(t.id===options.flight)options.departure=t.date;
 }
 return {...book,calendar:cleanCalendar(events),movePlanner:cleanMovePlanner({...options,extra:extras})};
}
let moveSession=null;
function moveClose(){
 const old=moveSession;moveSession=null;
 old?.unmount();
}
function moveBusy(){return !!moveSession?.editing()}
function moveStatus(){
 return cloudUser?cloudText():saved?'Saved on device':'Save a backup';
}
function moveRefresh(){
 if(moveSession&&!window.tmPin?.locked)moveSession.refresh(moveSnapshot(notebook),moveStatus());
}
function mountMove(){
 if(window.tmPin&&(window.tmPin.locked||!cloudUser))return;
 const page=$('#page');
 if(window.tmPin&&!cloudEngine?.ready){
  page.innerHTML='<p>Loading your private calendar…</p><button class="outline" id="moveRetry">Retry sync</button>';
  $('#moveRetry').onclick=()=>tickCloud();return;
 }
 if(moveSession?.host.isConnected){moveRefresh();return}
 moveClose();
 const user=cloudUser?.id;
 const host=document.createElement('div');host.id='movePlanner';page.replaceChildren(host);
 const check=()=>{
  if(view!=='move'||!host.isConnected||user!==cloudUser?.id||window.tmPin?.locked||window.tmPin&&!cloudEngine?.ready)
   throw Error('Unlock your notebook and reopen the planner.');
 };
 const api={
  save(change){
   check();
   if(cloudEngine?.conflict)throw Error('Review the sync conflict in TM Home before editing.');
   if(loadIssue&&!cloudEngine?.ready)throw Error('Check your saved plan before editing.');
   const prior=notebook,next=moveRevision(prior,change);
   if(new Blob([JSON.stringify(getSyncPayload(s,next))]).size>9500000)throw Error('Plan too large. Use a document link instead of an attachment.');
   notebook=next;
   try{
    persist();
    if(!saved&&!cloudEngine?.ready)throw Error('Could not save. Check your device storage.');
   }catch(err){notebook=prior;throw err}
   updateStorageLabel();
   return moveSnapshot(notebook);
  },
  refresh(){check();if(cloudEngine?.conflict)openCloudDialog();else if(cloudUser)void tickCloud();else moveRefresh()},
  status:moveStatus,newId:rdNewId,
  attachment(id,i){check();const a=calGet(id)?.files[i];if(a){const l=document.createElement('a');l.href=a.data;l.download=a.name;l.click()}},
  backup(){check();download(JSON.stringify({format:'tm-senegal-1',plan:{...s,itineraryVersion:2},notebook}),'application/json','TM-Home-backup.json')},
  leave(){check();location.hash='roadmap'}
 };
 moveSession={host,...window.mountMoveUI(host,api,moveSnapshot(notebook))};
}
