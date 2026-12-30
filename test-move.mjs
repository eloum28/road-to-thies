import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const context=vm.createContext({
 document:{querySelector:()=>({textContent:'null'})},window:{},structuredClone,console
});
const source=['model','ui','views','edit','calendar-model','move-store','roadmap','dictation','cloud-engine','cloud-ui']
 .map(file=>fs.readFileSync('src/'+file+'.js','utf8')).join('\n');
vm.runInContext(source+'\nlet s=validate(example),notebook=migrateNotebook();this.PlanSync=PlanSync;',context);
const {moveSnapshot,moveRevision,cleanCalendar,packCalendar,cleanSyncPayload,blankSyncPayload,PlanSync,restoreOptional}=context;
const initial=blankSyncPayload();
initial.notebook.calendar=cleanCalendar([
 {id:'box',title:'Pack a box',date:'2027-01-09',area:'Packing',note:'Original',files:[{name:'File.pdf',data:'data:application/octet-stream;base64,QQ=='}]},
 {id:'store',title:'Store the box',date:'2030-05-01',area:'Storage',after:'box'}
]);
const snapshot=moveSnapshot(initial.notebook);
assert.equal(snapshot.items[1].status,'Waiting');
const task={...snapshot.items[0],status:'Complete',amount:10,unit:'USD',links:[{name:'Receipt',url:'https://example.org/'}],follow:'2028-01-01'};
let book=moveRevision(initial.notebook,{item:task});
assert.equal(moveSnapshot(book).items[1].status,'Open');
assert.deepEqual(book.calendar[0].files,initial.notebook.calendar[0].files);
assert.equal(initial.notebook.calendar[0].done,false);
assert.throws(()=>moveRevision(book,{item:{...task,after:'store',status:'Waiting'}}),/each other/);
assert.throws(()=>moveRevision(book,{item:{...task,links:[{url:'javascript:void(0)'}]}}),/HTTP/);
const options={...moveSnapshot(book).options,flight:'store',departure:'2033-10-04',compact:true,defaultGroup:'Boxes'};
options.names=options.groups.map(old=>({old,label:old==='Packing'?'Boxes':old}));
assert.throws(()=>moveRevision(book,{options:{...options,names:options.names.filter(n=>n.old!=='Packing')}}),/Move all/);
assert.throws(()=>moveRevision(book,{options:{...options,names:[...options.names,{old:'',label:'boxes'}]}}),/unique/);
book=moveRevision(book,{options});
assert.equal(book.calendar[1].date,options.departure);
assert.equal(moveSnapshot(book).items[0].group,'Boxes');
book=moveRevision(book,{item:{...moveSnapshot(book).items[0],status:'Waiting'}});
assert.equal(moveSnapshot(book).items[0].status,'Waiting');
const payload={...initial,notebook:book};
const roundTrip=p=>cleanSyncPayload(JSON.parse(JSON.stringify(packCalendar(p))));
assert.deepEqual(structuredClone(roundTrip(payload)),structuredClone(payload));
assert.deepEqual(restoreOptional(initial,payload).notebook.movePlanner,book.movePlanner);
const removed=moveRevision(book,{remove:'box'});
assert.equal(removed.calendar[0].after,'');
assert.equal(removed.movePlanner.extra.length,1);
assert.equal(book.calendar.length,2);
let row={revision:1,payload};
function device(){
 const api={read:async()=>structuredClone(row),write:async(p,rev)=>rev===row.revision?(row={revision:rev+1,payload:roundTrip(p)}):null};
 return new PlanSync(api,{apply(){},cache(){},changed(){},canApply:()=>true});
}
const a=device(),b=device();
for(const d of [a,b])await d.start(null,blankSyncPayload,()=>true);
a.edit({...payload,notebook:moveRevision(book,{item:{...moveSnapshot(book).items[0],note:'First update'}})});
await a.cycle();await b.cycle();
assert.equal(b.payload.notebook.calendar[0].note,'First update');
assert(!a.dirty);
for(const [d,note] of [[a,'Device one'],[b,'Device two']]){
 const edited=structuredClone(d.payload);
 edited.notebook.calendar[0].note=note;
 d.edit(edited);
 await d.cycle();
}
assert(b.conflict);
assert.equal(row.payload.notebook.calendar[0].note,'Device one');
assert.equal(b.payload.notebook.calendar[0].note,'Device two');
assert.equal(moveSnapshot(row.payload.notebook).items[0].amount,10);
console.log('Move planner calendar, attachments, group controls, costs, sync and conflicts passed.');
