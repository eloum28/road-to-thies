const workApps={
 halal:['Halal Portfolio Builder','Investments',3,'Plan stock allocations and review your holdings.','https://halal-portfolio.gestionimo.com/'],
 zakat:['Zakat Investment Planner','Investments',3,'Project growth, withdrawals and annual zakat.','https://zakat-invest.gestionimo.com/'],
 withdrawal:['401(k) Opportunity Cost Calculator','Retirement',2,'Compare the future value of a withdrawal. The original calculator is an HTML file.'],
 wealth:['3-Year Wealth Visualizer','Retirement',2,'Compare retirement dates and savings projections.','https://retiredate.gestionimo.com/'],
 retirement:['Retirement Calculator','Retirement',2,'Project retirement income, spending and cash flow.','https://retirement.gestionimo.com/'],
 virtutrend:['VirtuTrend Retirement Calculator','Retirement',2,'Estimate how long your retirement savings will last.','https://remix-of-tiny-clone-project.vercel.app/'],
 medication:['TM Medication Tracker','Health',4,'Your medication checklist currently runs on Android or from its offline file.'],
 movement:['Office Move','Health',4,'Movement breaks and daily exercise routines.'],
 breathe:['Breathe Calm','Health',4,'Follow a guided breathing exercise.','https://breathe-calm.vercel.app/'],
 softbreath:['Soft Breath','Health',4,'Post-meal breathing reminders currently run in the Android app.'],
 atlas:['TM Perspectives','News',5,'Follow world news in English or French and compare local and international coverage.','https://tmnews.gestionimo.com/']
};
const appKeys=Object.keys(workApps);
const workspaceGroups=[['Investments','bank'],['Retirement','clock'],['Health','shield'],['Road to Thiès','flag']];
const workOpen=new Set();
function workspaceNav(){
 const nav=$('#nav'),scroll=nav.scrollTop;
 const link=(k,ico)=>'<a href="#'+k+'" '+(view===k?'aria-current="page"':'')+'>'+(ico?icon(ico,17):'')+escapeHTML(tabs[k]||workApps[k][0])+'</a>';
 const pinned=appKeys.filter(k=>workspaceState?.config[k]?.pin);
 let html='';
 if(pinned.length)html+='<small>Pinned</small>'+pinned.map(k=>link(k,'pin')).join('');
 html+='<small>Sections</small>';
 for(const [title,ico] of workspaceGroups){
  const keys=ico==='flag'?['move','overview','invest','projects','debt']:appKeys.filter(k=>workApps[k][1]===title);
  if(ico==='flag'&&typeof solarLinked==='function'&&solarLinked())keys.push('solar');
  const open=workOpen.has(title)||keys.includes(view);
  html+='<details '+(open?'open':'')+'><summary>'+icon(ico,17)+title+icon('down',14)+'</summary>'+keys.map(k=>link(k)).join('')+'</details>';
 }
 nav.innerHTML=html+link('atlas','list');
 nav.querySelectorAll('details').forEach((d,i)=>d.ontoggle=()=>{if(d.isConnected){
  const key=workspaceGroups[i][0];if(d.open)workOpen.add(key);else workOpen.delete(key);
 }});
 nav.scrollTop=scroll;
}
function workspaceStatus(){
 const node=$('#workStatus'),home=view==='home',w=home?homeState:workspaceState;
 if(!node||!w)return;
 const name=home?'Home settings':'Shortcuts';
 node.textContent=w.error?(w.noCache?name+' unsaved · retry':'Offline · '+name.toLowerCase()+' pending sync'):
 !w.id?(w.noCache?'Browser storage unavailable':name+' on this device · sign in to sync'):
 w.busy||Object.keys(w.pending).length?'Checking '+name.toLowerCase()+'…':name+' synced';
}
function workRow(k,single){
 const [name,group,phase,desc,def]=workApps[k],prefs=workspaceState?.config[k]||{};
 const url=workspaceURL(prefs.url,k)||def;
 const label=k==='atlas'?new URL(url).hostname:'Phase '+phase;
 return '<article class="workRow"><div><h3>'+escapeHTML(name)+'</h3><p>'+escapeHTML(desc)+'</p><small>'+escapeHTML(label)+' · '+(url?'Opens separately':'Integration pending')+'</small></div><div class="workActions">'+
 (url?'<a class="primary" href="'+escapeHTML(url)+'" target="_blank" rel="noopener noreferrer">Open ↗</a>':'')+
 '<button class="outline" data-work-pin="'+k+'" aria-pressed="'+!!prefs.pin+'">'+(prefs.pin?'Unpin':'Pin')+'</button>'+
 (single?'':'<a href="#'+k+'">Details</a>')+'</div></article>';
}
// The account's Quick shortcut enables the private reader in Notebook.
function isNourShortcut(link){
 return link.group==='Quick'&&/^https:\/\/nour-quran(?:-[a-z]{2})?\.[a-z0-9-]+\.chatgpt\.site\/(?:\?study=1)?$/i.test(link.url);
}
function nourLink(){
 if(!window.tmPin||!cloudUser?.id||homeState?.id!==cloudUser.id)return '';
 return homeLinks().find(isNourShortcut)?.url||'';
}
function nourButton(){
 return '<button type="button" id="noteNour" data-hosted data-act="note-nour" aria-haspopup="dialog"'+(nourLink()?'':' hidden')+'>'+icon('book',20)+'Nour Quran'+icon('next',16)+'</button>';
}
// Resolve the account's private TM Budget bookmark independently of My Budget.
function isTmBudgetShortcut(link){
 return link.group==='Quick'&&/^https:\/\/tm-budget(?:-[a-z0-9-]+)?\.[a-z0-9-]+\.chatgpt\.site\/$/i.test(link.url);
}
function tmBudgetLink(){
 if(!window.tmPin||window.tmPin.locked||!cloudUser?.id||homeState?.id!==cloudUser.id)return '';
 return homeLinks().find(isTmBudgetShortcut)?.url||'';
}
function tmBudgetButton(){
 return '<button type="button" id="noteTmBudget" data-hosted data-act="note-tm-budget" aria-haspopup="dialog"'+(tmBudgetLink()?'':' hidden')+'>'+icon('wallet',20)+'TM Budget'+icon('next',16)+'</button>';
}
// Resolve the account's Notebook tools once per list. Keep stored bookmarks intact for Customize.
function workspaceDestinations(){
 const calculator=typeof whatIfLink==='function'&&whatIfLink();
 const budget=tmBudgetLink(),reader=nourLink();
 return ({group,url})=>{
  if(group==='Quick'&&url===calculator)return '#what-if';
  if(group==='Quick'&&reader&&url===reader)return '#nour';
  if(group==='Quick'&&url===budget)return '#tm-budget';
  return typeof solarURL==='function'?solarURL(url):url;
 };
}
// Read account shortcuts from the existing Home store so edits and removals sync once.
function workspaceQuickLinks(){
 const links=typeof homeLinks==='function'?homeLinks().filter(l=>l.group==='Quick'):[];
 if(!links.length)return '';
 const destination=workspaceDestinations();
 return '<h2>Quick access</h2><section>'+links.map(link=>{
  const dest=destination(link),internal=dest.startsWith('#');
  const detail=dest==='#solar'?'Solar planner · TM Home':internal?'Notebook · TM Home':new URL(dest).hostname;
  const action=dest==='#nour'?'Open reader':dest==='#what-if'?'Open calculator':dest==='#tm-budget'?'Open budget':dest==='#solar'?'Open planner':'Open ↗';
  return '<article class="workRow"><div><h3>'+escapeHTML(link.label)+'</h3><small>'+escapeHTML(detail)+'</small></div>'+
   '<div class="workActions"><a class="primary" '+homeHref(dest)+' aria-label="Open '+escapeHTML(link.label)+(internal?'':' in a new tab')+'">'+action+'</a></div></article>';
 }).join('')+'</section>';
}
function workspaceView(){
 const k=Object.hasOwn(workApps,view)?view:null;
 const title=k?workApps[k][1]:'My apps';
 const intro='<div class="workIntro"><div><h1>'+title+'</h1><p>Pin apps for quick access. Links marked ↗ open in a new tab.</p></div><small id="workStatus" role="status"></small></div>';
 if(!k)return '<div class="workHome">'+intro+'<section><article class="workRow"><div><h3>Move planner</h3><p>Road to Thiès</p></div><a class="primary" href="#move">Open planner</a></article></section>'+workspaceQuickLinks()+['Investments','Retirement','Health','News'].map(group=>'<h2>'+group+'</h2><section>'+appKeys.filter(id=>workApps[id][1]===group).map(id=>workRow(id,false)).join('')+'</section>').join('')+'</div>';
 return '<div class="workHome"><a href="#apps">← My apps</a>'+intro+'<section>'+workRow(k,true)+'</section>'+
 '<form id="workForm"><label for="workURL">Personal shortcut</label><p>Use a regular HTTPS address without login codes or access tokens. Leave blank to restore the default.</p><input type="url" id="workURL" maxlength="2047" placeholder="https://…" value="'+escapeHTML(workspaceState?.config[k]?.url||'')+'"><button class="primary">Save shortcut</button></form></div>';
}
function workspacePaint(){
 if(!$('#nav')||typeof view==='undefined')return;
 const dlg=$('#homeDialog');
 if(dlg?.open&&dlg.dataset.owner!==(cloudUser?.id||''))dlg.close();
 workspaceHeader();workspaceNav();
 // Settings can arrive after the notebook mounts. Keep the live editor and its selection.
 $('#freeform')?.restorePen?.();
 const nour=$('#noteNour');
 if(nour){
  nour.hidden=!nourLink();
  if(nour.hidden&&typeof dismissNour==='function')dismissNour();
 }
 if(typeof royalReady==='function')royalReady();
 if(typeof nourReady==='function')nourReady();
 const budget=$('#noteTmBudget');
 if(budget){
  budget.hidden=!tmBudgetLink();
  if(budget.hidden&&typeof dismissTmBudget==='function')dismissTmBudget();
 }
 if(typeof tmBudgetReady==='function')tmBudgetReady();
 const solar=$('#noteSolar');
 if(solar)solar.hidden=typeof solarLinked!=='function'||!solarLinked();
 const calculator=$('#noteWhatIf');
 if(calculator&&typeof whatIfLink==='function'){
  calculator.hidden=!whatIfLink();
  if(calculator.hidden)dismissWhatIf();
 }
 if(typeof whatIfReady==='function')whatIfReady();
 if(view==='home'){paintHome();return}
 if(view==='apps'||Object.hasOwn(workApps,view)){
  const form=$('#workForm');
  if(form?.dataset.dirty){workspaceStatus();return}
  $('#page').innerHTML=workspaceView();workspaceStatus();
 }
}
document.addEventListener('input',e=>{if(e.target.id==='workURL')$('#workForm').dataset.dirty='1'});
document.addEventListener('submit',e=>{
 if(e.target.id!=='workForm')return;
 e.preventDefault();
 const raw=$('#workURL').value.trim(),url=workspaceURL(raw);
 if(raw&&!url)return toast('Enter a valid HTTPS address.');
 delete e.target.dataset.dirty;changeShortcut(view,{url});
});
function workspaceHasDraft(){
 return (typeof moveBusy==='function'&&moveBusy())||$('#workForm')?.dataset.dirty||budgetWindow()?.editingBudget?.()||(typeof solarEditing==='function'&&solarEditing())||$('#calQuick input')?.value.trim()||
  ['#renameTopicForm','#newTopicForm'].some(sel=>$(sel)&&!$(sel).hidden);
}
document.addEventListener('click',e=>{
 const pin=e.target.closest('[data-work-pin]');
 if(pin){const key=pin.dataset.workPin;changeShortcut(key,{pin:!workspaceState.config[key]?.pin})}
 const link=e.target.closest('#tmHeader a,#nav a,.workHome a[href^="#"],#homeDialog a[href^="#"],#page a[href="#move"],#page a[href="#solar"],#page a[href="#what-if"],#page a[href="#tm-budget"],#page a[href="#nour"]');
 if(!link||link.target==='_blank'||e.defaultPrevented||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey||e.button!==0)return;
 if(link.hash!=='#'+view&&(workspaceHasDraft()||dictationSession)&&
    !window.confirm('Leave this page? Unfinished edits or dictation may be lost.')){
  e.preventDefault();return;
 }
 setNav(false);
});
function setNav(open){
 $('#nav').classList.toggle('expanded',open);
 $('#navToggle').setAttribute('aria-expanded',String(open));
}
$('#navToggle').onclick=()=>setNav(!$('#nav').classList.contains('expanded'));
document.addEventListener('keydown',e=>{if(e.key==='Escape')setNav(false)});
window.addEventListener('online',workspaceSync);
window.addEventListener('focus',workspaceSync);
setInterval(()=>{if(!document.hidden)void workspaceSync()},60000);
