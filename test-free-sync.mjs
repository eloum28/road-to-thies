import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const PlanSync=vm.runInNewContext(readFileSync('src/cloud-engine.js','utf8')+'\nPlanSync');
const blank={plan:{k:0},notebook:{topics:[]}};
const clear={version:1,boxes:[],strokes:[]};
const page={...clear,boxes:[{x:24,y:80,w:200,text:'Desktop',size:20,color:'#112233'}]};
const drawn={...page,strokes:[{color:'#112233',width:2,points:[10,10,4,20,20,8]}]};
const base={plan:{k:123,investment:{}},notebook:{topics:[{id:'a',text:'First',board:page},{id:'b',text:'Second'}]}};
let row={revision:5,payload:structuredClone(base)},online=true;
const api={
 async read(){if(!online)throw Error('Offline');return structuredClone(row)},
 async write(payload,revision){
  assert(online);
  if(row.revision!==revision)return null;
  row={revision:revision+1,payload:structuredClone(payload)};
  return structuredClone(row);
 }
};
async function device(cache=null,guest=blank){
 const e=new PlanSync(api,{cache:()=>true,changed(){},canApply:()=>true,apply:p=>{e.display=structuredClone(p)},
  blankPlan:p=>!p.k,blankNotes:b=>!b.topics.length});
 await e.start(cache,()=>guest,p=>p===blank);
 return e;
}
const note=p=>p.notebook.topics.find(t=>t.id==='a');
const legacy=()=>{
 const p=structuredClone(row.payload);
 delete note(p).board;
 return p;
};

// A stale client rewrites the account cache offline, retaining the investment.
// Reconnect and combine its text with the matching cloud page before uploading.
const draft=legacy();
note(draft).text='Offline';
online=false;
const pc=await device({revision:5,dirty:true,payload:draft});
assert(pc.error);
online=true;
await pc.cycle();
assert.deepEqual(note(row.payload),{id:'a',text:'Offline',board:page});
assert.deepEqual(note(pc.display).board,page);
assert.equal(pc.dirty,false);

// Polling an older app's revision preserves reordered topics and ink by ID.
const tablet=await device();
const pen=structuredClone(row.payload);
note(pen).board=drawn;
tablet.edit(pen);await tablet.cycle();await pc.cycle();
assert.deepEqual(note(pc.display).board,drawn);
const old=legacy();
old.notebook.topics.reverse();
note(old).text='New text';
row={revision:row.revision+1,payload:old};
await pc.cycle();await pc.cycle();
assert.deepEqual(row.payload.notebook.topics,[{id:'b',text:'Second'},{id:'a',text:'New text',board:drawn}]);
assert.equal(pc.dirty,false);

// Real changes conflict. The other device's explicit erase wins if chosen.
await tablet.cycle();
const erased=structuredClone(row.payload);
note(erased).board=clear;
tablet.edit(erased);
const concurrent=structuredClone(row.payload);
note(concurrent).board=page;
pc.edit(concurrent);
await tablet.cycle();await pc.cycle();
assert(pc.conflict);
assert.deepEqual(note(pc.payload).board,page);
assert.deepEqual(note(row.payload).board,clear);
await pc.resolve(true);
assert.deepEqual(note(pc.display).board,clear);
assert.equal(pc.dirty,false);

// Choosing device text still protects the account plan and the omitted page.
const notes=legacy();
notes.plan=blank.plan;
note(notes).text='Device text';
const guarded=await device(null,notes);
assert(guarded.conflict);
assert.equal(note(row.payload).text,'New text');
await guarded.resolve(false);
assert.deepEqual(row.payload.plan,base.plan);
assert.deepEqual(note(row.payload),{id:'a',text:'Device text',board:clear});
console.log('Freeform sync, legacy cache, board recovery, explicit erase and conflict review passed.');

// A color and emoji survive an older client's edit, even after a reorder.
row={revision:40,payload:structuredClone(base)};
const desktop=await device(),phone=await device();
const styled=structuredClone(desktop.payload);
const appearance={color:'teal',emoji:'🌍'};
note(styled).appearance=appearance;
desktop.edit(styled);await desktop.cycle();await phone.cycle();
assert.deepEqual(note(phone.display).appearance,appearance);
assert.deepEqual(note(phone.display).board,page);
const previous=structuredClone(row.payload);
delete note(previous).appearance;
note(previous).text='Edited elsewhere';
previous.notebook.topics.reverse();
row={revision:row.revision+1,payload:previous};
await phone.cycle();await phone.cycle();await desktop.cycle();
assert.deepEqual(desktop.display.notebook.topics,[
 {id:'b',text:'Second'},{id:'a',text:'Edited elsewhere',appearance,board:page}
]);
assert.equal(phone.dirty,false);

// The reset is intentional, even when a legacy client omits the board.
const reset=legacy();
note(reset).appearance={};
phone.edit(reset);await phone.cycle();await desktop.cycle();
assert.deepEqual(note(desktop.display).appearance,{});
assert.deepEqual(note(desktop.display).board,page);
const syncedRevision=row.revision;
await desktop.cycle();await phone.cycle();
assert.equal(row.revision,syncedRevision);
assert.equal(desktop.dirty||phone.dirty,false);
console.log('Topic appearance changes, legacy recovery and explicit reset across devices passed.');

// Adding or removing strokes can skip the expensive full comparison.
// Replacing a stroke with the same count still needs a content comparison.
row={revision:60,payload:structuredClone(base)};
const writer=await device(),reader=await device();
for(const board of [drawn,{...drawn,strokes:[{...drawn.strokes[0],points:[9,0,5,25,41,7]}]},clear]){
 const draft=structuredClone(writer.payload);
 note(draft).board=structuredClone(board);
 writer.edit(draft);
 assert.equal(writer.dirty,true);
 await writer.cycle();await reader.cycle();
 assert.deepEqual(note(reader.display).board,board);
 writer.edit(structuredClone(draft));
 assert.equal(writer.dirty,false);
}
console.log('Ink additions, same-count changes, erasure and unchanged snapshots passed.');
