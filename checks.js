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
 const base={...mock,k:5000,cash:0,tax:10,reserve:180,reserveGoal:280,bridgeTotal:69,
   ssDate:ym(month(mock.move)+3),ss:250,snIncome:10,rate:500};
 const scenario={principal:4000,years:2,growth:10};
 const run=(changes={},inputs={})=>{
   const plan=validate({...base,...inputs,investment:{...scenario,...changes}});
   return projectInvestment(plan,model(plan));
 };
 // Only the unprotected 1,000 is taxed. After debt, projects and reserve, 300 remains.
 const funded=run();
 assert.equal(funded.allowance,100);
 assert.equal(funded.opening,300);
 assert.deepEqual(funded.rows.map(r=>[r.value,r.zakat,r.cash]),[[4400,110,121],[4840,121,0]]);
 assert.equal(funded.zakat,231);
 assert.equal(funded.ready,true);
 assert.equal(run({bridge:69.01}).gap,.01);
 assert.equal(run({growth:-10}).value,3240);
 assert.equal(run({years:1,bridge:100,first:ym(month(base.move)+36)}).net,-33.33);

 // Later surpluses must not mask the three months before benefits start.
 const monthly={method:'monthly',years:1,growth:0,budget:100000,support:40,rent:50,delay:4};
 const late=run(monthly);
 assert.equal(late.before,3);
 assert.equal(late.net,450); // 3 × −150, then 9 × 100. The saved bridge is not deducted again.
 assert.equal(late.rent,400);
 assert.equal(late.cash,1050);
 assert.equal(late.shortAt,month(base.move)+2);
 assert.equal(late.gap,150);
 assert.equal(late.requiredMonthly,50);
 assert(!late.ready);
 assert(run({...monthly,extra:150}).ready);
 const upfront=run({fund:3900,bridge:0,after:900});
 assert.equal(upfront.topup,100);
 assert.equal(upfront.gap,700);
 assert(!run({method:'monthly',cash:10000}).ready);
 assert(!run({cash:10000},{projects:[projectShape]}).ready);

 // An older plan inherits defaults without storing a new object on load.
 const legacy=restorePlan(base);
 assert(!Object.hasOwn(legacy,'investment'));
 const defaults=investmentInputs(legacy,model(legacy));
 assert.equal(defaults.years,5);
 assert.equal(defaults.principal,100000);
 const plan=validate({...base,investment:{...monthly,zakat:0}});
 assert(!Object.hasOwn(plan.investment,'zakat'));
 const backup=JSON.parse(JSON.stringify(getSyncPayload(plan)));
 assert.deepEqual(restorePlan(backup.plan).investment,monthly);
 assert.deepEqual(cleanSyncPayload(backup).plan.investment,monthly);
 for(const investment of [null,[],{years:0},{years:1.5},{years:31},{growth:Infinity},{growth:-99},
   {principal:0},{fx:0},{delay:-1},{method:'both'},{first:'2030-13'}])
   assert.throws(()=>validate({...base,investment}));
 console.log('Investment cash gaps, fixed Zakat, growth, monthly timing, validation and sync passed.');
}
