import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {webcrypto as crypto} from 'node:crypto';

const src=readFileSync('src/what-if.js','utf8');
const frame=readFileSync('src/what-if-scenarios.js','utf8')
 .replace('/*scenario-style*/',()=>JSON.stringify(readFileSync('src/what-if-scenarios.css','utf8')))+
 '\n'+readFileSync('src/what-if-frame.js','utf8');
const url='https://tm-what-if-notes.example.chatgpt.site/';
const link={group:'Quick',url};
const ctx={
 sym:{},window:{tmPin:{locked:false}},cloudUser:{id:'one'},homeState:{id:'one'},
 homeLinks:()=>[link],crypto,TextEncoder,view:'roadmap',
 document:{documentElement:{hasAttribute:()=>false}},$:()=>null
};
assert.doesNotMatch(src,/<\/script/i,'The host script is inlined in the page');
vm.runInNewContext(src.replace('/*what-if-frame*/',()=>JSON.stringify(frame)),ctx);
assert.equal(ctx.whatIfLink(),url);
for(const bad of [url+'path',url+'?code=123',url.replace('https:', 'http:'),url.slice(0,-1)+'.example.org/']){
 ctx.homeLinks=()=>[{...link,url:bad}];
 assert.equal(ctx.whatIfLink(),'');
}
ctx.homeLinks=()=>[{...link,group:'News'}];
assert.equal(ctx.whatIfLink(),'');
ctx.homeLinks=()=>[link];
ctx.homeState.id='another';
assert.equal(ctx.whatIfLink(),'');
ctx.homeState.id='one';
ctx.window.tmPin.locked=true;
await ctx.openWhatIf(); // Must return before touching the editor or making a request.
ctx.window.tmPin=null;
assert.equal(ctx.whatIfLink(),'');
ctx.cloudUser=null;
assert.equal(ctx.whatIfLink(),'');
await assert.rejects(ctx.whatIfDocument('<script>unverified</script>'),/Unknown calculator/);
await assert.rejects(ctx.whatIfDocument(null),/Invalid calculator/);
assert.doesNotMatch(src,/allow-same-origin|access_token|localStorage|sessionStorage|\.write\(/);
assert.match(src,/setAttribute\('sandbox','allow-scripts'\)/);
console.log('Notebook calculator account, bookmark, release and frame checks passed.');

const totals=vm.runInNewContext(frame+'\nwhatIfTotals');
const sample=['mainPlan','mainPlan','otherPlan','sources','uses','funds'].map((group,id)=>({id,group}));
const amounts=new Map([15,12,33,70,40,50].map((amount,id)=>[id,amount]));
assert.deepEqual(structuredClone(totals(sample,amounts)),{
 base:27,planned:60,income:70,expenses:40,balance:30,available:80,needed:-20
});
const added={id:'x123456789abcdef0',group:'uses'};
sample.push(added);amounts.set(added.id,20);
assert.equal(totals(sample,amounts).needed,0);
amounts.set(added.id,45);
assert.equal(totals(sample,amounts).needed,25);
added.group='sources';
assert.equal(totals(sample.reverse(),amounts).needed,-65);
assert.equal(totals(sample.slice(1),amounts).needed,-20);
assert.equal(totals([],amounts).needed,0);
console.log('Editable calculator subtotals, additions, moves and removals passed.');

// Compare by stable IDs within each section. Keep missing rows distinct from
// zeros, including when an item was moved or renamed between snapshots.
const comparePlans=vm.runInNewContext(frame+'\nwhatIfComparison');
const defaults=[0,1].map(id=>({id,label:'Item '+id,initial:10+id,group:'mainPlan'}));
const originalPlan={version:1,values:Array(14).fill(null)};
const newId='x00000000000000a1';
const trial={version:2,values:originalPlan.values.slice(),layout:[
 {...defaults[1],label:'Renamed'}, {...defaults[0],group:'sources'},
 {id:newId,label:'New item',group:'uses',initial:0}
],extra:{[newId]:0}};
const comparison=comparePlans([{id:'original',plan:originalPlan},{id:'trial',plan:trial}],
 defaults,{mainPlan:[],sources:[],uses:[]});
assert.equal(comparison.columns[0].net,-21);
assert.equal(comparison.columns[1].net,-1);
assert.equal(comparison.sections[0].lines[0].cells[1],undefined);
assert.equal(comparison.sections[0].lines[1].cells[1].label,'Renamed');
assert.equal(comparison.sections[0].lines[1].changed,true);
assert.equal(comparison.sections[1].lines[0].cells[1].value,10);
assert.equal(comparison.sections[2].lines[0].cells[0],undefined);
assert.equal(comparison.sections[2].lines[0].cells[1].value,0);
assert.equal(comparison.sections[2].lines[0].changed,true);
console.log('Scenario totals, renamed and moved rows, explicit zero and missing cells passed.');

const WhatIfSync=vm.runInNewContext(readFileSync('src/what-if-sync.js','utf8')+'\nWhatIfSync',{setTimeout,clearTimeout});
let row=null,writes=0,offline=false;
const api={
 async read(){if(offline)throw Error('Offline');return structuredClone(row)},
 async write(payload,rev){
  if(offline)throw Error('Offline');
  if(rev!==(row?.revision||0))return null;
  writes++;
  row={revision:rev+1,payload:structuredClone(payload)};
  return {revision:row.revision};
 }
};
function device(cache,transport=api){
 const d={enabled:true};
 d.state=new WhatIfSync(transport,{
  enabled:()=>d.enabled,cache:raw=>{d.cache=raw},paint:()=>{}
 },cache);
 d.state.schedule=()=>{}; // manually advance each network turn
 return d;
}
const pc=device(),tablet=device(),a=pc.state,b=tablet.state;
await Promise.all([a.sync(),b.sync()]);
assert.equal(writes,0,'Opening a blank account must not push defaults');
for(const [k,v] of [[-1,0],[14,0],[1,-1],[2,0.1],[2,NaN],[1,'bad']])a.edit(k,v);
assert.equal(a.pending.size,0);
a.edit(0,633);b.edit(1,844);
await Promise.all([a.sync(),b.sync()]);
await b.sync();await a.sync();
assert.equal(a.values[1],844);assert.equal(b.values[0],633);
assert.equal(writes,2);
offline=true;
a.edit(3,413);await a.sync();
assert.match(a.status,/Offline/);
const resumed=device(pc.cache).state;
assert.equal(resumed.values[3],413);
offline=false;
b.edit(3,997);await b.sync();await resumed.sync();
assert.equal(resumed.collisions.length,1);
assert.equal(row.payload.working.values[3],997);
resumed.resolve(3,true);await resumed.sync();await b.sync();
assert.equal(b.values[3],413);
a.edit(3,884);await a.sync();
assert.equal(a.collisions.length,1);
a.resolve(3,false);await a.sync();
assert.equal(a.values[3],413);
const busy=device(pc.cache,{...api,async write(payload,rev){
 busy.edit(4,912);
 return api.write(payload,rev);
}}).state;
busy.edit(4,872);
await busy.sync();
assert.equal(busy.values[4],912);
assert.equal(busy.pending.size,1);
busy.api=api;await busy.sync();
assert.equal(busy.status,'Synced');
assert.equal(row.payload.working.values[4],912);
await a.sync();a.reset();await a.sync();await b.sync();
assert.ok(b.values.every(n=>n===null));
b.edit(2,0);await b.sync();
const reboot=device(tablet.cache).state;
assert.equal(reboot.values[2],0,'Explicit zero survives a device restart');
const before=writes;
row=null;
await reboot.sync();
assert.equal(reboot.values[2],0);
assert.equal(reboot.offline,true,'A missing previous row must not reset the device');
const empty=device().state;
offline=true;await empty.sync();empty.reset();empty.edit(2,333);
assert.equal(empty.ready,false);assert.equal(empty.pending.size,0);
assert.throws(()=>device('{"broken":true}'));
assert.equal(before,writes);
console.log('Calculator autosave, concurrent revisions, conflicts, offline recovery, explicit zero and reset passed.');

// Keep old cached edits when switching to a customizable layout. Numeric slots
// remain stable, and custom rows use IDs independent of label or screen order.
offline=false;
const legacy=Array(14).fill(null);
legacy[0]=485;legacy[1]=0;legacy[3]=322;
row={revision:4,payload:{version:1,values:legacy}};
const oldCache=JSON.stringify({version:1,rev:4,base:legacy,edits:[{index:1,from:0,value:17}]});
const first=device(oldCache),second=device(),left=first.state,right=second.state;
const customId='x0a0b0c0d0e0f0001',otherId='x0a0b0c0d0e0f0002';
const rows=[
 {id:0,group:'mainPlan',label:'Supplies',initial:71},
 {id:1,group:'otherPlan',label:'Books',initial:19},
 {id:customId,group:'sources',label:'Grant',initial:92},
 {id:otherId,group:'uses',label:'Fees',initial:0}
];
assert.equal(left.layout,null);
assert.equal(left.values[1],17);
assert.equal(left.setLayout(rows),true);
assert.equal(left.extra[customId],92);
assert.equal(left.extra[otherId],0);
left.edit(customId,0);
left.edit(3,43); // Hidden original slots cannot be edited by stale controls.
assert.equal(left.values[3],322);
await left.sync();await right.sync();
assert.equal(row.payload.version,3);
assert.equal(row.payload.working.version,2);
assert.deepEqual(row.payload.working.layout,rows);
assert.equal(right.extra[customId],0);
assert.equal(right.values[1],17);
assert.equal(right.values[3],322);
assert.equal(right.values.length,14);
assert.equal(right.valid('0',2),false);
assert.equal(right.valid('x1234567890123456',2),false);
const originalCache=first.cache;
for(const patch of [{group:'unknown'},{id:-1},{id:14},{id:'__proto__'},{id:customId},
 {label:' '},{label:'abc\n'},{label:'Z'.repeat(81)},{initial:null},{initial:-1},{initial:1.5},{initial:100000001}]){
 assert.equal(left.setLayout([{...rows[0],...patch},...rows.slice(1)]),false);
}
assert.equal(left.setLayout(Array.from({length:81},(_,i)=>({...rows[0],id:'x'+i.toString().padStart(16,'0')}))),false);
assert.equal(first.cache,originalCache);
const reordered=[rows[3],{...rows[2],label:'Award',initial:31,group:'funds'},rows[1],rows[0]];
assert.ok(left.setLayout(reordered));
assert.equal(left.extra[customId],0,'Changing a default must preserve the amount');
right.edit(customId,721);
await right.sync();await left.sync();await right.sync();
assert.equal(left.extra[customId],721);
assert.equal(right.layout[1].label,'Award');
assert.equal(right.pending.size,0);
left.reset();
assert.equal(left.extra[customId],31);
assert.equal(left.values[3],322);
assert.equal(left.values[0],71);
await left.sync();await right.sync();

// A stale amount and a simultaneous deletion require explicit review in both
// directions. Resolving a layout conflict retains unrelated edits.
offline=true;
right.edit(customId,74);right.edit(otherId,45);
await right.sync();
const portable=device(second.cache).state;
offline=false;
assert.ok(left.setLayout(reordered.filter(r=>r.id!==customId)));
await left.sync();await portable.sync();
assert.equal(portable.collisions[0].index,'layout');
assert.equal(portable.remoteLayout.length,3);
assert.equal(portable.extra[customId],74);
portable.resolve('layout',true);await portable.sync();await left.sync();
assert.equal(left.extra[customId],74);
assert.equal(left.extra[otherId],45);
left.setLayout(reordered.filter(r=>r.id!==otherId));
left.edit(1,54);
portable.edit(otherId,21);await portable.sync();await left.sync();
assert.equal(left.collisions[0].index,'layout');
const recovered=device(first.cache).state;
assert.equal(recovered.collisions[0].index,'layout');
recovered.resolve('layout',false);await recovered.sync();await portable.sync();
assert.equal(portable.values[1],54);
assert.equal(portable.extra[otherId],21);
recovered.edit(customId,413);portable.edit(customId,818);
await portable.sync();await recovered.sync();
assert.equal(recovered.collisions[0].index,customId);
assert.equal(recovered.remoteValue(customId),818);
recovered.resolve(customId,false);
assert.equal(recovered.extra[customId],818);
portable.setLayout(rows);recovered.setLayout([]);
await portable.sync();await recovered.sync();
assert.equal(recovered.collisions[0].index,'layout');
recovered.resolve('layout',true);await recovered.sync();
assert.deepEqual(row.payload.working.layout,[]);
assert.deepEqual(row.payload.working.extra,{});
assert.equal(row.payload.working.values[1],54);

// A second change while a write is in progress must survive the acknowledgement.
const rapid=device(null,{...api,async write(payload,rev){
 rapid.edit(otherId,99);
 rapid.setLayout(reordered);
 return api.write(payload,rev);
}}).state;
await rapid.sync();
rapid.setLayout(rows);await rapid.sync();
assert.equal(rapid.extra[otherId],99);
assert.equal(rapid.pending.size,2);
rapid.api=api;await rapid.sync();
assert.equal(row.payload.working.extra[otherId],99);
assert.deepEqual(row.payload.working.layout,reordered);
const validRow=structuredClone(row);
const savedWrites=writes;
for(const invalid of [{version:3},{extra:{}},{layout:[rows[0],rows[0]]},
 {extra:{...row.payload.working.extra,[otherId]:-1}},{extra:{...row.payload.working.extra,bad:8}}]){
 row={revision:validRow.revision+1,payload:{...validRow.payload,working:{...validRow.payload.working,...invalid}}};
 await rapid.sync();
 assert.ok(rapid.offline);
 assert.equal(rapid.extra[otherId],99);
}
row=validRow;
await rapid.sync();
assert.equal(writes,savedWrites);
assert.equal(rapid.status,'Synced');
console.log('Custom calculator rows, default amounts, cache migrations, concurrent edits and deletion review passed.');

// A legacy account stays read-only until the first deliberate change. A newer
// server plan replaces an unedited cached one before it becomes the Original.
const oldPlan=structuredClone(row.payload.working);
row={revision:8,payload:structuredClone(oldPlan)};
row.payload.values[0]=212;
const baseline=structuredClone(row.payload);
const cachedPlan=JSON.stringify({version:2,rev:7,remote:oldPlan,draft:oldPlan,conflicts:[]});
const notebook=device(cachedPlan),desk=notebook.state,phone=device().state;
const sid=n=>'s'+n.toString(16).padStart(16,'0');
assert.equal(phone.original,null);
assert.ok(phone.saveScenario(sid(0),'Wait'));
await desk.sync();await phone.sync();
assert.equal(writes,savedWrites);
assert.deepEqual(structuredClone(desk.original),baseline);
assert.deepEqual(structuredClone(phone.original),baseline);
for(const change of [s=>s.reset(),s=>s.setLayout([]),s=>s.saveScenario(sid(1),'First')]){
 const variant=device(notebook.cache).state;
 change(variant);
 variant.edit(0,33);
 assert.deepEqual(structuredClone(variant.original),baseline);
}
for(const name of ['','  ','\n','ab\tcd','A'.repeat(49),'Original','WORKING  copy','oRiGiNaL'])
 assert.ok(desk.saveScenario(sid(1),name));
assert.ok(desk.saveScenario('original','First'));
assert.ok(desk.deleteScenario('original'));
assert.ok(desk.renameScenario('original','First'));
assert.equal(desk.pending.size,0);
desk.edit(0,111);
assert.equal(desk.saveScenario(sid(1),' First '),'');
assert.equal(desk.scenarios[0].name,'First');
assert.ok(desk.saveScenario(sid(2),'FIRST'));
assert.ok(desk.saveScenario(sid(1),'Second'));
desk.edit(0,22);desk.setLayout(rows);
desk.original.layout.length=0;
desk.scenarios[0].plan.values[0]=0;
assert.equal(desk.scenarios[0].plan.values[0],111);
assert.deepEqual(structuredClone(desk.original),baseline);
assert.deepEqual(structuredClone(device(notebook.cache).state.original),baseline);
await desk.sync();await phone.sync();
assert.deepEqual(row.payload.original,baseline);
assert.equal(phone.loadScenario(sid(1)),'');
assert.deepEqual(structuredClone(phone.working),row.payload.scenarios[0].plan);
assert.equal(phone.loadScenario('original'),'');
assert.deepEqual(structuredClone(phone.working),baseline);
await phone.sync();await desk.sync();
assert.deepEqual(row.payload.working,baseline);

// Two independent snapshots and their edits merge. Contested names and a
// deletion against a rename require a choice and preserve independent saves.
desk.edit(0,36);phone.edit(1,69);
assert.equal(desk.saveScenario(sid(2),'Second'),'');
assert.equal(phone.saveScenario(sid(3),'Third'),'');
await desk.sync();await phone.sync();await desk.sync();
assert.equal(desk.values[1],69);
assert.equal(phone.values[0],36);
assert.equal(desk.scenarios.length,3);
assert.equal(desk.scenarios[2].plan.values[0],baseline.values[0]);
assert.equal(desk.renameScenario(sid(1),'New name'),'');
assert.equal(phone.deleteScenario(sid(2)),'');
await phone.sync();await desk.sync();await phone.sync();
assert.equal(desk.scenarios.length,2);
assert.equal(phone.scenarios[0].name,'New name');
assert.equal(desk.deleteScenario(sid(1)),'');
assert.equal(desk.saveScenario(sid(4),'Fourth'),'');
assert.equal(phone.renameScenario(sid(1),'Renamed'),'');
await phone.sync();await desk.sync();
assert.equal(desk.collisions[0].index,'scenarios');
assert.ok(desk.loadScenario('original'));
const review=device(notebook.cache).state;
assert.equal(review.collisions[0].index,'scenarios');
review.resolve('scenarios',false);await review.sync();await phone.sync();
assert.equal(phone.scenarios[0].name,'Renamed');
assert.equal(phone.scenarios.at(-1).name,'Fourth');
assert.equal(review.saveScenario(sid(5),'Unique'),'');
assert.equal(phone.saveScenario(sid(6),'unique'),'');
await phone.sync();await review.sync();
assert.equal(review.collisions[0].index,'scenarios');
review.resolve('scenarios',true);await review.sync();await phone.sync();
assert.equal(phone.scenarios.at(-1).id,sid(5));

// A load is an explicit replacement, not a list of independent field edits.
assert.equal(review.loadScenario('original'),'');
phone.edit(1,429);await phone.sync();await review.sync();
assert.equal(review.collisions[0].index,'working');
assert.equal(review.remoteWorking.values[1],429);
assert.deepEqual(structuredClone(review.working),baseline);
review.resolve('working',true);
phone.edit(0,924);
await review.sync();await phone.sync();
assert.equal(phone.collisions[0].index,'working');
phone.resolve('working',false);
assert.deepEqual(structuredClone(phone.working),baseline);
assert.deepEqual(row.payload.original,baseline);
assert.equal(phone.pending.size,0);

const limited=device().state;
await limited.sync();
for(let n=limited.scenarios.length;n<20;n++)assert.equal(limited.saveScenario(sid(100+n),'Option '+n),'');
assert.ok(limited.saveScenario(sid(200),'Extra'));
assert.equal(limited.scenarios.length,20);
const protectedRow=structuredClone(row);
row.revision++;row.payload.original.values[1]=978;
await phone.sync();
assert.ok(phone.offline);
assert.deepEqual(structuredClone(phone.original),baseline);
row=protectedRow;
await phone.sync();
assert.equal(phone.status,'Synced');

// If a scenario is written while offline, a restart keeps its exact values.
// A subsequent rename during the upload remains queued after acknowledgement.
const travelDevice=device();
await travelDevice.state.sync();
offline=true;
travelDevice.state.edit(0,89);
assert.equal(travelDevice.state.saveScenario(sid(87),'Away'),'');
travelDevice.state.edit(0,0);
await travelDevice.state.sync();
const retry=device(travelDevice.cache,{...api,async write(payload,rev){
 assert.equal(retry.renameScenario(sid(87),'Updated'),'');
 return api.write(payload,rev);
}}).state;
assert.equal(retry.scenarios.at(-1).plan.values[0],89);
assert.equal(retry.working.values[0],0);
offline=false;
await retry.sync();
assert.ok(retry.pending.has('scenarios'));
retry.api=api;await retry.sync();
assert.equal(row.payload.scenarios.at(-1).name,'Updated');
assert.equal(row.payload.scenarios.at(-1).plan.values[0],89);
assert.deepEqual(row.payload.original,baseline);
const locked=device(travelDevice.cache);
locked.enabled=false;
assert.ok(locked.state.deleteScenario(sid(87)));
assert.ok(locked.state.loadScenario('original'));
assert.equal(locked.state.scenarios.at(-1).name,'Away');
console.log('Protected Original, snapshot validation, concurrent scenario edits and working-copy loads passed.');
