const modal=$('#modal');
let draft,editing='',index=-1,section='plan',confirming=false,temp;
const limits={annual:[-90,100],tax:[0,100],uiTax:[0,100],weekly:[0,1154],weeks:[0,30],lag:[1,52],rate:[1,100000],apr:[0,300],goal:[1,1e9]};
const whole=['weeks','lag'];
const dates=['asof','exit','spouse','move','end','ssDate','monthlyDate','drawMonth','bonusMonth','rsuMonth','ageMonth','from','due','done'];
const blank=['originalBalance','paidDown','bridgeTotal','bridgeGap','cash','saving','extra','reserve','contrib','payment','apr','cost'];
const textKeys=['name','note'];
function checkObject(v,shape){
 if(!v||typeof v!=='object'||Array.isArray(v))throw Error('Expected a plan or account.');
 const copy={};
 for(const key in shape){
   const val=v[key];
   if(key==='projects'||key==='debts'){
     if(!Array.isArray(val)||val.length>500)throw Error('Review the number of projects or accounts.');
     copy[key]=val.map(obj=>checkObject(obj,key==='projects'?projectShape:debtShape));continue;
   }
   if(textKeys.includes(key)){
     if(typeof val!=='string'||val.length>(key==='name'?80:500)||(key==='name'&&!val.trim()))throw Error('Enter a short name and keep notes under 500 characters.');
   }else if(dates.includes(key)){
     if(!((val===''&&['due','from','done'].includes(key))||(key==='due'&&['move','spouse'].includes(val)&&'cost' in shape))&&
      (typeof val!=='string'||!/^(20[0-9]{2})-(0[1-9]|1[0-2])$/.test(val)))throw Error('Enter valid months from 2000 through 2099.');
   }else if(key==='exempt'||key==='extend'){
     if(typeof val!=='boolean')throw Error('Review the early distribution setting.');
   }else{
     const [lo,hi]=limits[key]||[0,1e9];
     if(!(val===null&&blank.includes(key))&&(!Number.isFinite(val)||val<lo||val>hi||(whole.includes(key)&&!Number.isInteger(val))||Math.abs(cents(val)-val)>0.000001))throw Error('Check the value for '+key+'. Use a valid number with at most two decimals.');
   }
   copy[key]=val;
 }
 return copy;
}
function validate(v){
 const p=checkObject(v,example);
 if(Object.hasOwn(v,'bridgeTotal'))p.bridgeTotal=checkObject(v,{bridgeTotal:null}).bridgeTotal;
 if(v.bridgeGap!=null)p.bridgeGap=checkObject(v,{bridgeGap:null}).bridgeGap;
 if(Object.hasOwn(v,'investment'))p.investment=validateInvestment(v.investment);
 // Preserve ledger record identifiers across edits and earlier backups.
 for(const key of ['projects','debts']){
   const used=new Set();
   p[key].forEach((record,i)=>{
     if(key==='debts'){
       const source=v[key][i];
       if(source.originalBalance!=null){
         const comparison=checkObject({...source,paidDown:source.paidDown??0},{originalBalance:null,paidDown:null});
         if(comparison.paidDown>comparison.originalBalance)throw Error('The reduction cannot exceed the original balance.');
         Object.assign(record,comparison);
       }else if(source.paidDown)throw Error('Enter the original balance first.');
     }
     let id=v[key][i].roadId;
     if(!rdIdOK(id)||used.has(id)){id=(key==='projects'?'p':'d')+'-'+i;while(used.has(id)||v[key].some((x,j)=>j!==i&&x.roadId===id))id+='x';}
     used.add(id);record.roadId=id;
   });
 }
 if(p.exit<=p.asof||p.spouse<p.exit||p.move<p.spouse||p.end<p.move||horizon(p)-month(p.asof)>120)throw Error('Set the exit after the balance month, followed by the move and forecast end, within ten years.');
 if(p.drawMonth<p.exit||p.drawMonth>p.end)throw Error('Set the withdrawal month between the work exit and forecast end in the 401(k) tab.');
 if(p.monthlyDraw&&p.monthlyDate<=p.drawMonth)throw Error('Start monthly withdrawals after the initial withdrawal month.');
 if(p.drawMonth<p.ageMonth&&!p.exempt&&p.tax>90)throw Error('Total taxes including the early withdrawal assumption cannot exceed 100%.');
 for(const key of ['rsu','bonus'])if(p[key==='rsu'?'rsuNet':key]&&(p[key+'Month']<=p.asof||p[key+'Month']>p.end))throw Error('Move one-time income inside the forecast or set the amount to zero.');
 for(const item of p.projects){
   if(item.cost===null&&item.paid>0||item.cost!==null&&item.cost<item.paid)throw Error('Enter a project cost at least as large as the amount paid.');
   const due=when(item,p);
   if(item.from&&(!due||item.from>due))throw Error('Choose a final payment month on or after the first payment for '+item.name+'.');
   if(due&&due>ym(horizon(p))&&(item.cost===null||remaining(item)>0))throw Error('Extend the forecast or select an earlier payment month for '+item.name+'.');
 }
 for(const d of p.debts)if(d.due&&d.due>ym(horizon(p))&&d.balance)throw Error('Choose a payoff date inside the forecast for '+d.name+' or leave it blank.');
 return p;
}
function inputLine(key,label,opts={}){
 const v=draft[key]??'',isDate=dates.includes(key),isText=textKeys.includes(key),type=isText?'text':isDate?'month':'number';
 const [min,max]=limits[key]||[0,1e9],unit=opts.unit??(isDate||isText?'':'$');
 const attrs=isText?'maxlength="'+(key==='name'?80:500)+'"':isDate?'min="2000-01" max="2099-12"':'min="'+min+'" max="'+max+'" step="'+(whole.includes(key)?1:.01)+'" inputmode="decimal"';
 const opt=blank.includes(key)||['due','from','note','done'].includes(key);
 return '<div class="field '+(opts.full?'wide':'')+'"><label for="f-'+key+'">'+label+'</label><div class="inputbox">'+(unit==='$'?'<span>$</span>':'')+'<input id="f-'+key+'" name="'+key+'" type="'+type+'" '+attrs+' value="'+escapeHTML(v)+'" '+(opt?'':'required')+' placeholder="'+(isText||isDate?'':opt?'Enter amount':'0')+'">'+(unit&&unit!=='$'?'<span>'+unit+'</span>':'')+'</div>'+
 (opts.slider?'<input type="range" aria-label="'+label+' slider" min="0" max="'+opts.slider+'" step="1" value="'+(v||0)+'" data-slider="'+key+'">':'')+
 (opts.hint?'<small>'+opts.hint+'</small>':'')+'</div>';
}
const f=inputLine;
const note=msg=>'<p class="formNote wide">'+msg+'</p>';
const checkBox=(key,title,on)=>'<label class="wide tick"><input type="checkbox" name="'+key+'" '+(on?'checked':'')+'>'+title+'</label>';
const pct={unit:'%'};
const source=(url,title)=>'<a target="_blank" rel="noopener noreferrer" href="https://'+url+'">'+title+'</a>';
const mass=source('www.mass.gov/info-details/unemployment-insurance-eligibility','MA eligibility');
const duration=source('www.mass.gov/info-details/how-unemployment-insurance-benefits-are-determined','Benefit limits');
const irs=source('www.irs.gov/instructions/i5329','IRS exceptions');
const planRules=source('www.irs.gov/retirement-plans/plan-participant-employee/401k-resource-guide-plan-participants-general-distribution-rules','401(k) distributions');
function fields(key){
 switch(key){
 case 'plan':return f('asof','Balances as of',{hint:'Forecast starts the next month.'})+f('exit','First month off work')+
  (draft.spouse===draft.move?f('move','Move to Thiès together',{full:true}):f('spouse','Wife’s first month in Thiès')+f('move','Your first month in Thiès'))+f('end','Forecast through')+f('rate','CFA per US dollar',{unit:'CFA'})+
  checkBox('extend','Extend through one year after Social Security begins',draft.extend)+
  note('Massachusetts expenses and potential unemployment payments stop in the move month. Set the withdrawal month separately under 401(k).');
 case 'fund':return f('k','Current 401(k)',{slider:300000})+f('goal','Target at exit',{slider:300000})+
  f('contrib','Monthly contributions',{hint:'Include employer match, if any.'})+f('annual','Annual return',pct)+
  f('draw','Gross withdrawal',{slider:300000})+f('protect','Keep invested',{slider:300000})+
  f('drawMonth','Withdrawal month')+f('ageMonth','Month you reach 59½',{hint:'Confirm the exact date separately.'})+f('tax','Estimated tax on draw',pct)+
  f('monthlyDraw','Monthly draws after first')+f('monthlyDate','Monthly draws start')+
  '<div class="wide" id="early">'+checkBox('exempt','Assume a valid exception to the extra 10% tax',draft.exempt)+'</div>'+
  note('The model adds an estimated 10% tax before your selected age-59½ month unless an exception applies. Confirm the exact eligible date before withdrawing. Leaving an employer in or after the year you turn 55 may qualify for that employer’s plan. Check plan access and taxes first. '+irs+' · '+planRules);
 case 'bridge':return f('bridgeTotal','Total needed before Social Security',{full:true,hint:'Enter the full amount to subtract alongside debt and remaining project costs.'});
 case 'cash':return f('cash','Spendable cash now',{hint:'Exclude the reserve and 401(k).'})+f('saving','Monthly cash savings',{slider:30000,hint:'After living costs, before projects and debt.'})+
  f('reserve','Emergency cash set aside')+f('reserveGoal','Reserve target')+
  f('bonus','One-time net bonus')+f('bonusMonth','Bonus month')+
  f('rsu','RSUs on record',{hint:'Reference only. Excluded from every total.'})+f('rsuNet','Net RSU proceeds',{hint:'Only enter proceeds expected in cash.'})+f('rsuMonth','Proceeds month')+
  note('Enter net bonus and stock proceeds separately. Leave both at zero if they are already in cash or unconfirmed.');
 case 'cost':return f('rent','MA monthly rent')+f('extra','Other MA costs / month',{hint:'Include health coverage, food and transport.'})+
  f('usIncome','Other net income in MA / mo',{hint:'After exit, excluding benefits.'})+
  f('snIncome','Net income after move / mo')+
  f('ss','Social Security / month')+f('ssDate','First benefit payment')+
  note('Enter net income excluding Social Security. Enter your own benefit estimate and payment month. Enable the longer forecast in Timeline to test them.');
 case 'benefits':return f('weekly','Gross weekly benefit')+f('weeks','Paid weeks',{unit:'weeks'})+
  f('lag','Unpaid weeks at start',{unit:'weeks'})+f('uiTax','Estimated taxes',pct)+
  note('The main plan assumes no unemployment benefits. The comparison uses a possible award only. Voluntary retirement may disqualify you. Massachusetts generally requires job loss through no fault of your own, availability and an active job search. No benefits are projected in Senegal.')+
  note('The comparison allows up to $1,154 a week for up to 30 weeks under the 2026 limits. Confirm your actual award and 2027 rules. '+mass+' · '+duration);
 case 'project':return f('name','Project name',{full:true})+f('cost','Total cost',{slider:30000,hint:'<span class="projectCfa" id="projectCostCfa"></span>Leave blank for an unpriced item.'})+
  f('paid','Already paid',{hint:'<span class="projectCfa" id="projectPaidCfa"></span>Included in the total cost.'})+
  '<div class="projectBalance wide"><output id="projectRemaining" for="f-cost f-paid"></output>'+button('project-paid','Mark as paid','done','link')+'</div>'+
  (s.spouse===s.move?checkBox('linked','Pay the balance when we move to Thiès',['move','spouse'].includes(draft.due)):checkBox('linked','Pay the balance when I move',draft.due==='move')+checkBox('wifeLinked','Pay the balance when my wife moves',draft.due==='spouse'))+
  f('from','First payment (optional)',{hint:'Start here to split the balance evenly.'})+f('due','Final payment',{hint:'Leave both months blank to set the cost aside.'})+
  f('done','Completion month (optional)',{full:true})+f('note','Notes (optional)',{full:true})+
  note('Record amounts already paid against your current cash balance. Update starting cash separately when you make a new payment.');
 case 'debt':return f('name','Account name',{full:true})+f('originalBalance','Original balance')+f('balance','Target balance at departure')+f('paidDown','Balance reduction so far',{full:true,hint:'Enter how much the original balance has fallen, excluding interest and fees. Leave blank if unchanged.'})+f('apr','Annual interest rate',pct)+
  f('payment','Monthly payment')+f('due','Pay in full by (optional)')+f('note','Notes (optional)',{full:true})+
  note('Monthly payments and interest apply to the forecast only. The Overview uses the departure target.');
 }
}
function updateConditional(){
 if(section==='fund')$('#early').hidden=draft.drawMonth>=draft.ageMonth;
 if(section==='project'){
   const linked=['move','spouse'].includes(draft.due);
   modal.querySelector('[name="linked"]').checked=s.spouse===s.move?linked:draft.due==='move';
   const wifeLink=modal.querySelector('[name="wifeLinked"]');
   if(wifeLink)wifeLink.checked=draft.due==='spouse';
   $('#f-due').disabled=linked;
   if(linked)$('#f-due').value=s[draft.due];
   const {cost,paid}=draft;
   $('#projectCostCfa').textContent=projectCfaText(cost);
   $('#projectPaidCfa').textContent=projectCfaText(paid);
   const left=cost===null||paid===null?null:remaining(draft);
   $('#projectRemaining').textContent=paid>cost?'Paid exceeds the total cost.':'Remaining '+(left===null?'—':precise(left)+' · '+projectCfaText(left));
   modal.querySelector('[data-act="project-paid"]').disabled=cost===null||paid!==null&&cost<=paid;
 }
}
function bodyFields(){
 $('.fieldGrid').innerHTML=fields(section);
 document.querySelectorAll('.edittabs button').forEach(btn=>btn.setAttribute('aria-pressed',btn.dataset.act==='tab:'+section));
 updateConditional();
 $('#err').hidden=true;$('.modalBody').scrollTop=0;
}
function dialog(title,content,controls,editor=false){
 modal.innerHTML='<form id="editor"><div class="modalHead"><h2 id="modal-title">'+title+'</h2>'+iconButton('cancel','Close','close')+'</div>'+content+
 '<div id="err" role="alert" hidden></div><div class="actions">'+controls+'</div></form>';
 if(!modal.open)modal.showModal();
 if(editor)bodyFields();
}
function editProjectRate(){
 editing=section='project-rate';confirming=false;
 draft={rate:s.rate};
 dialog('Exchange rate','<div class="modalBody projectRateForm">'+
  f('rate','CFA per US dollar',{unit:'CFA',hint:'This updates the CFA equivalents. Your USD amounts stay the same.'})+
  button('project-rate-default','Use default ('+example.rate+' CFA)','reset','link')+'</div>',
  button('cancel','Cancel')+'<button class="primary" type="submit">Save rate</button>');
 $('#f-rate').focus();$('#f-rate').select();
}
function edit(kind,pos,field){
 if(kind==='project'&&pos!=='new'&&!s.projects[pos])return;
 editing=kind in settings?'settings':kind;
 section=kind;index=pos==='new'?-1:Number(pos);confirming=false;
 const isPlan=editing==='settings';
 draft=isPlan?structuredClone(s):index>=0?structuredClone(s[kind+'s'][index]):kind==='project'?{name:'',cost:null,paid:0,from:'',due:'',done:'',note:''}:{name:'',balance:0,payment:null,apr:null,due:'',note:''};
 showEditor(kind,field);
}
function showEditor(kind,field){
 const isPlan=editing==='settings',singular=kind==='debt'?'debt':'project';
 const title=kind==='bridge'?'Before Social Security':isPlan?'Edit plan':(index<0?'Add ':'Edit ')+singular;
 const sectionTabs=isPlan&&kind!=='bridge'?'<div class="edittabs">'+Object.keys(settings).filter(k=>k!=='bridge').map(k=>button('tab:'+k,settings[k],'','')).join('')+'</div>':'';
 dialog(title,sectionTabs+'<div class="modalBody"><div class="fieldGrid"></div></div>',
  (!isPlan&&index>=0?(kind==='project'?button('delete-project:'+draft.roadId,'Delete','bin','dangerLink projectDelete'):button('delete','Remove','bin','dangerLink')):'')+
  button('cancel','Cancel')+'<button class="primary" type="submit">'+(kind==='bridge'?'Save':isPlan?'Save plan':index<0?'Add '+singular:'Save changes')+'</button>',true);
 if(kind==='project'&&field){
  const input=$('#f-'+field);
  if(input?.disabled)modal.querySelector('[name="wifeLinked"]:checked, [name="linked"]:checked')?.focus();
  else if(input){input.focus();if(input.type==='number')input.select()}
 }
}
function askProjectDelete(id){
 const pos=s.projects.findIndex(p=>p.roadId===id),p=s.projects[pos];
 if(!p||!rdIdOK(id))return;
 const resume=modal.open;
 if(resume&&(editing!=='project'||draft.roadId!==id||confirming))return;
 if(!resume)draft=structuredClone(p);
 editing=section='project';index=pos;confirming=true;
 dialog('Delete project?',
  '<div class="modalBody projectWarning"><strong>'+escapeHTML(p.name)+'</strong>'+
  kv('Cost',p.cost===null?'Unpriced':precise(p.cost)+projectCfa(p.cost))+kv('Already paid',precise(p.paid)+projectCfa(p.paid))+
  '<p>This will remove the project, its notes and its payment schedule from your plan. This can’t be undone.</p></div>',
  button(resume?'resume-project':'cancel','Cancel')+'<button type="submit" class="primary confirmProjectDelete">Delete project</button>');
 modal.querySelector('.actions button').focus();
}
function cancelEditor(){
 if(modal.querySelector('[data-act="resume-project"]')){
  confirming=false;showEditor('project');
  modal.querySelector('.projectDelete').focus();
 }else modal.close();
}
function showError(msg){$('#err').textContent=msg;$('#err').hidden=false}
function changeField(target){
 if(!target.name&&!target.dataset.slider)return;
 if(target.dataset.slider){
  const input=$('#f-'+target.dataset.slider);
  input.value=target.value;target=input;
 }
 const key=target.name;
 const slider=modal.querySelector('[data-slider="'+key+'"]');
 if(slider)slider.value=target.value||0;
 if(key==='linked'||key==='wifeLinked')draft.due=target.checked?(key==='linked'?'move':'spouse'):'';
 else draft[key]=target.type==='checkbox'?target.checked:target.type==='number'?(target.value===''?null:Number(target.value)):target.value;
 if(['linked','wifeLinked'].includes(key)&&!target.checked)$('#f-due').value='';
 if(key==='move'&&!$('#f-spouse'))draft.spouse=draft.move;
 if(key==='exit'&&draft.spouse<draft.exit){draft.spouse=draft.exit;if($('#f-spouse'))$('#f-spouse').value=draft.spouse}
 if(key==='exit'&&draft.move<draft.exit){draft.move=draft.exit;$('#f-move').value=draft.move}
 if(key==='move'||key==='exit'){
   if(draft.move>draft.end)draft.end=draft.move;
   $('#f-end').value=draft.end;

 }
 updateConditional();
}
function saveEditor(){
 try{
  let v=structuredClone(s);
  if(editing==='settings')v=draft;
  else if(editing==='project-rate')v.rate=draft.rate;
  else if(editing==='project'||editing==='debt'){
    const a=v[editing+'s'];
    if(editing==='project'&&(confirming||index>=0)&&(!draft.roadId||a[index]?.roadId!==draft.roadId))throw Error('This project changed. Close and reopen it.');
    if(confirming)a.splice(index,1);
    else {draft.name=draft.name.trim();if(index<0)a.push({...draft,roadId:rdNewId()});else a[index]=draft}
  }
  else if(editing==='import')v=temp;
  else {modal.close();return}
  if(editing==='debt'&&!confirming&&index>=0&&s.debts[index].originalBalance!=null&&draft.originalBalance==null)throw Error('Enter the original balance.');
  const checked=validate(v);
  const result=model(checked);
  const isProject=editing==='project',isRate=editing==='project-rate';
  const projectScroll=isProject||isRate?$('.projects')?.scrollTop:0;
  s=checked;m=result;if(editing==='import'&&tempNotebook!==undefined)notebook=tempNotebook;
  modal.close();persist(isProject&&confirming?draft.roadId:undefined);render();
  if(isProject||isRate){
   const list=$('.projects');
   if(list)list.scrollTop=projectScroll||0;
  }
  if(isRate)$('.projectRate')?.focus({preventScroll:true});
  if(isProject){
   const row=index<0?s.projects.length-1:Math.min(index,s.projects.length-1);
   const target=$('.projects [data-act="project:'+row+'"]')||$('[data-act="project:new"]');
   target?.focus({preventScroll:true});
   // A payment edit can move this project into a different group.
   if(!confirming)target?.closest('tr')?.scrollIntoView({block:'nearest'});
  }
  const message=isRate?'Exchange rate saved':isProject?(confirming?'Project deleted':'Project saved'):'Plan saved in this browser';
  toast(saved?message:'Changes in memory only. Export a backup.');
 }catch(e){showError(e.message)}
}
function confirmDialog(title,desc,submit){
 dialog(title,'<div class="modalBody prose"><p>'+escapeHTML(desc)+'</p></div>',button('cancel','Cancel')+'<button type="submit" class="primary">'+submit+'</button>');
}
function review(){
 const line=(v,t,k)=>v?button(k,t,'edit','reviewRow'):'';
 editing='info';dialog('Review missing inputs','<div class="modalBody prose"><p>Enter zero for a confirmed amount of zero. Empty fields are provisional.</p>'+
 line(s.contrib===null,'401(k) contributions','fund')+
 line([s.cash,s.saving,s.reserve].includes(null),'Cash, savings or reserve','cash')+
 line(m.missingCash.includes('extra'),'Massachusetts living costs','cost')+
 line(m.missing,'Unpriced projects ('+m.missing+')','go:projects')+
 line(m.missingDebt,'Debt payment plans ('+m.missingDebt+')','go:debt')+'</div>',button('cancel','Close'));
}
function method(){
 editing='info';
 dialog('How the plan works','<div class="modalBody prose">'+
 '<h3>Starting figures</h3><p>This is a manual plan. The public version starts with blank or zero personal balances and no personal projects or debts. Import a private backup or enter your own figures. There is no account connection. Blanks count as $0 and do not confirm readiness. Enter a separate emergency reserve balance. It is never spent in the forecast.</p>'+
 '<h3>Work and retirement</h3><p>Savings are net of living expenses and retirement contributions while working, before project and debt payments. Massachusetts living costs apply from work exit through the month before the move. After the move, the forecast tracks scheduled projects, debt payments, income and withdrawals. Money arrives and costs are paid within the same month. Check exact payment dates separately.</p>'+
 '<h3>Investments</h3><p>Annual returns compound monthly before contributions and withdrawals. Only the 401(k) counts toward the exit target. Net RSU proceeds count as cash only when you enter them. Withdrawals cannot exceed the available 401(k). The protected floor is a check, not a restriction on the simulation.</p>'+
 '<p>Draws before your selected age-59½ month include an estimated extra 10% unless you select an exception. Check the exact eligible date. All tax percentages are illustrative. '+irs+' · '+planRules+'</p>'+
 '<h3>Benefits</h3><p>The main scenario uses no unemployment. The comparison credits hypothetical weekly amounts after the waiting period, only before the move. Eligibility, actual taxes and payment timing can differ. '+mass+' · '+duration+'</p>'+
 '<h3>Funding gap</h3><p>The cash gap is the greater of the worst monthly deficit and the closing deficit after setting aside undated projects and unpaid debt. The forecast charges overdue items in the first month and applies monthly interest before payments. Missing estimates may change the result.</p>'+
 '<p>All five checks must pass for the transition to show on track. This covers the selected months only. It does not test lifetime retirement income, inflation or tax liability.</p>'+
 '<h3>Saving and privacy</h3><p>Edits are saved in this browser only. Use Plan files to export a JSON backup or a standalone HTML copy with the current plan. Both contain private financial data. Keep copies secure.</p></div>',button('cancel','Close'));
}
