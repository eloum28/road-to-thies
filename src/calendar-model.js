// Plan dates are local calendar days. Never convert an instant to a day in a different time zone.
const CAL_START='2026-12-24',CAL_END='2099-12-31',LEGACY_CAL_END='2027-05-15';
function calendarDay(value){
 if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value)||value<CAL_START||value>CAL_END)return false;
 const day=new Date(value+'T00:00:00Z');
 return Number.isFinite(day.getTime())&&day.toISOString().slice(0,10)===value;
}
function calendarCycle(list){
 // Each item has at most one prerequisite. Walk each chain once without recursion.
 const links=new Map(list.map(e=>[e.id,e.after])),checked=new Set();
 for(const event of list){
  const chain=new Set();
  let id=event.id;
  while(id&&!checked.has(id)){
   if(chain.has(id))return true;
   chain.add(id);id=links.get(id);
  }
  for(const key of chain)checked.add(key);
 }
 return false;
}
function cleanCalendar(list){
 if(!Array.isArray(list))throw Error('Invalid calendar. Expected a list of events.');
 const ids=new Set();
 const events=list.map(entry=>{
  if(!entry||!rdIdOK(entry.id)||ids.has(entry.id))throw Error('Every event needs a unique ID.');
  ids.add(entry.id);
  const {id,title,date,time='',topic='',area='',note='',follow='',after='',done=false,files=[]}=entry;
  if(typeof title!=='string'||!title.trim()||title.length>160)throw Error('Enter an event title of up to 160 characters.');
  if(!calendarDay(date)||follow!==''&&!calendarDay(follow))throw Error('Choose a date between Dec 24, 2026 and Dec 31, 2099.');
  if(typeof time!=='string'||time&&!/^([01]\d|2[0-3]):[0-5]\d$/.test(time))throw Error('Choose a valid event time.');
  if(typeof note!=='string'||note.length>20000)throw Error('Event notes can have up to 20,000 characters.');
  if(typeof area!=='string'||area.length>80||topic!==''&&!rdIdOK(topic))throw Error('Choose a topic or enter an area of up to 80 characters.');
  if(typeof done!=='boolean'||after!==''&&!rdIdOK(after))throw Error('Invalid event status or prerequisite.');
  if(!Array.isArray(files)||files.length>5)throw Error('Attach up to five files per event.');
  return {...(entry.waiting===true&&!done?{waiting:true}:{}),id,title:title.trim(),date,time,topic,area:area.trim(),note,follow,after,done,files:files.map(file=>{
   if(!file||!file.name||typeof file.data!=='string'||file.data.length>1500000||!validAttachment({...file,width:100}))throw Error('Invalid or oversized event attachment.');
   return {name:file.name,data:file.data};
  })};
 });
 if(events.some(e=>e.after&&!ids.has(e.after)))throw Error('The prerequisite is missing. Choose another event or clear the link.');
 if(calendarCycle(events))throw Error('These events would wait on each other. Choose another prerequisite.');
 return events;
}
// A missing field is a backup from before calendars. An explicit [] is an intentional clear.
function importNotebook(legacy,provided,current){
 const book=migrateNotebook(legacy,provided);
 book.topics=restoreTopicFields(book.topics,current.topics);
 if(!Object.hasOwn(book,'calendar')&&current.calendar)book.calendar=cleanCalendar(current.calendar);
 if(!book.movePlanner&&current.movePlanner)book.movePlanner=current.movePlanner;
 return book;
}

// The original reader rejects the whole plan for even one out-of-range date.
// Keep linked chains together so both readers see valid prerequisite graphs.
function packCalendar(payload){
 const book=payload.notebook,events=book.calendar;
 if(!events)return payload;
 const links=new Map(events.map(e=>[e.id,[]])),later=new Set();
 for(const e of events){
  if(e.date>LEGACY_CAL_END||e.follow>LEGACY_CAL_END)later.add(e.id);
  if(e.after){links.get(e.after).push(e.id);links.get(e.id).push(e.after)}
 }
 for(const id of later)for(const next of links.get(id))later.add(next);
 const calendar=[],calendarLater=[];
 events.forEach((e,position)=>{
  if(later.has(e.id))calendarLater.push({...e,position});
  else calendar.push(e);
 });
 return {...payload,notebook:{...book,calendar,calendarLater}};
}
function unpackCalendar(book){
 if(!Object.hasOwn(book,'calendarLater'))return book;
 const {calendarLater, ...rest}=book;
 if(!Array.isArray(calendarLater)||!Array.isArray(book.calendar))throw Error('Invalid calendar storage.');
 // Preserve the input order for revision equality, including after legacy edits.
 const events=[];let i=0;
 for(const {position,...e} of calendarLater){
  while(i<book.calendar.length&&events.length<position)events.push(book.calendar[i++]);
  events.push(e);
 }
 return {...rest,calendar:events.concat(book.calendar.slice(i))};
}

function restoreLaterCalendar(local,remote){
 const later=packCalendar(remote).notebook.calendarLater;
 if(!later?.length||!local.notebook.calendar)return local;
 const existing=new Set(local.notebook.calendar.map(e=>e.id));
 const book=unpackCalendar({...local.notebook,calendarLater:later.filter(e=>!existing.has(e.id))});
 return {...local,notebook:{...book,calendar:cleanCalendar(book.calendar)}};
}
