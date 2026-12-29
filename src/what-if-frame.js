// Runs inside the verified private template. Only row data crosses the port.
// The original release supplies entries, get(), cash() and format.
function whatIfTotals(rows,amounts){
 const sums={mainPlan:0,otherPlan:0,sources:0,uses:0,funds:0};
 for(const row of rows)sums[row.group]+=amounts.get(row.id);
 const {mainPlan:base,otherPlan,sources:income,uses:expenses,funds}=sums;
 const planned=base+otherPlan,balance=income-expenses,available=funds+balance;
 return {base,planned,income,expenses,balance,available,needed:planned-available};
}
function mountWhatIf(){
 const groups={
  mainPlan:['Planned amounts','Included in the first subtotal.'],
  otherPlan:['Other plans','Added after the subtotal.'],
  sources:['Variables','Added to available funds.'],
  uses:['Deductions','Subtracted from available funds.'],
  funds:['Starting funds','Added to what’s left from variables.']
 };
 const original=entries.map(([group,,label,initial],id)=>({id,group,label,initial}));
 const amounts=new Map(),controls=new Map();
 let port,seq=0,layout,rows,draft,openedWith,saving=false;
 const button=(title,text,action)=>{
  const b=document.createElement('button');
  b.type='button';b.title=title;b.textContent=text;b.onclick=action;
  if(!text||text.length===1)b.setAttribute('aria-label',title);
  return b;
 };
 const send=(op,details={})=>port.postMessage({op,...details,seq:++seq});
 const style=document.createElement('style');
 style.textContent=`
header{flex-wrap:wrap}
.actions,.tools,.defaultOption,.groupHead{display:flex;align-items:center;gap:9px}
.actions{justify-content:flex-end}
button.primary{color:white;background:var(--green);border-color:var(--green)}
button.primary:hover{background:#0d604d}
button:disabled{opacity:.38;cursor:default}
.item label{padding-block:8px;overflow-wrap:anywhere}
.grid{align-items:start}
.group.secondary{display:block}
@media(min-width:791px){
 main{padding:clamp(8px,1.6vh,16px) 0 10px}
 header{margin-bottom:clamp(10px,1.5vh,16px)}
 .sum{padding-block:clamp(12px,1.7vh,21px)}
 .grid{margin-top:clamp(10px,1.6vh,18px)}
 .card-head{padding-block:clamp(10px,1.45vh,16px)}
 .subtotal{min-height:clamp(34px,4.5vh,45px)}
 .item{min-height:clamp(46px,calc(8.7vh - 24px),64px)}
 .foot{min-height:clamp(46px,6vh,56px)}
}
dialog{color:inherit;border:1px solid #d8e5e0;border-radius:16px;box-shadow:0 20px 70px #07282126}
dialog::backdrop{background:#0a302a70}
html:has(dialog[open]){overflow:hidden}
#editDialog{padding:0;width:min(834px,96vw);max-width:100vw;max-height:100dvh;overflow:hidden}
#rowForm{display:flex;flex-direction:column;max-height:94dvh}
.editorHead,.editorFoot{padding:18px 22px}
.editorHead h2,#resetDialog h2{font-size:1.35rem}
dialog p{margin-top:5px;font-size:.9rem;line-height:1.4;color:#486459}
#rowList{background:var(--rule);border-block:1px solid var(--rule);overflow:auto;overscroll-behavior:contain;scroll-padding:12px;scrollbar-width:thin}
.rowGroup{background:white;padding:0 20px 10px}
.groupHead{justify-content:space-between;margin-inline:-20px;background:#f2f8f5;padding:12px 20px;border-block:1px solid var(--rule);margin-bottom:4px}
.groupHead h3{font-size:1rem;margin:0;color:var(--deep)}
.groupHead p{margin-top:2px;font-size:.82rem}
.addRow{white-space:nowrap;color:#0a6b55;border-color:#b3d4ca;min-height:38px;padding:7px 12px}
.addRow:before{content:'+';font-size:1.2rem;line-height:1}
.editLine{display:grid;grid-template-columns:minmax(0,1fr) 190px auto;align-items:center;gap:9px;padding:6px 0}
.editLine textarea,.editLine select{font:inherit;border:1px solid #c8d9d2;border-radius:8px;padding:9px;min-width:0;width:100%;color:inherit;background:white}
.editLine textarea{field-sizing:content;resize:none;line-height:1.3;overflow-wrap:anywhere;min-height:42px}
.editLine select{font-size:.88rem;color:#406055}
.editLine button{padding:6px;min-height:40px;min-width:39px;justify-content:center;font-size:1.12rem}
.editLine .deleteRow{font-size:.88rem;color:#a33829;padding-inline:10px;border-color:#ebd4cf}
.tools{gap:5px}
.editorFoot{display:flex;flex-wrap:wrap;gap:10px;justify-content:space-between;align-items:center;padding-block:14px}
.editorFoot .actions{margin-left:auto}
.defaultOption{font-size:.88rem;cursor:pointer}
.defaultOption input{width:18px;height:18px;accent-color:var(--green);margin:0;flex:none}
#rowAlert{width:100%;color:#9a341f;margin:0}
#rowAlert:empty{display:none}
#resetDialog{padding:22px;max-width:min(410px,92vw)}
#resetDialog p{margin:12px 0 20px}
@media(max-width:690px){
 #editDialog{width:100vw;height:100dvh;border:0;border-radius:0}
 #rowForm{height:100%;max-height:none}
 .editorHead,.editorFoot{padding:12px 14px}
 .editorHead p,.defaultOption{font-size:.82rem}
 .rowGroup{padding-inline:12px}
 .groupHead{margin-inline:-12px;padding:10px 12px}
 .editLine{grid-template-columns:minmax(0,1fr) auto;gap:6px;padding:10px 0}
 .editLine+.editLine{border-top:1px solid var(--rule)}
 .editLine textarea{grid-column:1/-1}
 .editLine select{padding-inline:4px}
 .tools{gap:4px}
 .editLine button{min-width:36px}
 .editLine .deleteRow{padding-inline:6px}
}
@media(max-width:550px){
 header>.actions{width:100%}
 header>.actions button{flex:1;justify-content:center}
 .group{padding-inline:12px}
}
@media(max-height:490px){
 .editorHead p{display:none}
 .editorHead,.editorFoot{padding-block:7px}
 .sum{position:static}
}
`;
 document.head.append(style);

 function update(){
  const {base,planned,income,expenses,balance,available,needed}=whatIfTotals(rows,amounts);
  const results={base,planned,income,expenses,totalPlan:planned,available,totalAvailable:available,balance,answer:Math.abs(needed)};
  for(const [id,n] of Object.entries(results))get(id).textContent=cash(n);
  if(available<0)get('available').textContent='('+cash(available)+')';
  get('remaining').classList.toggle('negative',balance<0);
  get('availableRow').classList.toggle('negative',available<0);
  get('answerTitle').textContent=needed<0?'Surplus':needed===0?'Fully covered':'Still needed';
  const sum=document.querySelector('.sum');
  sum.classList.toggle('surplus',needed<0);
  sum.classList.toggle('large',Object.values(results).some(n=>Math.abs(n)>=1000000));
 }
 function mountRow({id,group,label,initial}){
  const row=document.createElement('div');
  row.className='item';
  row.innerHTML='<label></label><input type="range" min="0" step="1">'+
   '<div class="cash"><span aria-hidden="true">$</span><input type="text" inputmode="numeric" autocomplete="off" spellcheck="false"></div>';
  const name=row.querySelector('label'),slider=row.querySelector('input'),field=row.querySelector('.cash input');
  const legacy=entries[id];
  field.id=legacy?.[1]||id;
  name.htmlFor=field.id;
  name.textContent=label;
  if(legacy?.[4]&&label===legacy[2]){
   const detail=document.createElement('small');detail.textContent=legacy[4];name.append(detail);
  }
  slider.setAttribute('aria-label','Adjust '+label);
  get(group).append(row);
  const limit=Math.min(100000000,Math.max(50000,initial*2));
  function display(n,typing=false,dragging=false){
   amounts.set(id,n);
   if(!dragging)slider.max=Math.max(limit,Math.ceil(n/10000)*10000);
   slider.value=n;
   slider.style.setProperty('--fill',n*100/Number(slider.max)+'%');
   slider.setAttribute('aria-valuetext',cash(n));
   if(!typing)field.value=format.format(n);
   field.style.fontSize=n>=10000000?'.79rem':n>=1000000?'.89rem':'';
  }
  function change(n,typing=false){
   display(n,typing,!typing);
   update();
   send('edit',{index:id,value:n});
  }
  slider.oninput=()=>change(Math.min(Number(slider.max),Math.round(slider.value/500)*500));
  slider.onkeydown=e=>{
   if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))return;
   e.preventDefault();
   const delta=e.key==='ArrowLeft'||e.key==='ArrowDown'?-500:500;
   change(Math.max(0,Math.min(Number(slider.max),amounts.get(id)+delta)));
  };
  field.onfocus=()=>{field.value=String(amounts.get(id));field.select()};
  field.oninput=()=>{
   const raw=field.value.replace(/[,$\s]/g,'');
   if(!/^\d{0,9}(?:\.\d{0,2})?$/.test(raw)||Number(raw)>100000000){
    field.value=String(amounts.get(id));return;
   }
   if(raw!==field.value)field.value=raw;
   change(Math.round(Number(raw)||0),true);
  };
  field.onblur=()=>display(amounts.get(id));
  field.onkeydown=e=>{if(e.key==='Enter')field.blur()};
  row.querySelector('.cash').onclick=e=>{if(e.target!==field)field.focus()};
  controls.set(id,display);
 }
 function render(msg){
  const changed=JSON.stringify(layout)!==JSON.stringify(msg.layout);
  if(changed){
   layout=msg.layout;rows=layout??original;
   amounts.clear();controls.clear();
   for(const key in groups)get(key).replaceChildren();
   for(const row of rows)mountRow(row);
   get('expenses').previousElementSibling.textContent='Total deductions';
  }
  for(const {id} of rows){
   const n=typeof id==='number'?msg.values[id]??entries[id][3]:msg.extra[id]??0;
   if(amounts.get(id)!==n)controls.get(id)(n);
  }
  update();
 }

 // Draft changes stay in the editor until Save changes. IDs follow a row
 // through moves and renames, independently of its label or list position.
 const reset=get('reset'),actions=document.createElement('div');
 actions.className='actions';reset.before(actions);
 const edit=button('Edit rows','Edit rows',openEditor);
 edit.id='editRows';
 edit.insertAdjacentHTML('afterbegin','<svg width="17" height="17" viewBox="0 0 24 24" aria-hidden="true"><path d="m4 16-1 5 5-1L21 7l-4-4L4 16Zm10-10 4 4M13 21h8"/></svg>');
 actions.append(edit,reset);
 document.body.insertAdjacentHTML('beforeend',`
  <dialog id="editDialog" aria-labelledby="editTitle">
   <div id="rowForm">
    <div class="editorHead"><h2 id="editTitle">Edit rows</h2>
     <p>Rename a row or move it to a different section. Its amount moves with it.</p></div>
    <div id="rowList"></div>
    <div class="editorFoot">
     <p id="rowAlert" role="alert"></p>
     <label class="defaultOption"><input type="checkbox" id="saveDefaults">Use current amounts as my reset defaults</label>
     <div class="actions"><button type="button" id="cancelRows">Cancel</button>
     <button type="button" id="saveRows" class="primary">Save changes</button></div>
    </div>
   </div>
  </dialog>
  <dialog id="resetDialog" aria-labelledby="resetTitle">
   <h2 id="resetTitle">Reset amounts?</h2>
   <p>This restores the default amounts in your working copy. Your original and saved scenarios stay the same.</p>
   <div class="actions"><button type="button" id="cancelReset" autofocus>Cancel</button>
   <button type="button" id="confirmReset" class="primary">Reset amounts</button></div>
  </dialog>`);
 const editor=get('editDialog'),list=get('rowList'),resetDialog=get('resetDialog');
 reset.title='Restore default amounts';
 reset.onclick=()=>resetDialog.showModal();
 get('cancelReset').onclick=()=>resetDialog.close();
 get('confirmReset').onclick=()=>{send('reset');resetDialog.close()};
 get('cancelRows').onclick=()=>editor.close();
 function openEditor(){
  draft=rows.map(row=>({...row}));
  openedWith=layout;
  saving=false;get('saveRows').disabled=false;
  get('rowAlert').textContent='';get('saveDefaults').checked=false;
  renderDraft();editor.showModal();list.scrollTop=0;
 }
 function addRow(group){
  const id='x'+Array.from(crypto.getRandomValues(new Uint8Array(8)),v=>v.toString(16).padStart(2,'0')).join('');
  const row={id,group,label:'',initial:0};
  draft.push(row);renderDraft(row);
 }
 function renderDraft(focus,afterDelete){
  const scroll=list.scrollTop;
  let target;
  list.replaceChildren();
  for(const [key,[title,description]] of Object.entries(groups)){
   const section=document.createElement('div');
   section.className='rowGroup';section.dataset.group=key;
   section.innerHTML='<div class="groupHead"><div><h3></h3><p></p></div></div>';
   section.querySelector('h3').textContent=title;
   section.querySelector('p').textContent=description;
   const add=button('Add row to '+title,'Add row',()=>addRow(key));
   add.className='addRow';add.disabled=draft.length>=80;
   section.firstChild.append(add);
   list.append(section);
   const members=draft.filter(row=>row.group===key);
   if(afterDelete===key)target=add;
   members.forEach((row,i)=>{
    const line=document.createElement('div');
    line.className='editLine';
    line.innerHTML='<textarea rows="1" aria-label="Row name" required maxlength="80" autocomplete="off" placeholder="New row name"></textarea>'+
     '<select aria-label="Move to section"></select><div class="tools"></div>';
    const field=line.querySelector('textarea'),select=line.querySelector('select');
    field.value=row.label;
    field.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();field.blur()}};
    field.oninput=()=>{row.label=field.value;field.setCustomValidity('')};
    if(row===focus)target=field;
    for(const [value,[text]] of Object.entries(groups))select.add(new Option(text,value,false,key===value));
    select.onchange=()=>{
     row.group=select.value;
     draft.splice(draft.indexOf(row),1);draft.push(row);
     renderDraft(row);
    };
    function move(offset){
     const a=draft.indexOf(row),b=draft.indexOf(members[i+offset]);
     [draft[a],draft[b]]=[draft[b],draft[a]];
     renderDraft(row);
    }
    const up=button('Move up','↑',()=>move(-1)),down=button('Move down','↓',()=>move(1));
    up.disabled=i===0;down.disabled=i===members.length-1;
    const remove=button('Delete row','Delete',()=>{
     draft.splice(draft.indexOf(row),1);renderDraft(null,key);
    });
    remove.className='deleteRow';
    line.querySelector('.tools').append(up,down,remove);
    section.append(line);
   });
  }
  list.scrollTop=scroll;
  if(target){target.focus({preventScroll:true});target.scrollIntoView({block:'nearest'})}
 }
 get('saveRows').onclick=()=>{
  if(saving)return;
  for(const field of list.querySelectorAll('textarea')){
   if(!field.value.trim()||/[\x00-\x1f\x7f-\x9f\u2028-\u202e]/.test(field.value)){
    field.setCustomValidity('Enter a row name.');field.reportValidity();return;
   }
  }
  if(JSON.stringify(openedWith)!==JSON.stringify(layout)){
   get('rowAlert').textContent='Rows changed on another device. Cancel and reopen the editor to see the latest rows.';return;
  }
  const saveDefaults=get('saveDefaults').checked;
  const next=Object.keys(groups).flatMap(group=>draft.filter(row=>row.group===group).map(row=>({
   ...row,label:row.label.trim(),initial:saveDefaults?amounts.get(row.id)??0:row.initial
  })));
  saving=true;get('saveRows').disabled=true;
  send('layout',{layout:next,before:openedWith});
 };

 const scenarios=mountScenarios({actions,button,send,groups,defaults:original});
 function connect(e){
  if(port||e.source!==parent||e.data!=='what-if-connect'||e.ports.length!==1)return;
  removeEventListener('message',connect);
  port=e.ports[0];
  port.onmessage=({data:msg})=>{
   if(msg.seq!==seq)return;
   if(msg.error){
    if(scenarios.error(msg.error))return;
    saving=false;get('saveRows').disabled=false;get('rowAlert').textContent=msg.error;return;
   }
   if(!Array.isArray(msg.working?.values)||msg.working.values.length!==entries.length)return;
   render({...msg.working,layout:msg.working.layout??null});
   scenarios.receive(msg);
   if(saving){saving=false;editor.close()}
   port.postMessage({op:'painted'});
  };
  port.postMessage({op:'ready',fields:original});
 }
 addEventListener('message',connect);
 for(const type of ['pointerdown','keydown','wheel','touchstart','input'])
  addEventListener(type,e=>{
   if(!port||!e.isTrusted)return;
   const close=e.key==='Escape'&&!document.querySelector('dialog[open]');
   port.postMessage({op:close?'close':'activity'});
  },{passive:true,capture:true});
}
if(typeof document!=='undefined')mountWhatIf();
