// The entry page shares the notebook's routes and account. Only public destinations
// belong here. A signed-in person's custom links live in their private home row.
Object.assign(sym,{
 home:'<path d="M3 10 12 3l9 7v11h-6v-7H9v7H3Z"/>',
 external:'<path d="M6 18 18 6M7 6h11v11"/>',
 globe:'<circle cx="12" cy="12" r="9.5"/><ellipse cx="12" cy="12" rx="4.5" ry="9.5"/><path d="M2.5 12h19"/>',
 mail:'<rect x="2" y="4" width="20" height="16" rx="3"/><path d="m3 6 9 7 9-7"/>',
 book:'<path d="M2 4q5-2 10 1 5-3 10-1v15q-5-2-10 1-5-3-10-1zM12 5v15"/>',
 chart:'<path d="M3 4v16h18M7 15l4-5 4 3 6-8m-6 0h6v6"/>',
 chat:'<path d="M21 11.5a9 9 0 0 1-13 8L3 21l1.5-5.1A9 9 0 1 1 21 11.5Z"/><path d="M8 12h.01m4 0h.01m4 0h.01" stroke-width="2.7"/>',
 tools:'<rect x="3" y="7" width="18" height="14" rx="2"/><path d="M8 7V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v3M3 12q9 4 18 0M12 12v4"/>',
 favorite:'<path d="m12 2 3 6.5 7 1-5 5 1 7-6-3.3-6 3.3 1-7-5-5 7-1Z"/>',
 eye:'<path d="M2 12q10-16 20 0-10 16-20 0Z"/><circle cx="12" cy="12" r="3"/>',
 private:'<path d="m3 3 18 18M9 5q8-2 13 7l-3 4M5 7l-3 5q6 10 14 6M10 10a3 3 0 0 0 4 4"/>',
 link:'<path d="M10 13a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-2 2m3 6a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l2-2"/>'
});
const homeGroups={
 Quick:['Quick access','favorite'],News:['News','globe'],Banking:['Banking','bank'],
 Investing:['Investing & retirement','chart'],Faith:['Quran & faith','book'],
 Tools:['Tools & projects','tools'],Email:['Email','mail'],Personal:['Personal','link']
};
const atlasOrigin=workApps.atlas[4];
const homeDefaults=[
 ['atlas','Quick',workApps.atlas[0],atlasOrigin,'compass'],
 ['banks','Quick','Banking','#home','bank'],
 ['inbox','Quick','Gmail','https://mail.google.com/mail/u/#inbox','gmail'],
 ['unread','Quick','Unread mail','https://mail.google.com/mail/u/#search/is%3Aunread','mail'],
 ['chatgpt','Quick','ChatGPT','https://chatgpt.com/','chat'],
 ['drive','Quick','Google Drive','https://drive.google.com/drive/','drive'],
 ['thies','Quick','Road to Thiès','#overview','flag'],
 ['portfolio','Quick','TM Portfolio','https://tmportfolio.gestionimo.com/','overview'],
 ['latest','News','Latest headlines',atlasOrigin+'latest'],
 ['senegal','News','Senegal & Thiès',atlasOrigin+'#edition-senegal'],
 ['following','News','Following',atlasOrigin+'my-countries'],
 ['world','News','World map',atlasOrigin+'explore'],
 ['saved','News','Saved articles',atlasOrigin+'saved'],
 ['topics','News','Topics',atlasOrigin+'topics'],
 ['halal','Investing','Halal Portfolio',workApps.halal[4]],
 ['zakat','Investing','Zakat Planner',workApps.zakat[4]],
 ['retirement','Investing','Retirement Calculator',workApps.retirement[4]],
 ['ssa','Investing','Social Security Calculator','https://ssa.gestionimo.com/'],
 ['wealth','Investing','3-Year Wealth Visualizer',workApps.wealth[4]],
 ['quran','Faith','Quran.com','https://quran.com/'],
 ['tanzil','Faith','Tanzil','https://tanzil.net/'],
 ['easyquran','Faith','Easy Quran','https://quran-explorer.gestionimo.com/'],
 ['house','Faith','House of Quran','https://www.houseofquran.com/'],
 ['divine','Faith','Divine Read','https://dear.gestionimo.com/'],
 ['github','Tools','GitHub','https://github.com/'],
 ['vercel','Tools','Vercel','https://vercel.com/'],
 ['gemini','Tools','Gemini','https://gemini.google.com/'],
 ['solar','Tools','Off-grid solar','https://sol.gestionimo.com/'],
 ['woyofal','Tools','Woyofal Estimator','https://woyofal.gestionimo.com/']
];
const homeGoogleServices={
 gmail:{name:'Gmail',description:'Gmail and Unread mail will both open this account.'},
 drive:{name:'Google Drive',description:'Google Drive will open this account. Your Gmail setting stays the same.'}
};
function homeDefaultEntry([id,group,label,url,glyph]){
 const service=id==='drive'?'drive':id==='inbox'||id==='unread'?'gmail':null;
 if(service){
  // Select each service by address, independent of Google sign-in order.
  const address=googleAccountAddress(homeState?.config[service]?.address);
  const target=new URL(url);
  if(address)target.searchParams.set('authuser',address);
  url=address?target.href:'https://accounts.google.com/AccountChooser?continue='+encodeURIComponent(url);
 }
 const override=Object.hasOwn(workApps,id)&&workspaceURL(workspaceState?.config[id]?.url,id);
 return {id,group,label,url:override||url,glyph,hidden:homeLinkHidden(id)};
}
function homeEntries(includeHidden=false){
 const out=homeDefaults.map(homeDefaultEntry);
 for(const id of appKeys){
  const pref=workspaceState?.config[id],app=workApps[id];
  if(!pref?.pin||out.some(l=>l.id===id&&l.group==='Quick'))continue;
  out.push({id:'pin-'+id,group:'Quick',label:app[0],url:workspaceURL(pref.url,id)||app[4]||'#'+id,glyph:'overview',hidden:homeLinkHidden('pin-'+id)});
 }
 // Resolve the launch target only when displaying links. Customize still edits the original URL.
 const destination=workspaceDestinations();
 return out.filter(l=>includeHidden||!l.hidden).concat(homeLinks().map(l=>{
  const url=destination(l);
  return {...l,url,custom:true,glyph:url==='#what-if'?'calculator':url==='#solar'?'solar':isNourShortcut(l)?'book':isTmBudgetShortcut(l)?'wallet':'link'};
 }));
}
function homeHref(url){
 const external=!url.startsWith('#');
 return 'href="'+escapeHTML(url)+'"'+(external?' target="_blank" rel="noopener noreferrer"':'');
}
function homeMark(name){
 if(name==='compass')return '<img src="'+atlasOrigin+'tm-perspectives-192.png" alt="" width="30" height="30">';
 if(name==='gmail')return '<svg width="25" height="23" viewBox="0 0 24 20" aria-hidden="true"><path fill="#4285f4" d="M0 4h5v15H2a2 2 0 0 1-2-2z"/><path fill="#34a853" d="M19 4h5v13a2 2 0 0 1-2 2h-3z"/><path fill="#ea4335" d="M0 6V4a3 3 0 0 1 5-2l7 5 7-5a3 3 0 0 1 5 2v2l-12 8z"/><path fill="#fbbc04" d="M19 2a3 3 0 0 1 5 2v2l-5 3.3z"/></svg>';
 if(name==='drive')return '<svg width="26" height="23" viewBox="0 0 26 23" aria-hidden="true"><path fill="#0f9d58" d="M9 1h8L5 22 1 15z"/><path fill="#f9ab00" d="M9 1h8l8 14h-8z"/><path fill="#4285f4" d="M9 15h16l-4 7H5z"/><path fill="#1967d2" d="M1 15h8l-4 7z"/><path fill="#ea4335" d="M17 15h8l-4 7z"/></svg>';
 return icon(name,24);
}
function homeShortcut(l){
 if(l.id==='banks')return '<button class="tm-tile" data-home-all="Banking"><i data-logo="bank">'+homeMark('bank')+'</i><span>Banking</span></button>';
 return '<a class="tm-tile" '+homeHref(l.url)+'><i data-logo="'+l.glyph+'">'+homeMark(l.glyph)+'</i><span>'+escapeHTML(l.label)+'</span></a>';
}
function homeRow(l){
 const host=l.url.startsWith('#')?'':new URL(l.url).hostname.replace(/^www\./,'');
 return '<a class="tm-row" '+homeHref(l.url)+' title="'+escapeHTML(host||l.label)+'"><span>'+escapeHTML(l.label)+'</span>'+
 (l.custom?'<small>'+escapeHTML(host)+'</small>':'')+icon(host?'external':'next',15)+'</a>';
}
function homePanel(group,links){
 if(!links.length&&group!=='Banking')return '';
 const [name,glyph]=homeGroups[group];
 return '<section class="tm-panel" data-group="'+group+'"><div class="tm-heading"><h2>'+icon(glyph,21)+name+'</h2>'+
 '<button data-home-add="'+group+'" aria-label="Add link to '+name+'" title="Add link">'+icon('plus',18)+'</button></div>'+
 (links.length?links.slice(0,4).map(homeRow).join(''):
 '<div class="tm-empty"><strong>Your bank shortcuts</strong><p>Save links to your banks’ public websites here.</p><button class="tm-action" data-home-add="Banking">'+icon('plus',16)+'Add a bank</button></div>')+
 (links.length>4?'<button class="tm-all" data-home-all="'+group+'">View all '+links.length+icon('next',14)+'</button>':'')+'</section>';
}
function homeUpcoming(today){
 return calendarEntries().filter(e=>!e.done).flatMap(e=>{
  const dates=[e.date];if(calOpenFollow(e))dates.push(e.follow);
  return dates.filter(d=>d>=today).map(d=>({day:d,e}));
 }).sort((a,b)=>a.day.localeCompare(b.day)||calSort(a.e,b.e));
}
function homeAgenda(){
 const today=calToday(),hide=homeLinkHidden('agenda'),events=homeUpcoming(today);
 const rows=events.slice(0,3).map(({day,e})=>{
  const when=e.date!==day?'Follow-up':calTime(e);
  return '<button class="tm-event" data-home-event="'+escapeHTML(e.id)+'" data-day="'+day+'">'+
   '<span class="tm-date">'+calFmt(day,{month:'short'})+'<b>'+Number(day.slice(-2))+'</b></span><span><strong>'+
   escapeHTML(e.title)+'</strong><small>'+(day===today?'Today':day===calShift(today,1)?'Tomorrow':calFmt(day,{weekday:'long',year:day.slice(0,4)!==today.slice(0,4)?'numeric':undefined}))+
   (when?' · '+escapeHTML(when):'')+'</small></span>'+icon('next',15)+'</button>';
 }).join('');
 return '<section class="tm-panel" data-group="Agenda"><div class="tm-heading"><h2>'+icon('calendar',21)+'Up next</h2>'+
 '<button data-home-privacy title="'+(hide?'Show events':'Hide events')+'" aria-label="'+(hide?'Show events':'Hide events')+'">'+icon(hide?'private':'eye',18)+'</button></div>'+
 (hide?'<div class="tm-empty">Your events are hidden.<button class="tm-action" data-home-privacy>Show events</button></div>':
 rows||'<div class="tm-empty">'+(!cloudUser&&cloudClient?'<strong>See your schedule here</strong><button class="tm-action" data-home-cloud>Sign in to sync</button>':'No upcoming events.')+'</div>')+
 '<a class="tm-all" href="#calendar">Open calendar'+icon('next',14)+'</a></section>';
}
function homeBody(){
 const entries=homeEntries(),group=g=>entries.filter(l=>l.group===g),quick=group('Quick');
 const section=g=>homePanel(g,group(g));
 return '<div class="tm-quick"><div class="tm-section"><h2>Quick access</h2><button data-home-add="Quick">'+icon('plus',16)+'Add shortcut</button></div>'+
 (quick.length?'<div class="tm-tiles">'+quick.map(homeShortcut).join('')+'</div>':'')+'</div>'+
 '<div class="tm-grid">'+section('News')+section('Banking')+homeAgenda()+['Investing','Faith','Tools','Email','Personal'].map(section).join('')+'</div>';
}
// Adjust for the extra row on phones and long sync messages without rebuilding the editor.
if(typeof ResizeObserver!=='undefined'){
 new ResizeObserver(([entry])=>{
  document.documentElement.style.setProperty('--tm-height',entry.target.offsetHeight+'px');
 }).observe($('#tmHeader'));
}
const headerDefaults=homeDefaults.filter(([id])=>['atlas','inbox','drive'].includes(id));
function bankRows(){
 const banks=homeLinks().filter(l=>l.group==='Banking');
 return banks.map(l=>homeRow({...l,custom:true})).join('')||
  '<p>Save your bank’s public website to open it here.</p>';
}
function setBankMenu(open,restoreFocus=false){
 const panel=$('#tmBankMenu'),button=$('#tmBankToggle');
 if(!panel||panel.hidden===!open)return;
 const list=$('#tmBankList');
 if(open)list.innerHTML=bankRows();
 panel.hidden=!open;
 button.setAttribute('aria-expanded',String(open));
 if(restoreFocus)button.focus({preventScroll:true});
 if(!open)list.replaceChildren();
 else list.scrollTop=0;
}
function bankMenuKey(e){
 if(e.altKey||e.ctrlKey||e.metaKey||e.isComposing)return;
 const panel=$('#tmBankMenu');
 if(!panel)return;
 if(e.key==='Escape'&&!panel.hidden){
  e.preventDefault();e.stopPropagation();setBankMenu(false,true);return;
 }
 if(!e.target.closest('#tmBankToggle,#tmBankMenu')||
    !['ArrowDown','ArrowUp','Home','End'].includes(e.key))return;
 e.preventDefault();
 setBankMenu(true);
 const items=[...panel.querySelectorAll('a,button')],i=items.indexOf(e.target);
 const next=e.key==='Home'?0:e.key==='End'?items.length-1:
  e.key==='ArrowDown'?(i+1)%items.length:i<=0?items.length-1:i-1;
 items[next].focus();
}
document.addEventListener('keydown',bankMenuKey,true);
function dismissBanks(e){
 if(!e.target.closest('#tmBankToggle,#tmBankMenu'))setBankMenu(false);
}
document.addEventListener('pointerdown',dismissBanks);
document.addEventListener('focusin',dismissBanks);
window.addEventListener('blur',()=>setBankMenu(false));
function workspaceHeader(){
 const header=$('#tmHeader');
 const shortcuts=headerDefaults.map(homeDefaultEntry);
 if(header.firstElementChild&&header.dataset.view===view){
  // Account and shortcut sync can arrive while an editor is open.
  for(const {id,url} of shortcuts){
   const link=header.querySelector('[data-launch="'+id+'"]');
   if(link.getAttribute('href')!==url)link.setAttribute('href',url);
  }
  // Never leave the previous account's bank links available after a sync.
  const panel=$('#tmBankMenu');
  if(panel&&!panel.hidden)$('#tmBankList').innerHTML=bankRows();
  return;
 }
 header.dataset.view=view;
 const routes=['home','roadmap','calendar','budget','apps'];
 const current=view==='solar'||Object.hasOwn(workApps,view)?'apps':view;
 const routeLinks=routes.map(id=>{
  const active=id===current?' aria-current="'+(id===view?'page':'location')+'"':'';
  return '<a href="#'+id+'"'+active+'>'+icon(id==='apps'?'overview':id,18)+tabs[id]+'</a>';
 }).join('');
 const launchLinks=shortcuts.map(({id,url,glyph,label})=>
  '<a data-launch="'+id+'" '+homeHref(url)+' title="Open '+escapeHTML(label)+' in a new tab">'+homeMark(glyph)+escapeHTML(label)+'</a>'
 ).join('');
 const banking='<button type="button" id="tmBankToggle" aria-expanded="false" aria-controls="tmBankMenu">'+
  icon('bank',18)+'<span>Banking'+icon('down',14)+'</span></button>'+
  '<div id="tmBankMenu" role="group" aria-labelledby="tmBankToggle" hidden><div id="tmBankList"></div>'+
  '<button type="button" data-home-add="Banking">'+icon('plus',16)+'Add a bank</button></div>';
 header.innerHTML='<div class="tm-head"><a href="#home" aria-label="TM Home" class="tm-logo">TM</a><div class="tm-nav" role="navigation" aria-label="Main">'+
 '<div class="tm-routes">'+routeLinks+'</div><div class="tm-launch">'+launchLinks+banking+'</div></div>'+
 '<div class="tm-actions"><button id="homeCloud" data-home-cloud hidden></button><button data-home-lock aria-label="Lock TM Home" title="Lock TM Home" hidden>'+icon('lock',18)+'</button><button class="tm-custom" data-home-manage>'+icon('slider',17)+'Customize</button></div></div>';
 updateHomeCloud();
}
function homeView(){
 return '<div class="tm"><div class="tm-hero">'+homeLandscape()+'<div class="tm-intro">'+homeTodayView()+
 '<div class="tm-query"><div id="tmLocal"><button data-home-search>'+icon('search',20)+'<span>Search<span class="tm-long"> your workspace</span></span><kbd>Ctrl K</kbd></button><button aria-label="Voice search in English or French" data-home-voice>'+icon('mic',20)+'</button></div>'+
 '<form hidden id="tmWeb" action="https://www.google.com/search" method="get" target="_blank" rel="noopener noreferrer">'+icon('globe',20)+'<input name="q" aria-label="Search Google" type="search" placeholder="Search Google" required maxlength="500" autocomplete="off"><button aria-label="Search Google in a new tab">'+icon('external',20)+'</button></form>'+
 '<button type="button" data-home-mode>'+icon('globe',18)+'Web</button></div></div>'+weatherCredit()+'</div>'+
 '<div id="homeBody">'+homeBody()+'</div><div class="tm-foot"><span id="workStatus" role="status"></span><a href="#apps">Manage apps '+icon('next',14)+'</a></div></div>';
}
function updateHomeCloud(){
 const button=$('#homeCloud');if(!button)return;
 button.hidden=!cloudClient;
 const lock=$('[data-home-lock]');
 if(lock)lock.hidden=!window.tmPin?.enabled;
 const ok=cloudText()==='Synced to cloud';
 button.innerHTML=icon('cloud',17)+'<span>'+(ok?'Synced':escapeHTML(cloudText()))+'</span>';
 button.title=cloudText();button.setAttribute('aria-label',ok?'Synced':cloudText());
 button.toggleAttribute('data-warning',!!(cloudEngine?.conflict||cloudEngine?.error));
 const empty=$('.tm-panel[data-group="Agenda"] .tm-empty');
 if(empty&&!cloudUser&&cloudClient&&!homeLinkHidden('agenda')&&!empty.querySelector('button'))
  empty.closest('section').outerHTML=homeAgenda();
}
function paintHome(){
 applyHomeCities();
 if(!$('#homeBody'))$('#page').innerHTML=homeView();
 else $('#homeBody').innerHTML=homeBody();
 refreshHomeClock();updateHomeCloud();workspaceStatus();
}
function updateHomeDomain(){
 const n=$('#moveNotice');if(!n||location.hostname!=='hybrid.gestionimo.com')return;
 // A different domain cannot see local drafts or the old browser session.
 // Keep those accessible and never send auth query strings or unknown fragments.
 const url='https://tm.gestionimo.com/'+(view==='home'?'':'#'+view);
 // On an unused browser there is no old data to recover. Keep sessions on their
 // origin whenever storage is occupied, disabled or a callback is in progress.
 if(!location.search&&(!location.hash||location.hash==='#'+view)){
  try{if(localStorage.length===0){location.replace(url);return}}catch{}
 }
 n.hidden=false;
 n.innerHTML='<span>TM Home has moved. Sync or back up local changes here first.</span> <a href="'+url+'" target="_blank" rel="noopener noreferrer">Open tm.gestionimo.com ↗</a>';
}


function homeDialog(title,body,focus){
 const dlg=$('#homeDialog');
 dlg.dataset.owner=cloudUser?.id||'';
 dlg.innerHTML='<div class="tm-dialog-head"><h2 id="homeTitle">'+escapeHTML(title)+'</h2><button data-home-close aria-label="Close">'+icon('close',20)+'</button></div>'+body;
 if(!dlg.open)dlg.showModal();
 dlg.scrollTop=0;
 if(focus)dlg.querySelector(focus)?.focus({preventScroll:true});
}
function homeList(group){
 const links=homeEntries().filter(l=>l.group===group);
 const blank='<div class="tm-empty">Save your banks’ public websites here.'+
  (!cloudUser&&cloudClient?'<button data-home-cloud data-home-close class="tm-action">Sign in to sync</button>':'')+'</div>';
 homeDialog(homeGroups[group][0],'<div class="tm-list">'+(links.map(homeRow).join('')||blank)+'</div>'+
 '<div class="tm-controls"><button data-home-manage>Customize</button><button class="tm-action" data-home-add="'+group+'">'+icon('plus',17)+'Add link</button></div>');
}
function homeManage(){
 const entries=homeEntries(true);
 let html='<div class="tm-controls"><a href="#apps" data-home-close>Pin apps</a><button class="tm-action" data-home-add="Quick">'+icon('plus',16)+'Add shortcut</button></div>';
 if(window.tmPin){
  const label=!cloudUser?'Sign in to set a PIN':window.tmPin.enabled?'Change PIN':'Set up PIN';
  html+='<div class="tm-edit-row"><div><strong>Account PIN</strong><small>Lock TM Home on all your devices</small></div>'+
   '<button data-home-pin>'+icon('lock',17)+label+'</button></div>';
  if(window.tmPin.enabled)html+='<div class="tm-edit-row"><div><strong>Auto-lock</strong><small>After <span id="tmIdleLabel">'+window.tmPin.idleLabel+'</span> of inactivity</small></div>'+
   '<button data-home-timeout aria-label="Edit auto-lock">'+icon('clock',17)+'Edit</button></div>';
 }
 for(const [service,{name}] of Object.entries(homeGoogleServices)){
  html+='<div class="tm-edit-row"><div><strong>'+name+' account</strong><small>'+escapeHTML(homeState?.config[service]?.address||'Choose when opening '+name)+'</small></div>'+
   '<button data-home-google="'+service+'" aria-label="Edit '+name+' account">'+icon('edit',17)+'Edit</button></div>';
 }
 for(const [g,[name]] of Object.entries(homeGroups)){
  const links=entries.filter(l=>l.group===g);
  html+='<div class="tm-heading"><h3>'+name+'</h3><button data-home-add="'+g+'" aria-label="Add link to '+name+'">'+icon('plus')+'</button></div>';
  for(const l of links){
   const label=escapeHTML(l.label);
   html+='<div class="tm-edit-row"><div><strong>'+label+'</strong><small>'+escapeHTML(l.url.startsWith('#')?'My Workspace':new URL(l.url).hostname)+'</small></div>'+
    (l.custom?'<button data-home-edit="'+l.id+'" aria-label="Edit '+label+'">'+icon('edit',17)+'Edit</button>':
     '<label><input type="checkbox" data-home-show="'+l.id+'" aria-label="Show '+label+'" '+(l.hidden?'':'checked')+'>Show</label>')+'</div>';
  }
 }
 homeDialog('Customize home',html+'<div class="tm-controls"><button data-home-close class="tm-action">Done</button></div>');
}
function editHomeGoogle(service){
 if(!Object.hasOwn(homeGoogleServices,service))return;
 const {name,description}=homeGoogleServices[service],address=homeState?.config[service]?.address||'';
 homeDialog(name+' account','<form id="googleEditor" data-service="'+service+'" autocomplete="off">'+
  '<label>'+name+' address<input name="address" type="email" maxlength="254" value="'+escapeHTML(address)+'" placeholder="name@example.com" spellcheck="false"></label>'+
  '<p>'+description+' Leave blank to choose each time.</p>'+
  '<p>'+(cloudUser?'This preference syncs with your private workspace.':'Signed out. This preference stays on this device.')+'</p>'+
  '<p role="alert" id="tmError"></p><div class="tm-controls"><button type="button" data-home-close>Cancel</button>'+
  '<button type="submit" class="tm-action">Save account</button></div></form>','input');
}
function homeEditor(group,id='',bulk=false){
 const l=id?homeLinks().find(r=>r.id===id):null;
 if(id&&!l)return homeManage();
 const options=homeLinkGroups.map(g=>'<option value="'+g+'" '+(g===(l?.group||group)?'selected':'')+'>'+homeGroups[g][0]+'</option>').join('');
 const fields=bulk?'<label>One name and address per line<textarea name="items" rows="6" placeholder="Example https://example.com/" maxlength="18000" required></textarea></label>':
 '<label>Name<input name="label" maxlength="64" value="'+escapeHTML(l?.label||'')+'" required></label><label>Website<input name="url" type="url" maxlength="2047" placeholder="https://…" value="'+escapeHTML(l?.url||'')+'" required></label>';
 homeDialog(l?'Edit shortcut':bulk?'Add several shortcuts':'Add shortcut',
 '<form id="homeEditor" data-id="'+id+'" autocomplete="off"><label>Section<select name="group">'+options+'</select></label>'+fields+
 '<p>Use public HTTPS addresses. Leave out passwords, account numbers and sign-in codes.</p>'+
 '<p>'+(cloudUser?'Shortcuts sync with your account.':'Signed out. These shortcuts stay on this device.')+'</p>'+
 '<p role="alert" id="tmError"></p><div class="tm-controls">'+
 (l?'<button type="button" data-home-remove="'+id+'">'+icon('bin',16)+'Remove</button>':'<button type="button" data-home-bulk="'+(bulk?'single':'many')+'">'+(bulk?'Add one':'Add several')+'</button>')+
 '<button type="submit" class="tm-action">'+(l?'Save changes':bulk?'Add shortcuts':'Save shortcut')+'</button></div></form>',bulk?'textarea':'input[name="label"]');
}
function saveHomeForm(form){
 const data=new FormData(form),group=data.get('group'),id=form.dataset.id;
 const entries=data.has('items')?data.get('items').split(/\r?\n/).map(x=>x.trim()).filter(Boolean).map(line=>{
  const match=line.match(/^(.+?)\s+(https:\/\/\S+)$/i);
  if(!match)throw Error('Use a name followed by an HTTPS address on each line.');
  return homeLinkData({group,label:match[1],url:match[2]});
 }):[homeLinkData({group,label:data.get('label'),url:data.get('url')})];
 if(entries.length<1||entries.length>40)throw Error('Enter between 1 and 40 shortcuts.');
 const known=new Set(homeEntries().filter(l=>l.id!==id&&l.group===group).map(l=>l.url));
 const destination=workspaceDestinations();
 const add=entries.filter(l=>{
  const url=destination(l);
  return !known.has(url)&&known.add(url);
 });
 if(!add.length)throw Error('This section already has the link.');
 for(const l of add)saveHomeLink({id,...l});
 $('#homeDialog').close();
 toast((id?'Updated shortcut':add.length===1?'Added shortcut':'Added '+add.length+' shortcuts')+' · '+homeGroups[group][0]);
}
function homeDialogCurrent(){
 const dlg=$('#homeDialog');
 if(!dlg.open||dlg.dataset.owner!==(cloudUser?.id||'')){dlg.close();return false}
 return true;
}
document.addEventListener('submit',e=>{
 if(e.target.id==='googleEditor'){
  e.preventDefault();if(!homeDialogCurrent())return;
  const service=e.target.dataset.service;
  if(!Object.hasOwn(homeGoogleServices,service))return;
  const raw=e.target.elements.address.value.trim(),address=googleAccountAddress(raw);
  if(raw&&!address){$('#tmError').textContent='Enter a valid email address.';return}
  changeHomeRecord(service,{address});
  $('#homeDialog').close();
  const name=homeGoogleServices[service].name;
  toast(address?name+' account updated':'Choose an account when opening '+name);
  return;
 }
 if(e.target.id!=='homeEditor')return;
 e.preventDefault();if(!homeDialogCurrent())return;
 try{saveHomeForm(e.target)}catch(err){$('#tmError').textContent=err.message}
});
document.addEventListener('change',e=>{
 const id=e.target.dataset.homeShow;
 if(id&&homeDialogCurrent())setHomeLinkHidden(id,!e.target.checked);
});
document.addEventListener('click',e=>{
 const el=e.target.closest('button,a');if(!el)return;
 if(el.id==='tmBankToggle'){setBankMenu($('#tmBankMenu').hidden);return}
 if(el.closest('#tmBankMenu'))setBankMenu(false,true);
 const d=el.dataset,dlg=$('#homeDialog');
 if(el.closest('#homeDialog')&&!homeDialogCurrent())return;
 if('homeClose' in d)dlg.close();
 if('homeManage' in d)homeManage();
 if('homePin' in d){dlg.close();window.tmPin?.settings()}
 if('homeTimeout' in d){dlg.close();window.tmPin?.autoLock()}
 if('homeLock' in d)window.tmPin?.lock();
 if(d.homeGoogle)editHomeGoogle(d.homeGoogle);
 if(d.homeAll)homeList(d.homeAll);
 if(d.homeAdd)homeEditor(d.homeAdd);
 if(d.homeEdit)homeEditor('',d.homeEdit);
 if(d.homeBulk)homeEditor($('#homeEditor').elements.group.value,'',d.homeBulk==='many');
 if(d.homeRemove){
  if(window.confirm('Remove this shortcut from Home?')){
   removeHomeLink(d.homeRemove);dlg.close();toast('Shortcut removed');
  }
 }
 if('homePrivacy' in d)setHomeLinkHidden('agenda',!homeLinkHidden('agenda'));
 if('homeSearch' in d)$('#workspaceSearch').click();
 if('homeVoice' in d)$('#workspaceVoice').click();
 if('homeCloud' in d)openCloudDialog();
 if('homeMode' in d){
  const web=$('#tmWeb'),local=$('#tmLocal');
  local.hidden=web.hidden;web.hidden=!web.hidden;
  el.innerHTML=web.hidden?icon('globe',18)+'Web':icon('search',17)+'Workspace';
  (web.hidden?local.querySelector('button'):web.querySelector('input')).focus();
 }
 if(d.homeEvent){
  const event=calGet(d.homeEvent);if(event)calJump(event,d.day);
 }
});
$('#homeDialog')?.addEventListener('close',e=>{if(!e.target.open)e.target.replaceChildren()});
