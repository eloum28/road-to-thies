// Compare only the rows present in each saved plan. A moved item appears in
// its former and new sections. An absent row is different from an explicit 0.
function whatIfComparison(cases,defaults,groups){
 const columns=cases.map(({id,name,plan})=>{
  const rows=plan.layout??defaults,values=new Map();
  for(const row of rows){
   const key=row.id;
   const amount=typeof key==='number'?plan.values[key]??defaults[key].initial:plan.extra[key];
   values.set(key,amount);
  }
  const totals=whatIfTotals(rows,values);
  return {id,name,rows,values,totals,net:-totals.needed||0};
 });
 const sections=Object.keys(groups).map(group=>{
  const labels=new Map();
  const members=columns.map(col=>{
   const items=new Map();
   for(const row of col.rows)if(row.group===group){
    if(!labels.has(row.id))labels.set(row.id,row.label);
    items.set(row.id,{label:row.label,value:col.values.get(row.id)});
   }
   return items;
  });
  const sums=members.map(items=>Array.from(items.values()).reduce((n,item)=>n+item.value,0));
  const lines=Array.from(labels,([id,label])=>{
   const cells=members.map(items=>items.get(id));
   const changed=cells.some(c=>c?.value!==cells[0]?.value||c?.label!==cells[0]?.label);
   return {id,label,cells,changed};
  });
  return {group,lines,sums};
 });
 return {columns,sections};
}

function mountScenarios({actions,button,send,groups,defaults}){
 const style=document.createElement('style');
 style.textContent=/*scenario-style*/;
 document.head.append(style);
 const paths={
  lock:'M6 10h12v11H6zM8 10V7a4 4 0 0 1 8 0v3M12 14v3',
  save:'M5 3h14v18l-7-5-7 5zM9 9h6M12 6v6',
  compare:'M3 4h18v16H3zM12 4v16M3 9h18',
  rename:'m4 16-1 5 5-1L21 7l-4-4L4 16Zm10-10 4 4',
  delete:'M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7M14 10v7',
  back:'m14 5-7 7 7 7',load:'m12 4 8 8-8 8M4 12h16'
 };
 const icon=key=>'<svg width="17" height="17" viewBox="0 0 24 24" aria-hidden="true"><path d="'+paths[key]+'"/></svg>';
 const make=(tag,parent,text,cls)=>{
  const node=document.createElement(tag);
  if(text!=null)node.textContent=text;
  if(cls)node.className=cls;
  parent.append(node);return node;
 };
 const title=document.querySelector('h1'),heading=document.createElement('div');
 title.before(heading);heading.append(title);
 const subtitle=make('div',heading,null,'scenarioHint');
 subtitle.innerHTML='Working copy <span>·</span> '+icon('lock')+' Original protected';
 const save=button('Save a named copy','Save scenario',()=>ask('save'));
 save.id='saveScenario';save.className='primary';
 save.insertAdjacentHTML('afterbegin',icon('save'));
 const compare=button('Compare saved scenarios','Compare',openComparison);
 compare.id='compareScenarios';compare.insertAdjacentHTML('afterbegin',icon('compare'));
 const badge=make('span',compare,null,'scenarioCount');
 actions.prepend(save,compare);

 document.body.insertAdjacentHTML('beforeend',`
  <dialog id="scenarioCompare" aria-labelledby="comparisonTitle">
   <div class="comparisonHead">
    <div><h2 id="comparisonTitle">Compare scenarios</h2>
     <p>Changes are measured against your original numbers.</p></div>
    <button id="closeCompare" type="button">`+icon('back')+`Calculator</button>
   </div>
   <div class="comparisonBar">
    <button id="chooseColumns" type="button" aria-expanded="false" aria-controls="columnList">Columns</button>
    <label class="defaultOption"><input id="onlyChanges" type="checkbox">Only differences</label>
   </div>
   <div id="columnList" hidden></div>
   <div id="columnHint" hidden>Scroll sideways to see more scenarios →</div>
   <div id="comparisonScroll" tabindex="0" aria-label="Scenario comparison" role="region">
    <table id="comparisonTable" aria-label="Scenario amounts and changes"></table>
   </div>
  </dialog>
  <dialog id="scenarioAction" aria-labelledby="scenarioTitle" aria-describedby="scenarioHelp">
   <h2 id="scenarioTitle"></h2>
   <p id="scenarioHelp"></p>
   <label id="scenarioLabel">Scenario name
    <input id="scenarioName" type="text" maxlength="48" autocomplete="off" placeholder="e.g. Lower expenses">
   </label>
   <p id="scenarioError" role="alert"></p>
   <div class="actions">
    <button id="scenarioCancel" type="button">Cancel</button>
    <button id="scenarioConfirm" type="button" class="primary">Save scenario</button>
   </div>
  </dialog>
  <div id="scenarioNotice" role="status" hidden></div>`);
 const dialog=get('scenarioCompare'),modal=get('scenarioAction'),input=get('scenarioName');
 const confirm=get('scenarioConfirm'),columns=get('columnList'),choose=get('chooseColumns');
 const changedOnly=get('onlyChanges'),scroll=get('comparisonScroll'),table=get('comparisonTable');
 const hint=get('columnHint');
 new ResizeObserver(()=>{hint.hidden=scroll.scrollWidth<=scroll.clientWidth+1}).observe(table);
 let state,operation,pending=false,noticeTimer;
 const hidden=new Set();
 const cases=()=>[
  {id:'original',name:'Original',plan:state.original},
  ...state.scenarios.slice().reverse(),
  {id:'working',name:'Working copy',plan:state.working}
 ];
 function notify(text){
  clearTimeout(noticeTimer);
  const note=get('scenarioNotice');
  note.textContent=text;note.hidden=false;
  noticeTimer=setTimeout(()=>{note.hidden=true},3500);
 }
 function ask(action,id){
  const item=cases().find(c=>c.id===id),name=item?.name;
  const editing=action==='save'||action==='rename';
  const [caption,help,submit]={
   save:['Save scenario','Save the current amounts and rows as a separate copy. You can keep experimenting without changing it.','Save scenario'],
   rename:['Rename scenario','Choose a different name for this saved copy.','Rename'],
   delete:['Delete scenario?','Remove “'+name+'” from all devices? Your original and working copy will stay unchanged.','Delete'],
   load:['Use a copy of “'+name+'”?','This replaces the working copy on all devices. Save it as a scenario first if you want to keep it. Your original and saved scenarios stay unchanged.','Use copy']
  }[action];
  operation={action,id,before:state.working,previous:id==='original'?state.original:item};
  get('scenarioTitle').textContent=caption;get('scenarioHelp').textContent=help;
  get('scenarioError').textContent='';
  get('scenarioLabel').hidden=!editing;
  input.value=action==='rename'?name:'';
  confirm.textContent=submit;confirm.disabled=false;
  confirm.className=action==='delete'?'danger':'primary';
  modal.showModal();
  if(editing){input.focus();input.select()}else get('scenarioCancel').focus();
 }
 get('scenarioCancel').onclick=()=>modal.close();
 modal.oncancel=e=>{if(pending)e.preventDefault()};
 input.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();confirm.click()}};
 confirm.onclick=()=>{
  if(pending)return;
  const name=input.value.trim();
  if(!get('scenarioLabel').hidden&&!name){
   get('scenarioError').textContent='Enter a scenario name.';input.focus();return;
  }
  if(operation.action==='save')
   operation.id='s'+Array.from(crypto.getRandomValues(new Uint8Array(8)),v=>v.toString(16).padStart(2,'0')).join('');
  pending=true;confirm.disabled=true;get('scenarioCancel').disabled=true;
  send('scenario',{...operation,name});
 };
 function ready(){
  pending=false;confirm.disabled=false;get('scenarioCancel').disabled=false;
 }
 function error(message){
  if(!pending)return false;
  ready();get('scenarioError').textContent=message;
  if(!get('scenarioLabel').hidden)input.focus();
  return true;
 }
 function receive(msg){
  state=msg;
  badge.hidden=!msg.scenarios.length;
  badge.textContent=String(msg.scenarios.length);
  if(pending){
   ready();modal.close();
   const {action,id}=operation;
   if(action==='load'){dialog.close();notify('Loaded into your working copy.')}
   if(action==='save'){hidden.delete(id);notify('Scenario saved. Open Compare to see it alongside the original.')}
   if(action==='delete')hidden.delete(id);
  }
  if(dialog.open)draw();
 }

 function openComparison(){
  get('scenarioNotice').hidden=true;
  toggleColumns(false);draw();
  dialog.showModal();scroll.scrollTo(0,0);
 }
 get('closeCompare').onclick=()=>dialog.close();
 function toggleColumns(on){
  columns.hidden=!on;choose.setAttribute('aria-expanded',String(on));
 }
 choose.onclick=()=>toggleColumns(columns.hidden);
 changedOnly.onchange=draw;
 function listColumns(all){
  const active=document.activeElement?.dataset.column;
  columns.replaceChildren();
  for(const {name,id} of all){
   const label=make('label',columns,null,'defaultOption');
   const check=make('input',label);
   check.type='checkbox';check.dataset.column=id;
   check.checked=!hidden.has(id);
   check.disabled=id==='original'||check.checked&&all.filter(c=>!hidden.has(c.id)).length<=2;
   check.onchange=()=>{
    if(check.checked)hidden.delete(id);else hidden.add(id);
    draw();scroll.scrollLeft=0;
   };
   label.append(name);
   if(active===id)check.focus({preventScroll:true});
  }
  const showAll=button('Show all columns','Show all',()=>{hidden.clear();draw();choose.focus()});
  columns.append(showAll);
 }
 const signed=n=>(n>0?'+':'')+cash(n);
 function header(tr,col){
  const {name,id}=col;
  const th=make('th',tr);th.scope='col';th.dataset.case=id;
  const caption=make('div',th,name,'caseName');
  if(id==='original')caption.insertAdjacentHTML('afterbegin',icon('lock'));
  const actions=make('div',th,null,'caseActions');
  if(id==='working'){
   actions.append(button('Edit this working copy','Edit',()=>dialog.close()));
   return;
  }
  const load=button('Use a copy of '+name,'Use copy',()=>ask('load',id));
  load.dataset.action='load';load.setAttribute('aria-label',load.title);
  load.insertAdjacentHTML('afterbegin',icon('load'));
  actions.append(load);
  if(id==='original')return;
  for(const op of ['rename','delete']){
   const label=(op==='rename'?'Rename ':'Delete ')+name;
   const cmd=button(label,'',()=>ask(op,id));
   cmd.innerHTML=icon(op);cmd.dataset.action=op;
   actions.append(cmd);
  }
 }
 function draw(){
  const all=cases();
  if(!all.some(c=>c.id!=='original'&&!hidden.has(c.id)))hidden.delete('working');
  const selected=all.filter(c=>!hidden.has(c.id));
  const {columns:cols,sections}=whatIfComparison(selected,defaults,groups);
  choose.textContent='Columns ('+cols.length+' of '+all.length+')';
  listColumns(all);
  const x=scroll.scrollLeft,y=scroll.scrollTop;
  table.replaceChildren();
  const tr=table.createTHead().insertRow();
  make('th',tr,'Amount').scope='col';
  for(const col of cols)header(tr,col);
  const body=table.createTBody();
  function line(title,cls){
   const row=body.insertRow();row.className=cls;
   make('th',row,title).scope='row';return row;
  }
  function cell(row,i,n,text){
   const td=make('td',row,text??(n===undefined?'—':cash(n)));
   td.dataset.case=cols[i].id;
   if(n!==undefined)td.dataset.value=String(n);
   return td;
  }
  for(const [key,title,value] of [
   ['net','Net balance',c=>c.net],
   ['change','Change vs original',c=>c.net-cols[0].net],
   ['available','Available funds',c=>c.totals.available],
   ['planned','Total planned',c=>c.totals.planned]
  ]){
   const row=line(title,'summary '+key);row.dataset.metric=key;
   cols.forEach((col,i)=>{
    const n=value(col);
    const td=cell(row,i,n,key==='change'?(i?signed(n):'Baseline'):cash(n));
    if(key==='net'||key==='change')td.className=n<0?'less':n>0?'more':'even';
    if(key==='net')make('small',td,n<0?'Shortfall':n>0?'Surplus':'Fully covered');
   });
  }
  let count=0;
  for(const {group,lines,sums} of sections){
   const visible=lines.filter(item=>!changedOnly.checked||item.changed);
   if(!visible.length)continue;
   const subtotal=line(groups[group][0],'sectionTotal');
   sums.forEach((n,i)=>cell(subtotal,i,n));
   for(const {id,label,cells} of visible){
    const row=line(label,'detail');row.dataset.id=String(id);count++;
    cells.forEach((item,i)=>{
     const td=cell(row,i,item?.value);
     if(item?.value!==cells[0]?.value||item?.label!==cells[0]?.label)td.className='different';
     if(item&&item.label!==label)make('small',td,item.label);
    });
   }
  }
  if(!count){
   const td=make('td',body.insertRow(),changedOnly.checked?'No row differences in these columns.':'No rows to compare.');
   td.colSpan=cols.length+1;td.className='empty';
  }
  scroll.scrollTo(x,y);
 }
 return {receive,error};
}
