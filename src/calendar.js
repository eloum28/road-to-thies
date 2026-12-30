// Only notebook.calendar persists. The active view and undo history belong to the current session.
Object.assign(sym,{
 bell:'<path d="M5 10a7 7 0 0 1 14 0v4l2 4H3l2-4zM10 21h4"/>',
 search:'<circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/>',
 prev:'<path d="m15 6-6 6 6 6"/>',
 timeline:'<path d="M3 5h9M9 12h9M12 19h9"/><circle cx="15" cy="5" r="2"/><circle cx="6" cy="12" r="2"/><circle cx="9" cy="19" r="2"/>',
 note:'<path d="M4 3h16v12l-6 6H4zM14 21v-6h6M8 8h8M8 12h4"/>',
 copy:'<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M15 5V3H3v12h2"/>',
 undo:'<path d="M9 4 3 10l6 6M3 10h11a6 6 0 0 1 0 12"/>'
});
function calendarEntries(){return notebook.calendar||[]}
function calendarLabel(e){return e.area||notebook.topics.find(t=>t.id===e.topic)?.title||'General'}
const calGet=id=>calendarEntries().find(e=>e.id===id);
const calWaiting=e=>!e.done&&(e.waiting||e.after&&!calGet(e.after)?.done);
const calWaitingText=e=>e.waiting?'Waiting':('Waiting for “'+calGet(e.after).title+'”');
const calOpenFollow=e=>!e.done&&e.follow&&e.date!==e.follow;
const calDate=d=>new Date(d+'T12:00:00Z');
const calShift=(day,n)=>new Date(calDate(day).valueOf()+n*86400000).toISOString().slice(0,10);
const calBound=day=>day<CAL_START?CAL_START:day>CAL_END?CAL_END:day;
function calToday(){
 const now=new Date();
 return [now.getFullYear(),now.getMonth()+1,now.getDate()].map(n=>String(n).padStart(2,'0')).join('-');
}
const calFmt=(day,options={month:'short',day:'numeric',year:'numeric'})=>calDate(day).toLocaleDateString('en-US',{...options,timeZone:'UTC'});
const calLong=day=>calFmt(day,{weekday:'long',month:'long',day:'numeric',year:'numeric'});
const calTime=e=>e.time?`${(+e.time.slice(0,2)%12)||12}:${e.time.slice(3)} ${+e.time.slice(0,2)<12?'AM':'PM'}`:'';
const calSort=(a,b)=>a.date.localeCompare(b.date)||a.time.localeCompare(b.time)||a.title.localeCompare(b.title);
const calCurrent=()=>({mode:'today',day:calBound(calToday()),id:'',history:[],seen:calToday()});
let cal=calCurrent(),calDrag='';
function calendarBeforeRender(){
 if($('#calDialog').open)closeCalendarEditor();
 const review=$('#calReview');
 if(review.open)review.close();
 review.replaceChildren();
 // Never carry private undo data between accounts or across plan replacements.
 if(cal.book!==notebook){
  const owner=cloudUser?.id||'guest';
  cal={...(cal.owner===owner?cal:calCurrent()),history:[],book:notebook,owner};
 }
}
function calBtn(act,key,body,cls='',attrs=''){
 return `<button type="button" class="${cls}" data-cal="${act}" data-key="${escapeHTML(key)}" ${attrs}>${body}</button>`;
}
function calIcon(act,key,name,label,disabled=false){
 return calBtn(act,key,icon(name,19),'cal-icon',`title="${escapeHTML(label)}" aria-label="${escapeHTML(label)}" ${disabled?'disabled':''}`);
}
function calendarNotebookBar(topic){
 const rows=calendarEntries().filter(e=>e.topic===topic.id).sort(calSort);
 const first=rows.find(e=>!e.done)||rows.at(-1);
 return `<div class="cal-book">${calBtn('schedule',topic.id,icon('calendar',16)+'Schedule event')}
 ${first?calBtn('topic',topic.id,escapeHTML(`${rows.length} linked · ${calFmt(first.date)}  ${first.title}`)+icon('next',14)):''}</div>`;
}
function calProgress(list){
 const count=list.filter(e=>e.done).length;
 return `<span class="cal-progress">${list.length?`${count} of ${list.length} done`:'No events'}<progress value="${count}" max="${list.length||1}" aria-label="Completed events"></progress></span>`;
}
function calChange(list,day,id,undo=false){
 if(loadIssue&&!cloudEngine?.ready)throw Error('Storage unavailable. Check your saved plan before adding an event.');
 const next=cleanCalendar(list),previous=calendarEntries();
 if(new Blob([JSON.stringify({plan:s,notebook:{...notebook,calendar:next}})]).size>9500000)
  throw Error('This plan is too large to sync. Remove an attachment or use a link instead.');
 const prior=notebook.calendar,wasSaved=saved;
 notebook.calendar=next;
 persist();
 if(!saved&&!cloudEngine?.ready){
  if(prior)notebook.calendar=prior;else delete notebook.calendar;
  saved=wasSaved;
  throw Error('Could not save on this device. Try a smaller attachment or a link.');
 }
 if(!undo)cal.history=[...cal.history.slice(-7),{list:previous,day:cal.day,id:cal.id}];
 cal.day=day;cal.id=id;
 if(view==='calendar')calPaint();
 else if(view==='roadmap'){
  const bar=$('.cal-book');if(bar)bar.outerHTML=calendarNotebookBar(noteCurrent(notebook));
 }
 updateStorageLabel();
 if(!saved)toast('Not saved on this device. Export a backup from Plan files.');
}
function saveCalendarEvent(event){
 const entries=calendarEntries(),prior=calGet(event.id);
 const list=prior?entries.map(e=>e.id===event.id?event:e):[...entries,event];
 calChange(list,event.date,event.id);
 if(saved)toast(prior?'Event updated':'Added to calendar · '+calFmt(event.date));
 return true;
}
function calItems(day,list=calendarEntries()){
 return list.filter(e=>e.date===day||calOpenFollow(e)&&e.follow===day)
 .sort((a,b)=>Number(a.done)-Number(b.done)||calSort(a,b));
}
function calCheck(e){
 const waiting=calWaiting(e);
 const text=waiting?calWaitingText(e):(e.done?'Reopen ':'Complete ')+e.title;
 return calBtn('toggle',e.id,e.done?icon('done',16):waiting?icon('lock',13):'','cal-check',
 `aria-label="${escapeHTML(text)}" title="${escapeHTML(text)}" aria-pressed="${e.done}" ${waiting?'disabled':''}`);
}
function calRow(e,day,selected,detail=true,showDate=false){
 const reminder=e.date!==day;
 const preview=selected&&e.note?`<small class="cal-preview">${escapeHTML(e.note.slice(0,170))}</small>`:'';
 const sub=calWaiting(e)?calWaitingText(e):reminder?'Follow up · '+calFmt(e.date):calTime(e);
 return `<div class="cal-row${e.done?' is-done':''}${selected?' is-selected':''}">
  ${calCheck(e)}
  ${calBtn('select',e.id,`<span><b>${showDate?`<time>${calFmt(e.date)}</time> `:''}${reminder?icon('bell',15)+' ':''}${escapeHTML(e.title)} ${e.note||e.files.length?icon('note',15):''}</b>${sub?`<small>${escapeHTML(sub)}</small>`:''}${preview}</span>${detail?`<em>${escapeHTML(calendarLabel(e))}</em>`:''}`,'cal-row-open',`aria-pressed="${selected}"`)}
  ${calIcon('edit',e.id,'edit','Edit '+e.title)}
 </div>`;
}
function calLinkify(note){
 return note.split(/(https?:\/\/[^\s<>"']+)/i).map((part,i)=>i%2
  ?`<a href="${escapeHTML(part)}" rel="noopener noreferrer" target="_blank">${escapeHTML(part)}</a>`:escapeHTML(part)).join('');
}
function calNote(e){
 if(!e){
  const populated=notebook.topics.filter(t=>t.text.trim()||t.board?.boxes.length||t.board?.strokes.length);
  const topics=(populated.length?populated:notebook.topics).slice(0,5);
  return `<div class="cal-empty-note"><span class="cal-kicker">From your notebook</span>
   <h2>Schedule by topic</h2><p>${topics.length?'Choose a topic to link a new event to your notes.':'Add a topic in Notebook to link it to an event.'}</p>
   ${topics.map(t=>calBtn('schedule',t.id,icon('folder',17)+`<span>${escapeHTML(t.title)}</span>`+icon('plus',16),'cal-pick')).join('')}
   <a href="#roadmap">Open notebook ${icon('next',15)}</a></div>`;
 }
 const topic=notebook.topics.find(t=>t.id===e.topic);
 const after=calGet(e.after),children=calendarEntries().filter(x=>x.after===e.id);
 return `<article class="cal-note">
  <div class="cal-between"><span class="cal-kicker">Event note</span>${calIcon('edit',e.id,'edit','Edit event note')}</div>
  <h2>${escapeHTML(e.title)}</h2>
  <div class="cal-meta">${calFmt(e.date)}${e.time?' · '+calTime(e):''} &nbsp;/&nbsp; ${escapeHTML(calendarLabel(e))}</div>
  ${e.note?`<div class="cal-prose">${calLinkify(e.note)}</div>`:calBtn('edit',e.id,icon('edit',16)+'Write a note','cal-write')}
  ${e.files.map(f=>`<a class="cal-file" download="${escapeHTML(f.name)}" href="${f.data}">${f.data.startsWith('data:image/')?`<img alt="" src="${f.data}">`:''}<span>${icon('download',16)}${escapeHTML(f.name)}</span></a>`).join('')}
  ${!e.done&&e.follow?`<div class="cal-reminder">${icon('bell')}<span>Follow up ${calFmt(e.follow)}<small>Only while this event is open</small></span></div>`:''}
  ${after?calBtn('jump',after.id,icon(after.done?'done':'lock',16)+escapeHTML((after.done?'Completed':'First')+' · '+after.title),'cal-rel'):''}
  ${children.map(child=>calBtn('jump',child.id,icon('next',16)+escapeHTML(`Next · ${calFmt(child.date)} · ${child.title}`),'cal-rel')).join('')}
  ${topic?calBtn('book',topic.id,icon('folder',16)+escapeHTML(topic.title),'cal-rel'):''}
  <div class="cal-actions">${calBtn('edit',e.id,icon('edit',16)+'Edit')}${calBtn('move',e.id,icon('calendar',16)+'Move')}${calBtn('copy',e.id,icon('copy',16)+'Duplicate')}${calBtn('remove',e.id,icon('bin',16)+'Remove','cal-delete')}</div>
  ${calBtn('chain',e.id,icon('plus',16)+'Add a next step','cal-write')}
 </article>`;
}
function calArrows(byMonth=false){
 const monday=calShift(cal.day,-((calDate(cal.day).getUTCDay()+6)%7));
 const start=byMonth?cal.day.slice(0,7)===CAL_START.slice(0,7):monday<=CAL_START;
 const end=byMonth?cal.day.slice(0,7)===CAL_END.slice(0,7):calShift(monday,6)>=CAL_END;
 return `<div class="cal-arrows">${calIcon('prev','','prev',byMonth?'Previous month':'Previous week',start)}${calIcon('next','','next',byMonth?'Next month':'Next week',end)}</div>`;
}
function calAgenda(rows,selected,compact=false){
 return `<div class="cal-between cal-agenda-title"><h2>${compact?calLong(cal.day):cal.day===calToday()?'Today':'Schedule'}</h2>
 ${rows.length?calProgress(rows):''}
  ${rows.length?calIcon('add','','plus','Add event on '+calFmt(cal.day)):''}</div>
 ${rows.map(e=>calRow(e,cal.day,e===selected,!compact)).join('')||
 `<form id="calQuick"><input required maxlength="160" placeholder="Add an event for ${calFmt(cal.day)}" aria-label="Quick event title"><button type="submit">${icon('plus',17)}Add</button></form>`}`;
}
function calSummary(e,day=e.date){
 return calBtn('jump',e.id,`<time>${calFmt(day,{month:'short',day:'numeric',year:'numeric'})}</time>
 <span>${day!==e.date?'Follow up · ':''}${escapeHTML(e.title)}${calWaiting(e)?'<small>'+escapeHTML(calWaitingText(e))+'</small>':''}</span>${icon('next',16)}`,'cal-summary',`data-date="${day}"`);
}
function calFocus(list,rows,selected){
 const start=calShift(cal.day,-((calDate(cal.day).getUTCDay()+6)%7));
 let week='';
 for(let i=0;i<7;i++){
  const d=calShift(start,i),items=calItems(d,list);
  const mark=items.length&&items.every(e=>e.done)?icon('done',14):'<i></i>'.repeat(Math.min(items.length,3));
  week+=calBtn('day',d,`<small>${calFmt(d,{weekday:'short'})}</small><strong>${+d.slice(8)}</strong><span>${mark}</span>`,'cal-day',`aria-label="${calLong(d)}" aria-pressed="${d===cal.day}" ${d===calToday()?'aria-current="date"':''} ${calendarDay(d)?'':'disabled'}`);
 }
 const future=list.filter(e=>!e.done).flatMap(e=>[e.date,...(calOpenFollow(e)?[e.follow]:[])].filter(d=>d>cal.day).map(d=>({d,e}))).sort((a,b)=>a.d.localeCompare(b.d));
 const overdue=list.filter(e=>!e.done&&e.date<calToday());
 return `<div class="cal-split"><section class="cal-main">
  <div class="cal-between"><h1>${calLong(cal.day)}</h1>${calArrows()}</div>
  <div class="cal-week">${week}</div>
  ${overdue.length&&cal.day===calBound(calToday())?calBtn('review','',icon('clock',16)+`${overdue.length} still open from earlier dates`+icon('next',14),'cal-overdue'):''}
  ${calAgenda(rows,selected)}
  <section class="cal-upcoming"><h2>Coming up</h2>${future.slice(0,5).map(x=>calSummary(x.e,x.d)).join('')||'<p>No upcoming events.</p>'}
  ${future.length>3?calBtn('find','','All events '+icon('next',14),'cal-write'):''}</section>
  </section><aside class="cal-side">${calNote(selected)}</aside></div>`;
}
function calGrid(list,rows,selected){
 const key=cal.day.slice(0,7),first=key+'-01';
 const start=calShift(first,-((calDate(first).getUTCDay()+6)%7));
 let grid='';
 for(let i=0;i<42;i++){
  const day=calShift(start,i);
  if(i>=28&&i%7===0&&day.slice(0,7)>key)break;
  const items=calItems(day,list),disabled=!calendarDay(day);
  grid+=`<div class="cal-cell${day===cal.day?' is-active':''}${!day.startsWith(key)?' is-outside':''}${disabled?' is-locked':''}" ${disabled?'':`data-drop="${day}"`}>
   ${calBtn('day',day,`<span>${+day.slice(8)}</span><small>${items.slice(0,3).map(e=>`<i class="cal-color-${calColor(e)}"></i>`).join('')}</small>`,'cal-number',`aria-pressed="${day===cal.day}" aria-label="${calLong(day)}, ${items.length} events" ${day===calToday()?'aria-current="date"':''} ${disabled?'disabled':''}`)}
   ${items.slice(0,3).map(e=>calBtn('jump',e.id,(day!==e.date?icon('bell',13):e.done?icon('done',13):calWaiting(e)?icon('lock',12):'')+`<span>${escapeHTML(e.title)}</span>`,'cal-chip cal-color-'+calColor(e)+(e.done?' completed':''),`title="${escapeHTML(e.title)}" data-date="${day}" ${day===e.date?`draggable="true" data-drag="${e.id}"`:''}`)).join('')}
   ${items.length>3?calBtn('day',day,`+${items.length-3} more`,'cal-more'):''}
  </div>`;
 }
 return `<div class="cal-split"><section class="cal-main">
  <div class="cal-month-heading"><h1>${calFmt(first,{month:'long',year:'numeric'})}</h1>${calArrows(true)}${calProgress(list.filter(e=>e.date.startsWith(key)))}</div>
  <div class="cal-grid">${['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(w=>`<b>${w}</b>`).join('')}${grid}</div>
  <p class="cal-tip">Select a day to see its events. Drag an event to move it, or use Move in its note.</p>
  </section><aside class="cal-side">${calAgenda(rows,selected,true)}${selected?calNote(selected):''}</aside></div>`;
}
function calColor(e){return parseInt(noteFingerprint(calendarLabel(e)),16)%5}
function calPicker(){
 const year=+cal.day.slice(0,4);
 const options=(n,first,selected,label)=>Array.from({length:n},(_,i)=>{
  const value=first+i;
  return `<option value="${value}" ${value===selected?'selected':''}>${label(value)}</option>`;
 }).join('');
 return `<div class="cal-picker"><select id="calMonth" aria-label="Jump to month">${options(12,1,+cal.day.slice(5,7),m=>calFmt(ym(2027*12+m-1)+'-01',{month:'long'}))}</select>
 <select id="calYear" aria-label="Jump to year">${options(+CAL_END.slice(0,4)-(+CAL_START.slice(0,4))+1,+CAL_START.slice(0,4),year,y=>y)}</select></div>`;
}
document.addEventListener('change',ev=>{
 if(!ev.target.matches('#calMonth,#calYear'))return;
 const prefix=$('#calYear').value+'-'+$('#calMonth').value.padStart(2,'0');
 const first=calBound(prefix+'-01');
 const event=calendarEntries().filter(e=>e.date.startsWith(prefix)).sort(calSort)[0];
 cal.day=event?.date||first;cal.id=event?.id||'';
 if(cal.mode==='today')cal.mode='month';
 calPaint();
});
function calTimeline(all){
 // Keep the original move together, then use half-year windows.
 const year=cal.day.slice(0,4);
 const start=cal.day<'2027-06-01'?CAL_START:year==='2027'?'2027-06-01':year+(cal.day.slice(5,7)<'07'?'-01-01':'-07-01');
 const end=start===CAL_START?'2027-06-01':start.slice(5,7)==='01'?year+'-07-01':(+year+1)+'-01-01';
 const list=all.filter(e=>e.date>=start&&e.date<end);
 const inWindow=d=>d>=start&&d<end;
 const groups=new Map();
 for(const event of list){
  const area=calendarLabel(event);
  if(!groups.has(area))groups.set(area,[]);
  groups.get(area).push(event);
 }
 const current=list.find(e=>e.id===cal.id)||list.find(e=>!e.done)||list[0];
 const point=d=>(calDate(d)-calDate(start))/(calDate(end)-calDate(start))*100;
 const months=[start];
 for(let i=month(start)+1;i<=month(end);i++)months.push(ym(i)+'-01');
 const axis=months.slice(0,-1).map((d,i)=>`<span style="left:${point(d)}%;width:${point(months[i+1])-point(d)}%">${calFmt(d,{month:'short'})}</span>`).join('');
 const ticks=months.slice(1,-1).map(d=>`<i style="left:${point(d)}%"></i>`).join('')+
  (inWindow(calToday())?`<i class="cal-marker" title="Today" style="left:${point(calToday())}%"></i>`:'');
 let body='';
 for(const [area,items] of groups){
  const first=items.find(e=>!e.done)||items[0],active=area===calendarLabel(current);
  const x=point(items[0].date),y=point(items.at(-1).date);
  const dates=new Map();
  for(const item of items){
   if(!dates.has(item.date))dates.set(item.date,[]);
   dates.get(item.date).push(item);
  }
  let dots='';
  for(const [d,events] of dates){
   const event=events.includes(current)?current:events.find(e=>!e.done)||events[0];
   const state=events.every(e=>e.done)?'done':calWaiting(event)?'waiting':'open';
   const label=escapeHTML(calFmt(d)+' · '+events.map(e=>e.title).join(', '));
   dots+=calBtn('select',event.id,events.length>1?events.length:state==='done'?icon('done',12):'',
    'cal-dot '+state,`style="left:${point(d)}%" aria-pressed="${event===current}" aria-label="${label}" title="${label}"`);
  }
  body+=`<div class="cal-track${active?' is-active':''}">
   ${calBtn('select',first.id,`<span><b>${escapeHTML(area)}</b><em>${first.done?'All done':calFmt(first.date)+' · '+escapeHTML(first.title)}</em></span><small>${items.filter(e=>e.done).length} / ${items.length}</small>`,'cal-area')}
   <div class="cal-points">${ticks}<div class="cal-line" style="left:${x}%;width:${y-x}%"></div>${dots}</div>
  </div>`;
 }
 return `<div class="cal-map">
 <div class="cal-between"><h1>${calFmt(start,{month:'short',year:'numeric'})} – ${calFmt(calShift(end,-1),{month:'short',year:'numeric'})}</h1>${calProgress(list)}</div>
 <div class="cal-track cal-axis"><div class="cal-area">Area <span>Done</span></div><div class="cal-points">${axis}</div></div>
 ${body||`<div class="cal-first"><h2>No events in this period</h2><p>Events appear here by notebook topic or area. Give related events the same area to see them together.</p>${calBtn('add','',icon('plus')+'Add event','cal-soft')}</div>`}
 <div class="cal-legend"><span><i class="done"></i>Done</span><span><i></i>Open</span><span><i class="waiting"></i>Waiting</span>${inWindow(calToday())?`<span class="cal-today-key">Today · ${calFmt(calToday())}</span>`:''}</div>
 </div>
 ${current?`<div class="cal-split"><section class="cal-main">
  <div class="cal-between"><h2>${escapeHTML(calendarLabel(current))}</h2>${calIcon('area',current.id,'plus','Add to this area')}</div>
  ${groups.get(calendarLabel(current)).map(e=>calRow(e,e.date,e===current,false,true)).join('')}
 </section><aside class="cal-side">${calNote(current)}</aside></div>`:''}`;
}
function calendarView(){
 const list=[...calendarEntries()].sort(calSort),rows=calItems(cal.day,list);
 const selected=rows.find(e=>e.id===cal.id)||rows[0];
 const mode=cal.mode;
 return `<section id="cal" class="mode-${mode}" aria-label="Calendar">
 <header class="cal-toolbar">
  <div class="cal-tabs" role="group" aria-label="Calendar views">${[['today','Today','list'],['month','Month','calendar'],['timeline','Timeline','timeline']].map(([key,title,ic])=>calBtn('view',key,icon(ic,17)+title,'',`aria-pressed="${mode===key}"`)).join('')}</div>
  <div class="cal-controls">${calIcon('undo','','undo','Undo calendar change',!cal.history.length)}
   ${calIcon('find','','search','Find events')}
   ${calBtn('review','',icon('clock',17)+'Weekly review','cal-review')}
   ${calBtn('add','',icon('plus',20)+'Add event','cal-add')}
  </div>
 </header>
 <div class="cal-period">${calPicker()}
 ${calendarDay(calToday())&&cal.day!==calToday()?calBtn('now','','Back to today'):''}
 </div>
 <div class="cal-sheet">${mode==='today'?calFocus(list,rows,selected):mode==='month'?calGrid(list,rows,selected):calTimeline(list)}</div>
 </section>`;
}
function calPaint(){
 if(view==='calendar')$('#page').innerHTML=calendarView();
}
function calReview(search=false,topic=''){
 const dialog=$('#calReview'),all=calendarEntries().filter(e=>!topic||e.topic===topic).sort(calSort);
 const title=topic?notebook.topics.find(t=>t.id===topic).title:search?'Find events':'Weekly review';
 const start=calToday(),end=calShift(start,6);
 const block=(name,rows)=>rows.length?`<h3>${name} · ${rows.length}</h3>`+rows.map(e=>calSummary(e)).join(''):'';
 const week=all.filter(e=>e.date>=start&&e.date<=end);
 const waiting=all.filter(e=>calWaiting(e));
 const follow=all.filter(e=>calOpenFollow(e)&&e.follow<=end).sort((a,b)=>a.follow.localeCompare(b.follow));
 const review=`<div class="cal-between"><strong>${calFmt(start)} – ${calFmt(end)}</strong>${calProgress(week)}</div>
 ${block('Still open',all.filter(e=>!e.done&&e.date<start))}
 ${follow.length?'<h3>Follow-ups due</h3>'+follow.map(e=>calSummary(e,e.follow)).join(''):''}
 ${block('Next seven days',week.filter(e=>!e.done))}
 ${block('Waiting',waiting)}
 ${block('Done this week',week.filter(e=>e.done))}
 ${!week.length?'<p>No events scheduled for the next seven days.</p>':''}`;
 dialog.innerHTML=`<div class="cal-between"><h2 id="calReviewTitle">${escapeHTML(title)}</h2>${calIcon('dismiss','','close','Close')}</div>
 ${search?'<input type="search" aria-label="Find by title, notes or area" placeholder="Find by title, notes or area" autofocus><div id="cal-results"></div>':review}`;
 if(search){
  const input=dialog.querySelector('input');
  input.oninput=()=>{
   const q=input.value.trim().toLowerCase();
   $('#cal-results').innerHTML=all.filter(e=>[e.title,e.note,calendarLabel(e),e.date,calFmt(e.date)].join(' ').toLowerCase().includes(q))
   .map(e=>calSummary(e)).join('')||'<p>No matching events.</p>';
  };
  input.oninput();
 }
 dialog.showModal();
}
function calJump(e,day){
 cal.day=day||e.date;cal.id=e.id;
 $('#calReview').close();
 if(view!=='calendar'){cal.mode='today';location.hash='calendar'}
 else calPaint();
}
document.addEventListener('submit',ev=>{
 if(ev.target.id!=='calQuick')return;
 ev.preventDefault();
 const field=ev.target.querySelector('input');
 try{saveCalendarEvent({id:rdNewId(),date:cal.day,title:field.value})}
 catch(err){toast(err.message);field.focus()}
});
function calMove(event,newDay){
 if(newDay===event.date||!calendarDay(newDay))return;
 const follow=event.follow?calShift(newDay,(calDate(event.follow)-calDate(event.date))/86400000):'';
 if(follow&&!calendarDay(follow)){
  toast('That would move the follow-up outside the calendar. Adjust it in Edit.');return;
 }
 saveCalendarEvent({...event,date:newDay,follow});
}
function calAction(el){
 const {cal:act,key,date}=el.dataset,e=calGet(key);
 switch(act){
 case 'view':
  cal.mode=key;
  if(key==='today'){cal.day=calBound(calToday());cal.id=''}
  break;
 case 'prev':case 'next':{
  const step=act==='next'?1:-1;
  cal.day=calBound(cal.mode==='month'?ym(month(cal.day)+step)+'-01':calShift(cal.day,step*7));
  cal.id='';break;
 }
 case 'day':case 'now':if(act==='now')cal.mode='today';cal.day=act==='day'?key:calBound(calToday());cal.id='';break;
 case 'jump':if(e)calJump(e,date);return;
 case 'select':
  if(!e)return;cal.id=key;if(cal.mode==='timeline')cal.day=e.date;
  break;
 case 'find':case 'review':case 'topic':calReview(act!=='review',act==='topic'?key:'');return;
 case 'dismiss':$('#calReview').close();return;
 case 'book':notebook.selected=key;location.hash='roadmap';return;
 case 'schedule':{
  const selected=window.getSelection();
  const text=selected&&$('#noteHost')?.contains(selected.anchorNode)?selected.toString().trim():'';
  openCalendarEditor({date:view==='calendar'?cal.day:calBound(calToday()),topic:key,title:text.slice(0,160),note:text.length>160?text.slice(0,20000):''});return;
 }
 case 'add':openCalendarEditor({date:cal.day});return;
 case 'area':case 'chain':
  openCalendarEditor({date:e.date,topic:e.topic,area:e.area,after:act==='chain'?key:''});return;
 case 'edit':case 'move':
  openCalendarEditor({event:e});
  if(act==='move'){
   const field=$('#calForm [name=date]');field.focus();
   try{field.showPicker?.()}catch{}
  }
  return;
 case 'copy':openCalendarEditor({event:{...e,id:rdNewId(),done:false},duplicate:true});return;
 case 'undo':{
  const prior=cal.history.at(-1);if(!prior)return;
  calChange(prior.list,prior.day,prior.id,true);cal.history.pop();calPaint();
  if(saved)toast('Calendar change undone');return;
 }
 case 'toggle':
  if(!e||calWaiting(e))return;
  calChange(calendarEntries().map(x=>x===e?{...e,done:!e.done}:x),cal.day,key);
  return;
 case 'remove':{
  const count=calendarEntries().filter(x=>x.after===key).length;
  if(!e||!confirm('Remove “'+e.title+'” from the calendar?'+(count?' This will unlink '+count+' dependent event(s).':'')))return;
  calChange(calendarEntries().filter(x=>x!==e).map(x=>x.after===key?{...x,after:''}:x),cal.day,'');
  if(saved)toast('Event removed · Use Undo to restore it');return;
 }
 default:return;
 }
 calPaint();
 if(act==='select'&&matchMedia('(max-width: 760px), (min-width: 821px) and (max-width: 975px)').matches)$('#cal .cal-note')?.scrollIntoView({block:'nearest'});
}
document.addEventListener('click',ev=>{
 const el=ev.target.closest('[data-cal]');
 try{
  if(el)calAction(el);
  else if(ev.target.closest('[data-drop]')){
   cal.day=ev.target.closest('[data-drop]').dataset.drop;cal.id='';calPaint();
  }
 }catch(err){toast(err.message)}
});
document.addEventListener('dragstart',ev=>{
 const el=ev.target.closest('[data-drag]');if(!el)return;
 calDrag=el.dataset.drag;ev.dataTransfer.effectAllowed='move';ev.dataTransfer.setData('text/plain',calDrag);
});
function clearCalDrop(){for(const cell of document.querySelectorAll('.cal-drop'))cell.classList.remove('cal-drop')}
document.addEventListener('dragover',ev=>{
 if(!calDrag)return;
 clearCalDrop();const cell=ev.target.closest('[data-drop]');
 if(cell){ev.preventDefault();cell.classList.add('cal-drop');ev.dataTransfer.dropEffect='move'}
});
document.addEventListener('dragend',()=>{calDrag='';clearCalDrop()});
document.addEventListener('drop',ev=>{
 const e=calGet(calDrag),cell=ev.target.closest('[data-drop]');
 if(!e||!cell)return;
 ev.preventDefault();calDrag='';clearCalDrop();
 try{calMove(e,cell.dataset.drop)}catch(err){toast(err.message)}
});
function calRefreshDate(){
 const today=calToday();
 if(cal.seen===today)return;
 if(cal.day===calBound(cal.seen))cal.day=calBound(today);
 cal.seen=today;calPaint();
}
setInterval(calRefreshDate,60000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)calRefreshDate()});
