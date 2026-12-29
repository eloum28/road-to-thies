import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const context=vm.createContext({JSON});
vm.runInContext(fs.readFileSync('src/cloud-engine.js','utf8')+'\nthis.PlanSync=PlanSync',context);
const {PlanSync}=context;
const clone=x=>x?structuredClone(x):x;
let row=null,online=true,blockWrite=null;
const api={
 async read(){if(!online)throw Error('offline');return clone(row)},
 async write(payload,revision){
  if(!online)throw Error('offline');
  if(blockWrite)await blockWrite;
  if((row?.revision||0)!==revision)return null;
  row={payload:clone(payload),revision:revision+1};return clone(row);
 }
};
const blank={plan:{k:0},notebook:{topics:[]}},initial={plan:{k:123},notebook:{topics:[{id:'rent',text:'First note'}]}};
function fixture(){
 let cache=null,applied=null;
 const e=new PlanSync(api,{cache:v=>{cache=clone(v);return true},apply:v=>{applied=clone(v)},changed:()=>{},canApply:()=>true});
 return {e,start:(guest=blank,c=null)=>e.start(c,()=>guest,p=>JSON.stringify(p)===JSON.stringify(blank)),get cache(){return cache},get applied(){return applied}};
}
const pc=fixture();await pc.start(initial);
assert.equal(row.revision,1);assert.equal(row.payload.plan.k,123);assert.equal(pc.e.dirty,false);
const phone=fixture();await phone.start();
assert.equal(phone.applied.plan.k,123);assert.equal(phone.e.revision,1);
pc.e.edit({...initial,plan:{k:456}});await pc.e.cycle();
assert.equal(row.revision,2);await phone.e.cycle();assert.equal(phone.applied.plan.k,456);
// Concurrent edits must not overwrite a later cloud version.
pc.e.edit({...initial,plan:{k:555}});
phone.e.edit({...initial,plan:{k:777}});
await pc.e.cycle();await phone.e.cycle();
assert.equal(row.payload.plan.k,555);assert.equal(phone.e.conflict.payload.plan.k,555);
assert.equal(phone.cache.payload.plan.k,777);
await phone.e.resolve(true);assert.equal(phone.applied.plan.k,555);assert.equal(phone.e.dirty,false);
// Existing nonblank local plan prompts rather than overwriting a remote plan.
const tablet=fixture();await tablet.start(initial);
assert.equal(tablet.e.conflict.payload.plan.k,555);assert.equal(row.payload.plan.k,555);
await tablet.e.resolve(false);assert.equal(row.payload.plan.k,123);
// Offline edits survive reinitialization from the account cache.
online=false;
tablet.e.edit({...initial,plan:{k:999}});await tablet.e.cycle();
assert.equal(tablet.e.dirty,true);assert.ok(tablet.e.error);
const recovered=fixture();await recovered.start(blank,tablet.cache);
assert.equal(recovered.applied.plan.k,999);assert.equal(recovered.e.dirty,true);
online=true;await recovered.e.cycle();assert.equal(row.payload.plan.k,999);assert.equal(recovered.e.dirty,false);
// Editing during a slow write keeps the additional change pending.
let release;blockWrite=new Promise(r=>release=r);
recovered.e.edit({...initial,plan:{k:1001}});const pending=recovered.e.cycle();
recovered.e.edit({...initial,plan:{k:1002}});release();await pending;blockWrite=null;
assert.equal(row.payload.plan.k,1001);assert.equal(recovered.e.dirty,true);
await recovered.e.cycle();assert.equal(row.payload.plan.k,1002);
// Never discard a local account cache when authentication changes mid-request.
let unblock;blockWrite=new Promise(r=>unblock=r);
recovered.e.edit({...initial,plan:{k:1003}});const inflight=recovered.e.cycle();recovered.e.stop();unblock();await inflight;
assert.equal(recovered.cache.payload.plan.k,1003);assert.equal(recovered.cache.dirty,true);
console.log('Cloud tests passed: first upload, second device, polling, conflict safety, local recovery, offline edits, concurrent writes and account transition.');
function guarded(){
 const device=fixture();
 device.e.hooks.blankPlan=p=>p.k===0;
 device.e.hooks.blankNotes=b=>!b.topics.length;
 return device;
}
row={payload:{plan:{k:123},notebook:{topics:[]}},revision:6};
const notesOnly={...initial,plan:{k:0}};
const phone2=guarded();await phone2.start(notesOnly);
assert.equal(row.payload.plan.k,123);
assert.equal(row.payload.notebook.topics[0].text,'First note');
const stale=guarded();await stale.start(blank,{payload:blank,revision:7,dirty:true});
assert.equal(stale.applied.plan.k,123);
const other=guarded();await other.start({plan:{k:0},notebook:{topics:[{id:'rent',text:'Different'}]}});
assert.ok(other.e.conflict);await other.e.resolve(false);
assert.equal(row.payload.plan.k,123);
assert.equal(row.payload.notebook.topics[0].text,'Different');
other.e.edit(blank);await other.e.cycle();assert.equal(other.applied.plan.k,123);
console.log('Blank device, stale cache, conflicting notes and blank upload protection passed.');
// Current account data must repair an old cache even at the same revision.
row={payload:initial,revision:11};
const laptop=fixture(),mobile=fixture();
await laptop.start();await mobile.start();
laptop.e.edit({...initial,plan:{...initial.plan,bridgeTotal:4321}});
await laptop.e.cycle();await mobile.e.cycle();
assert.equal(mobile.applied.plan.bridgeTotal,4321);
const outdated=fixture();
await outdated.start(blank,{payload:initial,revision:row.revision,dirty:false});
assert.equal(outdated.applied.plan.bridgeTotal,4321);
const notesPending=fixture();
await notesPending.start(blank,{payload:{...initial,notebook:{topics:[{id:'rent',text:'updated'}]}},revision:row.revision,dirty:true});
assert.equal(row.payload.plan.bridgeTotal,4321);
assert.equal(row.payload.notebook.topics[0].text,'updated');
const singleValue=guarded();
await singleValue.start({...blank,plan:{k:0,bridgeTotal:222}});
assert.ok(singleValue.e.conflict);
assert.equal(singleValue.applied.plan.k,123);
await singleValue.e.resolve(false);
assert.equal(row.payload.plan.bridgeTotal,222);
assert.equal(row.payload.plan.k,123);
console.log('Bridge total sync, old cache recovery and notes preservation passed.');

// Scenario-only edits must not replace an existing financial plan or notebook.
const investment={years:7},scenarioOnly={...blank,plan:{k:0,investment}};
row={payload:{...initial,plan:{k:123,bridgeTotal:200,itineraryVersion:2}},revision:20};
const planner=guarded();await planner.start(scenarioOnly);
assert.deepEqual(row.payload.plan,{k:123,bridgeTotal:200,investment,itineraryVersion:2});
assert.deepEqual(row.payload.notebook,initial.notebook);
const second=guarded();await second.start();
assert.deepEqual(second.applied.plan.investment,investment);
const conflicting=guarded();await conflicting.start({...blank,plan:{k:0,investment:{years:3}}});
assert.ok(conflicting.e.conflict);
await conflicting.e.resolve(true);
assert.deepEqual(conflicting.applied.plan.investment,investment);

// A filtered account cache may reconnect after a failed offline read.
const old=clone(row);delete old.payload.plan.investment;
old.payload.notebook.topics[0].text='Old device note';
const returning=guarded();online=false;
await returning.start(blank,{...old,dirty:true});
online=true;await returning.e.cycle();
assert.deepEqual(row.payload.plan.investment,investment);
assert.equal(row.payload.notebook.topics[0].text,'Old device note');
assert.equal(returning.e.dirty,false);

// A legacy writer omitted the scenario. Restore it alongside calendar data,
// but a newer device explicitly resetting to {} takes precedence.
row.payload.notebook.calendar=[{id:'meeting'}];
row.revision++;await planner.e.cycle();
delete row.payload.plan.investment;delete row.payload.notebook.calendar;
row.payload.plan.k=321;row.revision++;
await planner.e.cycle();await planner.e.cycle();
assert.deepEqual(row.payload.plan.investment,investment);
assert.deepEqual(row.payload.notebook.calendar,[{id:'meeting'}]);
assert.equal(row.payload.plan.k,321);
const reset=clone(row.payload);reset.plan.investment={};
planner.e.edit(reset);await planner.e.cycle();await second.e.cycle();
assert.deepEqual(second.applied.plan.investment,{});
assert.equal(second.e.dirty,false);
// A conflict resolved in favor of older local notes still preserves an explicit reset.
const outdatedNotes=guarded();await outdatedNotes.start(initial);
assert.ok(outdatedNotes.e.conflict);await outdatedNotes.e.resolve(false);
assert.deepEqual(row.payload.plan.investment,{});
assert.deepEqual(row.payload.notebook.topics,initial.notebook.topics);
console.log('Investment sync, blank-plan guard, offline recovery, old writes, conflict and reset passed.');

// Only confirmed deletions can turn a synced project-only plan into a blank one.
function projectDevice(){
 const device=guarded();
 device.e.hooks.blankPlan=p=>!p.k&&!p.projects?.length;
 return device;
}
const projectPlan=(...ids)=>({plan:{k:0,projects:ids.map(roadId=>({roadId}))},notebook:initial.notebook});
row={payload:projectPlan('a','b'),revision:30};
const editor=projectDevice();await editor.start();
editor.e.edit(projectPlan('b'),'a');
editor.e.edit(projectPlan(),'b');
const pendingDeletes=editor.cache;
const resumed=projectDevice();await resumed.start(blank,pendingDeletes);
assert.deepEqual(row,{revision:31,payload:projectPlan()});
assert.equal(resumed.cache.deletedProjects,undefined);

// No deletion intent, incomplete coverage, a stale revision, or different plan fields must all fail closed.
for(const cache of [{deletedProjects:undefined},{deletedProjects:['a']},{revision:29},{revision:0},
 {payload:{...projectPlan(),plan:{...projectPlan().plan,bridgeTotal:99}}}]){
 row={payload:projectPlan('a','b'),revision:30};
 const guard=projectDevice();await guard.start(blank,{...pendingDeletes,...cache});
 assert.deepEqual(row.payload.plan.projects,projectPlan('a','b').plan.projects);
 assert.equal(guard.cache.deletedProjects,undefined);
}
row={payload:projectPlan('a','b'),revision:40};
const fast=projectDevice();await fast.start();
fast.e.edit(projectPlan('b'),'a');
blockWrite=new Promise(r=>release=r);
const saving=fast.e.cycle();
fast.e.edit(projectPlan(),'b');release();await saving;blockWrite=null;
assert.deepEqual(fast.cache.deletedProjects,['b']);
await fast.e.cycle();
assert.deepEqual(row,{revision:42,payload:projectPlan()});
assert.equal(fast.cache.deletedProjects,undefined);
console.log('Confirmed last project deletions, device recovery, blank-plan guards and in-flight edits passed.');

// A legacy client recreates all missing starters, even after the final deletion.
vm.runInContext(fs.readFileSync('src/roadmap.js','utf8'),context);
const starters=clone(context.migrateNotebook().topics);
const previousBook={topics:starters,calendar:[{id:'meeting',topic:starters[0].id}]};
const clearedBook={topics:[],removedDefaults:starters.map(t=>t.id),calendar:[{id:'meeting',topic:''}]};
row={revision:50,payload:{plan:initial.plan,notebook:previousBook}};
const writer=fixture(),reader=fixture();
await writer.start();await reader.start();
writer.e.edit({plan:initial.plan,notebook:clearedBook});
await writer.e.cycle();await reader.e.cycle();
assert.deepEqual(reader.applied.notebook,clearedBook);
row={revision:52,payload:{plan:{k:246},notebook:previousBook}};
await reader.e.cycle();await reader.e.cycle();
assert.deepEqual(row.payload,{plan:{k:246},notebook:clearedBook});
assert.equal(reader.e.dirty,false);

// An offline edit from that client takes priority over stale removal metadata.
const draftBook=clone(previousBook);
draftBook.topics[0].text='Recovered';
draftBook.topics[1].title='Renamed';
draftBook.topics[2].appearance={color:'blue'};
draftBook.topics[3].board={version:1,boxes:[],strokes:[]};
const legacyEditor=fixture();
await legacyEditor.start(blank,{payload:{plan:initial.plan,notebook:draftBook},revision:row.revision,dirty:true});
assert.deepEqual(row.payload.notebook.topics,draftBook.topics.slice(0,4));
assert.deepEqual(row.payload.notebook.removedDefaults,clearedBook.removedDefaults.slice(4));

// A device with only notebook edits keeps its own removals and the cloud plan.
const draftWithNote={...clearedBook,topics:initial.notebook.topics};
const notesDevice=guarded();
await notesDevice.start({plan:blank.plan,notebook:draftWithNote});
assert(notesDevice.e.conflict);
await notesDevice.e.resolve(false);
assert.deepEqual(row.payload,{plan:initial.plan,notebook:draftWithNote});
console.log('Starter topic deletion, old tabs, edited placeholders and blank-plan recovery passed.');
