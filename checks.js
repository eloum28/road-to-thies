// Deliberately fictional amounts, for regression tests only.
assert.equal(s.k,0);
assert.equal(s.ss,0);
assert.equal(s.cash,null);
assert.equal(s.projects.length,0);
assert.equal(s.debts.length,0);
for(const fn of [overview,projectsView,debtsView,notebookView])assert(!/NaN|undefined/.test(fn()));
assert.equal(s.move,'2027-08');assert.equal(s.spouse,s.move);
const mock={...s,k:120000,goal:100000,protect:70000,contrib:100,cash:25000,saving:500,reserve:5000,reserveGoal:2000,rent:1000,extra:500,draw:20000,ageMonth:'2028-05',tax:15,weekly:200,weeks:10,ss:800,projects:[{...projectShape,name:'Test project',cost:300,from:'2027-02',due:'2027-04'}],debts:[{...debtShape,name:'Test loan',balance:200,apr:0,payment:100}]};
const x=model(validate(mock));
assert.equal(x.projectSum,300);
assert.equal(x.debts,200);
assert.equal(x.rows[2].projects,100);
assert.equal(x.rows[3].projects,100);
assert.equal(x.rows[4].projects,100);
assert.equal(x.withdrawal.net,17000);
assert.equal(x.rows.find(r=>r.m===x.exit).living,1500);
assert(x.rows.filter(r=>r.m>=x.move).every(r=>r.living===0&&r.benefits===0));
assert.equal(model(validate({...mock,drawMonth:'2027-07'})).withdrawal.net,15000);
assert.equal(model(validate({...mock,drawMonth:'2027-07',exempt:true})).withdrawal.net,17000);
const old={...mock,itineraryVersion:2};delete old.ageMonth;
const restoredPlan=restorePlan(old);
assert.equal(restoredPlan.ageMonth,LEGACY_AGE_MONTH);
assert.equal(restoredPlan.k,mock.k);assert.equal(restoredPlan.projects[0].cost,300);
assert.equal(restoredPlan.debts[0].balance,200);
assert.equal(restorePlan({...mock,itineraryVersion:2}).ageMonth,'2028-05');
assert.throws(()=>validate({...mock,move:'2026-05'}));
assert.throws(()=>validate({...mock,projects:[{...projectShape,cost:10,paid:11}]}));
assert.throws(()=>validate({...mock,ageMonth:'n/a'}));
assert.equal(notebook.topics.length,8);
assert(notebook.topics.every(t=>!t.text));
assert(!/required tasks|overdue|completion|progress bar|blocked/i.test(notebookView()));
const initialModel=JSON.stringify(model(s));
noteCurrent(notebook).text='Example note.';
assert(addNotebookTopic('Example subject'));
noteCurrent(notebook).text='<Example> & text';
assert(notebookView().includes('&lt;Example&gt; &amp; text'));
assert.equal(JSON.stringify(model(s)),initialModel);
const restored=migrateNotebook(null,JSON.parse(JSON.stringify(notebook)));
assert.equal(restored.topics.length,9);assert.equal(noteCurrent(restored).text,'<Example> & text');assert.equal(restored.topics[0].text,'Example note.');
console.log('Blank defaults, forecast calculations, penalty month, legacy import, and notebook tests passed.');

assert.equal(renameNotebookTopic(notebook,'lease','  Housing and lease  '),'');
assert.equal(notebook.topics[0].title,'Housing and lease');
assert.equal(notebook.topics[0].text,'Example note.');
assert.equal(renameNotebookTopic(notebook,'lease','Credit cards'),'A topic with that name already exists.');
assert.equal(renameNotebookTopic(notebook,'lease','   '),'Enter a topic name.');
const custom=noteCurrent(notebook).id;
assert.equal(renameNotebookTopic(notebook,custom,'Personal notes'),'');
const renamed=migrateNotebook(null,JSON.parse(JSON.stringify(notebook)));
assert.equal(renamed.topics[0].title,'Housing and lease');
assert.equal(renamed.topics[0].text,'Example note.');
assert.equal(noteCurrent(renamed).title,'Personal notes');
assert.equal(noteCurrent(renamed).text,'<Example> & text');
assert.equal(cleanSyncPayload({plan:{...s,itineraryVersion:2},notebook}).notebook.topics[0].title,'Housing and lease');
assert(notebookView().includes('Personal notes')&&notebookView().includes('Rename'));
assert.equal(migrateNotebook(null,{topics:[{id:'lease',title:'',text:'Old note'}]}).topics[0].title,'Rent & apartment');
console.log('Topic rename tests passed: built-ins, custom topics, preserved notes, duplicate rejection, backup and cloud round-trip.');

assert(!Object.hasOwn(tabs,'flow'));assert(!overview().includes('go:flow'));
{
 const original=s;
 s=validate({...mock,k:10000,debts:[{...debtShape,balance:4100}],projects:[{...projectShape,cost:3000,paid:500}]});
 m=model(s);
 assert(planMetrics().includes('$3,400'));
 assert(!planMetrics().includes('Transition cash'));
 s.k=6500.75;m=model(s);
 assert(planMetrics().includes('−$99.25'));
 s=original;m=model(s);
}
{
 const original=s;
 const trial={...mock,k:10000,ss:1000,bridgeGap:111,projects:[{...projectShape,cost:3000,paid:500}],debts:[{...debtShape,balance:4100}]};
 s=restorePlan(trial);m=model(s);
 assert(planMetrics().includes('$3,400')&&bridgeMetric().includes('Set amount'));
 s=restorePlan({...trial,bridgeTotal:500.25});m=model(s);
 assert(planMetrics().includes('$2,899.75'));
 assert.equal(cleanSyncPayload(getSyncPayload()).plan.bridgeTotal,500.25);
 s.ss=2500;s.ssDate='2035-02';m=model(s);
 assert(planMetrics().includes('$2,899.75'));
 draft=s;assert.equal(fields('bridge').match(/<input/g).length,1);
 assert.throws(()=>validate({...trial,bridgeTotal:-1}));
 s=validate({...trial,bridgeTotal:3500});m=model(s);assert(planMetrics().includes('−$100'));
 s=original;m=model(s);
 for(const [bridgeTotal,tone] of [[3399.99,'positive'],[3400,'neutral'],[3400.01,'negative']]){
  s=validate({...trial,bridgeTotal});m=model(s);
  assert(planMetrics().includes('data-balance="'+tone+'"'));
 }
 s=original;m=model(s);
 console.log('Remaining balance colors passed.');
 console.log('Single amount, deductions, legacy data and sync passed.');
}
{
 const original=s;
 s=validate({...mock,debts:[{...debtShape,originalBalance:1500,balance:0,paidDown:150},{...debtShape,originalBalance:900,balance:700,paidDown:200}]});
 m=model(s);
 assert.equal(m.debts,700);
 assert.equal(debtComparison(s.debts[0]).left,1350);
 assert.equal(debtComparison(s.debts[1]).left,0);
 assert(debtsView().includes('$1,700'));
 assert.equal(cleanSyncPayload(getSyncPayload()).plan.debts[0].originalBalance,1500);
 assert.equal(restorePlan(JSON.parse(JSON.stringify(s))).debts[1].paidDown,200);
 assert.equal(debtComparison({balance:100}).left,0);
 s=original;m=model(s);
}
{
 const book=migrateNotebook();
 assert(!moveTopic(book,'lease',-1));
 assert(moveTopic(book,'cards',-1));
 book.topics[0].text='Test';
 book.topics[0].styles=[[0,4,{font:'georgia',highlight:'yellow',size:'20',bad:true}]];
 const restoredBook=cleanSyncPayload({plan:s,notebook:book}).notebook;
 assert.equal(restoredBook.topics[0].id,'cards');
 assert.equal(restoredBook.topics[0].styles[0][2].font,'georgia');
 assert.equal(restoredBook.topics[0].styles[0][2].bad,undefined);
}
{
 const media={name:'Photo',width:40,data:'data:image/webp;base64,YWJj'};
 media.flow='right';
 const file={name:'Notes.pdf',width:100,data:'data:application/octet-stream;base64,AA=='};
 const raw=blankSyncPayload();
 const t=raw.notebook.topics[0];
 t.text='\uFFFCsite\uFFFC';
 t.styles=[[0,1,{media}],[1,5,{link:'https://example.com',bold:true}],[5,6,{media:file}]];
 const round=cleanSyncPayload(JSON.parse(JSON.stringify(raw))).notebook.topics[0];
 assert.deepEqual(round.styles,t.styles);
 assert.equal(safeStyles({text:t.text,styles:[[0,1,{media:{...media,data:'https://example.com'}}],[1,5,{link:'javascript:alert(0)'}]]}).length,0);
 console.log('Attachment and link round-trip and unsafe input checks passed.');
}

const tableText='A\nB\nC\nD\n';
const tableStyles=[1,3,5,7].map(i=>[i,i+1,{table:i<4?'row-a':'row-b'}]);
assert.deepEqual(safeStyles({text:tableText,styles:tableStyles}),tableStyles);
assert.deepEqual(safeStyles({text:tableText,styles:[[0,1,{table:'row-a'}],[1,2,{table:'<bad>'}]]}),[]);

{
 // The default remains separate payment, including plans from before the switch.
 const defaults=projectInvestment();
 assert.deepEqual(projectInvestment({deductZakat:false}),defaults);
 assert.deepEqual([defaults.principal,defaults.years,defaults.growth],[100000,5,6]);
 assert.deepEqual([defaults.value,defaults.gain,defaults.zakat],[133822.56,33822.56,14938.29]);
 const inputs={principal:4000,years:2,growth:10};
 const result=projectInvestment(inputs);
 assert.deepEqual(result.rows.map(r=>[r.year,r.value,r.gain,r.zakat]),[[1,4400,400,110],[2,4840,440,121]]);
 assert.deepEqual([result.value,result.gain,result.zakat],[4840,840,231]);
 const flat=projectInvestment({...inputs,growth:0});
 assert.deepEqual([flat.value,flat.gain,flat.zakat],[4000,0,200]);
 const loss=projectInvestment({...inputs,growth:-10});
 assert.deepEqual([loss.value,loss.gain,loss.zakat],[3240,-760,171]);
 assert.equal(projectInvestment({years:30}).rows.length,30);

 // The second year starts with 4,290. Its 4,719 pre-payment balance
 // incurs 117.975 of Zakat, rounded to 117.98 before deduction.
 const deducted=projectInvestment({...inputs,deductZakat:true});
 assert.deepEqual(deducted.rows.map(r=>[r.year,r.value,r.gain,r.zakat]),[[1,4290,290,110],[2,4601.02,311.02,117.98]]);
 assert.deepEqual([deducted.value,deducted.gain,deducted.zakat],[4601.02,601.02,227.98]);
 const five=projectInvestment({deductZakat:true});
 assert.deepEqual([five.value,five.gain,five.zakat],[117910.47,17910.47,14168]);
 const noGrowth=projectInvestment({...inputs,growth:0,deductZakat:true});
 assert.deepEqual([noGrowth.value,noGrowth.gain,noGrowth.zakat],[3802.5,-197.5,197.5]);
 const decline=projectInvestment({...inputs,growth:-10,deductZakat:true});
 assert.deepEqual([decline.value,decline.gain,decline.zakat],[3080.02,-919.98,168.98]);

 // Older backups keep their settings, but budget fields never affect growth or Zakat.
 const legacy=restorePlan(mock);
 assert(!Object.hasOwn(legacy,'investment'));
 assert.deepEqual(projectInvestment(legacy.investment),defaults);
 const previous={...inputs,fund:0,tax:20,debt:8000,projects:5000,method:'monthly',
   budget:100000,support:40,rent:50,delay:4,first:'2030-12'};
 const plan=validate({...mock,investment:{...previous,zakat:0}});
 assert.deepEqual(plan.investment,previous);
 assert.deepEqual(projectInvestment(plan.investment),result);
 const original=s;
 s=plan;
 const form=investmentView();
 assert.equal((form.match(/<input[^>]+type="(?:text|number)"/g)||[]).length,3);
 const checkbox=html=>html.match(/<input[^>]+id="iv-deductZakat"[^>]*>/)?.[0];
 assert.match(checkbox(form),/type="checkbox"/);
 assert.doesNotMatch(checkbox(form),/\bchecked\b/);
 assert(!/cash|shortfall|budget|debt|Social Security|401\(k\)/i.test(form+investmentLink()));
 assert(investmentLink().includes('$4,840'));
 for(const deductZakat of [true,false]){
   const investment={...previous,deductZakat};
   s=validate({...mock,investment});
   assert.equal(/\bchecked\b/.test(checkbox(investmentView())),deductZakat);
   const saved=JSON.parse(JSON.stringify(getSyncPayload(s)));
   assert.deepEqual(restorePlan(saved.plan).investment,investment);
   assert.deepEqual(cleanSyncPayload(saved).plan.investment,investment);
 }
 s=original;
 for(const deductZakat of [null,0,1,'false','true',{}])
   assert.throws(()=>validate({...mock,investment:{deductZakat}}));
 const backup=JSON.parse(JSON.stringify(getSyncPayload(plan)));
 assert.deepEqual(restorePlan(backup.plan).investment,previous);
 assert.deepEqual(cleanSyncPayload(backup).plan.investment,previous);
 for(const investment of [null,[],{years:0},{years:1.5},{years:31},{growth:Infinity},{growth:-99},
   {principal:0},{fx:0},{delay:-1},{method:'both'},{first:'2030-13'}])
   assert.throws(()=>validate({...mock,investment}));
 console.log('Investment growth, losses, separate and deducted Zakat, budget independence, validation and sync passed.');
}

{
 const original=s;
 const fixture=(name,cost,paid=0)=>({...projectShape,name,cost,paid,roadId:name});
 const projects=[
  fixture('planned',100),fixture('deposit',200,50),fixture('settled',300,300),
  fixture('estimate',null),fixture('finished',400,400),fixture('installment',100,0.01)
 ];
 const display=items=>{
  s=validate({...mock,projects:items});m=model(s);
  const before=JSON.stringify(s);
  const html=projectsView();
  assert.equal(JSON.stringify(s),before);
  return html;
 };
 const order=html=>Array.from(html.matchAll(/class="rowname" data-act="project:(\d+)"/g),match=>Number(match[1]));
 const mixed=display(projects);
 assert.deepEqual(order(mixed),[2,4,1,5,0,3]);
 assert.equal(m.projectSum,349.99);
 assert.match(mixed,/Paid &amp; partially paid <span>4<\/span>/);
 assert.match(mixed,/No payments yet <span>2<\/span>/);
 assert.match(mixed,/Unpriced/);
 assert.equal((mixed.match(/Partially paid/g)||[]).length,2);
 assert.match(mixed,/project:1:paid"[^>]*aria-label="Edit paid for deposit,/);
 assert.match(mixed,/delete-project:settled"[^>]*aria-label="Delete settled"/);
 assert.doesNotMatch(display([projects[0],projects[3]]),/projectPayments/);
 assert.doesNotMatch(display([projects[1],projects[2]]),/No payments yet/);
 assert.match(display([]),/Add a project to include it in your plan/);
 projects[0].paid=1;
 projects[1].paid=200;
 projects[2].paid=0;
 assert.deepEqual(order(display(projects)),[1,4,0,5,2,3]);
 s=original;m=model(s);
 console.log('Project payment groups, counts, original edit targets and saved order passed.');
}

{
 const original=s;
 assert.equal(example.rate,540);
 const projects=[
  {...projectShape,name:'Deposit',cost:101.23,paid:4.56,due:'2027-03'},
  {...projectShape,name:'Unscheduled',cost:10.02},
  {...projectShape,name:'Estimate'}
 ];
 for(const [rate,totalsCfa,rowCfa] of [
  [540,['60,075','2,462','57,613','52,202'],['54,664','2,462','52,202']],
  [512.5,['57,016','2,337','54,679','49,543'],['51,880','2,337','49,543']]
 ]){
  s=validate({...mock,projects,rate});m=model(s);
  const before=JSON.stringify(s),html=projectsView();
  const amounts=Array.from(html.matchAll(/<span class="projectCfa">([\d,]+) CFA<\/span>/g),match=>match[1]);
  assert.deepEqual(amounts.slice(0,4),totalsCfa);
  assert.deepEqual(amounts.slice(4,7),rowCfa);
  assert.equal(amounts.length,11); // Unpriced item shows only its zero payment.
  assert.equal(amounts.at(-1),'0');
  const summaries=Array.from(html.matchAll(/<strong><span class="projectCfa">([\d,]+) CFA<\/span><\/strong><small><span class="projectUsd">(\$[\d,.]+)<\/span>/g));
  assert.deepEqual(summaries.map(m=>[m[1],m[2]]),totalsCfa.map((cfa,i)=>[cfa,['$111.25','$4.56','$106.69','$96.67'][i]]));
  const pairs=Array.from(html.matchAll(/<span class="projectCfa">([\d,]+) CFA<\/span><span class="projectUsd">(\$[\d,.]+)<\/span>/g));
  assert.deepEqual(pairs.slice(0,3).map(m=>[m[1],m[2]]),rowCfa.map((cfa,i)=>[cfa,['$101.23','$4.56','$96.67'][i]]));
  assert.equal(pairs.length,7);
  assert.match(html,/data-act="project:0:cost"[^>]*title="Edit cost in USD"><span class="projectCfa">/);
  assert(html.includes('aria-label="Edit paid for Deposit, '+rowCfa[1]+' CFA, $4.56, edit in USD"'));
  assert(html.includes('1 USD = '+rate+' CFA'));
  for(const value of ['$101.23','$4.56','$96.67','Set cost','—'])assert(html.includes(value));
  assert.equal(JSON.stringify(s),before);
  assert.equal(restorePlan(JSON.parse(JSON.stringify(getSyncPayload(s).plan))).rate,rate);
 }
 s=original;m=model(s);
 console.log('Project USD values, rounded CFA totals, payment details and saved exchange rates passed.');
}

{
 const original=s,book=JSON.stringify(notebook);
 const project={...projectShape,name:'Test <project> & "parts"',cost:500,paid:100,due:'2027-03'};
 s=validate({...mock,projects:[{...project,roadId:'first'},{...project,roadId:'second'}]});m=model(s);
 const list=projectsView();
 assert.equal((list.match(/>Edit<\/button>/g)||[]).length,2);
 assert.equal((list.match(/>Delete<\/button>/g)||[]).length,2);
 assert(list.includes('data-act="delete-project:second"')&&!list.includes('<project>'));
 for(const key of ['cost','paid','due'])assert(list.includes('data-act="project:1:'+key+'"'));
 // The test runner supplies an inert dialog. Simulate the confirmation and save.
 let persisted;
 modal.showModal=()=>{modal.open=true};
 modal.close=()=>{modal.open=false};
 modal.querySelector=selector=>selector==='.actions button'?{focus(){}}:null;
 globalThis.persist=id=>{persisted=id};
 globalThis.render=globalThis.toast=()=>{};
 const select=document.querySelector;
 document.querySelector=selector=>selector==='#modal'?modal:null;
 askProjectDelete('unknown');assert(!modal.open);
 askProjectDelete('second');
 assert(modal.open&&modal.innerHTML.includes('Delete project?')&&modal.innerHTML.includes('Test &lt;project&gt;'));
 assert.equal(s.projects.length,2);assert.equal(persisted,undefined);
 cancelEditor();assert(!modal.open);assert.equal(s.projects.length,2);
 askProjectDelete('second');saveEditor();
 assert.equal(persisted,'second');assert.equal(s.projects.length,1);
 assert.equal(s.projects[0].roadId,'first');assert.equal(m.scheduled,400);
 assert.equal(JSON.stringify(notebook),book);
 document.querySelector=select;
 delete globalThis.persist;delete globalThis.render;delete globalThis.toast;
 s=original;m=model(s);
 console.log('Project actions, escaped names, cancellation, duplicate names and recalculated totals passed.');
}
