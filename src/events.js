const initial=JSON.parse($('#snapshot').textContent);
const storeKey='TM.senegal.bridge.2.'+(initial?.id||'private');
let s,notebook,tempNotebook,loadIssue=false,saved=true;
try{const str=window.tmPin?null:localStorage.getItem(storeKey),raw=str?JSON.parse(str):null;s=raw?restorePlan(raw):validate(initial?.plan||example);notebook=migrateNotebook(raw?.roadmap||initial?.roadmap,raw?.notebook||initial?.notebook)}
catch(e){s=validate(initial?.plan||example);notebook=migrateNotebook(initial?.roadmap,initial?.notebook);saved=false;loadIssue=true}
let m=model(s),timer;
function persist(deletedProjectId){
 const synced=persistCloud(getSyncPayload(),deletedProjectId);
 if(synced!==null){saved=synced;loadIssue=!saved;return}
 try{localStorage.setItem(storeKey,JSON.stringify({...s,itineraryVersion:2,notebook}));saved=true;loadIssue=false}catch{saved=false}
}
function toast(msg){clearTimeout(timer);$('#snack').textContent=msg;$('#snack').hidden=false;timer=setTimeout(()=>$('#snack').hidden=true,3500)}
function download(data,mime,name){
 const url=URL.createObjectURL(new Blob([data],{type:mime}));const a=document.createElement('a');a.href=url;a.download=name;
 document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
}
function desktop(){
 const copy=document.documentElement.cloneNode(true);
 copy.querySelectorAll('script:not(#snapshot):not(#planner),iframe,base,link:not([rel="icon"]),[data-hosted]').forEach(el=>el.remove());
 for(const sel of ['#tmHeader','#page','#nav','#filemenu','#modal','#calDialog','#calReview','#homeDialog','#cloudDialog','#snack','#storage','#files'])copy.querySelector(sel).replaceChildren();
 for(const dialog of copy.querySelectorAll('dialog'))dialog.removeAttribute('open');
 copy.querySelector('#snack').hidden=true;copy.querySelector('#filemenu').hidden=true;
 copy.querySelector('#snapshot').textContent=JSON.stringify({id:Date.now(),plan:s,notebook}).replaceAll('<','\\u003c');
 download('<!doctype html>\n'+copy.outerHTML,'text/html','Road-to-Senegal.html');
}
function exportCSV(){
 const columns=['regular','oneTime','ss','benefits','living','debtPay','interest','debt','projects','draw','net','cash','alt','contrib','growth','k'];
 const data=['Month,Phase,Net savings or income,One-time income,Social Security,Possible net benefits,MA living costs,Debt payment,Interest accrued,Debt balance,Project payments,Gross draw,Net draw,Cash without benefits,Cash with benefits,Contributions,Investment growth,401k balance,Undated project hold at end,Unpaid debt hold at end'];
 for(const r of m.rows)data.push([ym(r.m),r.phase||'Starting balance',...columns.map(k=>(r[k]||0).toFixed(2)),r===m.last?m.unscheduled:0,r===m.last?r.debt:0].join(','));
 download(data.join('\r\n'),'text/csv','Senegal-monthly-forecast.csv');
}
function fileMenu(open){$('#filemenu').hidden=!open;$('#files').setAttribute('aria-expanded',String(open))}
function updateStorageLabel(){
 $('#storage').innerHTML=icon('lock',14)+(cloudUser?escapeHTML(cloudText()):saved?'Stored on this device':loadIssue?'Browser storage unavailable or unreadable. Check your backup.':'Unsaved changes · Export a backup');
}
function render(){
 if(typeof dismissWhatIf==='function')dismissWhatIf();
 if(typeof dismissTmBudget==='function')dismissTmBudget();
 if(typeof dismissRoyal==='function')dismissRoyal();
 if(typeof dismissNour==='function')dismissNour();
 endDictation(true);
 calendarBeforeRender();
 view=(Object.hasOwn(tabs,location.hash.slice(1))||Object.hasOwn(workApps,location.hash.slice(1)))?location.hash.slice(1):'home';
 if(view!=='solar'&&typeof solarClose==='function')solarClose();
 if(window.tmPin&&(location.hash==='#royal'||location.hash==='#what-if'||location.hash==='#tm-budget'||location.hash==='#nour'))view='roadmap';
 if(view!=='move'&&typeof moveClose==='function')moveClose();
 document.body.classList.toggle('atMove',view==='move');
 document.body.classList.toggle('atHome',view==='home');
 document.title=view==='home'?'TM Home':(tabs[view]||workApps[view][0])+' · TM Home';
 updateHomeDomain();
 if(window.tmPin&&!cloudUser)return; // No hosted guest routes, even for direct links.
 workspaceAccount();workspaceHeader();workspaceNav();
 if(view==='move'){mountMove();updateStorageLabel();return}
 if(view==='home'){paintHome();updateStorageLabel();return}
 if(view==='apps'||Object.hasOwn(workApps,view)){$('#page').innerHTML=workspaceView();workspaceStatus();updateStorageLabel();return}
 if(view==='solar'){
  if(!window.tmPin){$('#page').innerHTML='<p>Open Solar planner in your signed-in TM Home workspace.</p>';return}
  solarResume();updateStorageLabel();return;
 }
 if(view==='budget'&&$('#budgetFrame')){budgetAccount();updateStorageLabel();return}
 $('#page').innerHTML=({budget:budgetView,roadmap:notebookView,calendar:calendarView,overview,invest:investmentView,projects:projectsView,debt:debtsView})[view]();
 if(view==='budget')mountBudget();
 if(view==='invest')bindInvestment();
 if(view==='roadmap'&&notebook.topics.length){const host=$('#noteHost');host.replaceChildren();window.mountNotebookEditor(host,noteCurrent(notebook),saveNotebookText,()=>JSON.stringify(getSyncPayload()).length)}
 if(view==='overview'&&!initial&&s.k===0&&s.cash===null&&s.projects.length===0&&s.debts.length===0){
   $('.hero').insertAdjacentHTML('afterend','<div class="notice"><span>Personal figures are blank. Load your private JSON backup or enter your own values.</span>'+button('import','Load backup','upload','link')+'</div>');
 }
 if(typeof whatIfReady==='function')whatIfReady();
 if(typeof tmBudgetReady==='function')tmBudgetReady();
 if(typeof royalReady==='function')royalReady();
 if(typeof nourReady==='function')nourReady();
 updateStorageLabel();
 drawChart();
}
$('#files').innerHTML=icon('folder')+'<span>Plan files</span>'+icon('down',15);
$('#filemenu').innerHTML=button('desktop','Download desktop app','desktop','')+button('export','Save JSON backup','download','')+button('import','Load JSON backup','upload','')+button('csv','Export monthly CSV','table','');
document.addEventListener('click',e=>{
 if(e.target.closest('#files')){fileMenu($('#filemenu').hidden);return}
 fileMenu(false);
 const btn=e.target.closest('[data-act]');if(!btn)return;
 const [key,arg,field]=btn.dataset.act.split(':');
 if(key.startsWith('note-')){notebookAction(key,arg);return}
 if(Object.hasOwn(settings,key)||['project','debt'].includes(key)){edit(key,arg,field);return}
 switch(key){
 case 'go':modal.close();if(location.hash==='#'+arg){render();scrollTo(0,0)}else location.hash=arg;break;
 case 'chart':chartType=arg;drawChart();break;
 case 'method':method();break;
 case 'review':review();break;
 case 'tab':if($('#editor').reportValidity()){section=arg;bodyFields()}break;
 case 'cancel':case 'resume-project':cancelEditor();break;
 case 'project-rate':editProjectRate();break;
 case 'project-rate-default':$('#f-rate').value=example.rate;changeField($('#f-rate'));break;
 case 'delete-project':askProjectDelete(arg);break;
 case 'project-paid':$('#f-paid').value=draft.cost;changeField($('#f-paid'));break;
 case 'delete':confirming=true;confirmDialog('Remove '+editing+'?','Remove “'+s[editing+'s'][index].name+'” from this plan?','Remove');break;
 case 'export':download(JSON.stringify({format:'tm-senegal-1',plan:{...s,itineraryVersion:2},notebook}),'application/json','Road-to-Senegal.json');break;
 case 'import':endDictation(true);$('#importer').click();break;
 case 'desktop':desktop();break;
 case 'csv':exportCSV();break;
 }
});

document.addEventListener('change',e=>{if(e.target.id==='dictationLanguage')setDictationLanguage(e.target.value)});
document.addEventListener('visibilitychange',()=>{if(document.hidden)endDictation(true)});
window.addEventListener('pagehide',()=>endDictation(true));
document.addEventListener('submit',e=>{
 if(e.target.id==='renameTopicForm'){
  e.preventDefault();
  const error=renameNotebookTopic(notebook,noteCurrent(notebook).id,$('#renameTopic').value);
  if(error){const label=$('#renameTopicError');label.textContent=error;label.hidden=false;$('#renameTopic').focus();return}
  persist();render();$('#renameTopicButton')?.focus({preventScroll:true});return;
 }
 if(e.target.id!=='newTopicForm')return;
 e.preventDefault();
 if(!addNotebookTopic($('#newTopic').value)){toast('Enter a topic name.');return}
 persist();render();$('#personalNote').focus();
});
$('#importer').onchange=async e=>{
 const file=e.target.files[0];if(!file)return;
 try{
  if(file.size>12e6)throw Error('This file exceeds 12 MB.');
  const v=JSON.parse(await file.text());if(v.format!=='tm-senegal-1')throw Error('Choose a Road to Senegal JSON backup.');
  temp=restorePlan(v.plan);
  if(!Object.hasOwn(temp,'investment')&&s.investment)temp.investment=s.investment;
  tempNotebook=v.notebook||v.roadmap?importNotebook(v.roadmap,v.notebook,notebook):undefined;editing='import';confirmDialog('Load backup?',(temp.move!==v.plan.move?'The old move dates will be updated to August 2027 for both of you. ':'')+date(temp.asof)+' · '+temp.projects.length+' projects and '+temp.debts.length+' accounts. Loading this backup will replace your financial plan.'+(tempNotebook?' Notebook notes will also be replaced.':' Notebook notes will be retained.')+(v.notebook?.calendar!==undefined?' Calendar entries will also be replaced.':' Calendar entries will be retained.'),'Load backup');
 }catch(err){toast('Backup not loaded. '+err.message)}
 e.target.value='';
};
modal.addEventListener('input',e=>changeField(e.target));
modal.addEventListener('cancel',e=>{e.preventDefault();cancelEditor()});
modal.addEventListener('submit',e=>{e.preventDefault();saveEditor()});
window.addEventListener('keydown',e=>{
 if(e.key!=='Escape'||e.defaultPrevented||e.isComposing||$('dialog[open]')||window.tmPin?.locked)return;
 const exit=$('.ff-expanded [data-ff=expand]');
 if(exit){e.preventDefault();exit.click();return}
 fileMenu(false);
 const form=$('#renameTopicForm');if(form&&!form.hidden)notebookAction('note-rename-cancel');
});
window.addEventListener('resize',drawChart);
window.addEventListener('hashchange',()=>{modal.close();$('#homeDialog').close();setNav(false);render();scrollTo(0,0)});
if(typeof whatIfPoll==='function'){
 for(const event of ['online','focus','pagehide'])window.addEventListener(event,whatIfPoll);
 document.addEventListener('visibilitychange',whatIfPoll);
 setInterval(whatIfPoll,6000);
}
if(typeof nourPoll==='function'){
 for(const event of ['online','focus','pagehide'])window.addEventListener(event,nourPoll);
 document.addEventListener('visibilitychange',nourPoll);
 setInterval(nourPoll,15000);
}
render();
document.fonts.ready.then(drawChart);
initCloud();
