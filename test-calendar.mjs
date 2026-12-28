import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const context=vm.createContext({
 document:{querySelector:()=>({textContent:'null'})},window:{},structuredClone,console
});
const source=['model','ui','views','edit','calendar-model','roadmap','dictation','cloud-engine','cloud-ui']
 .map(file=>fs.readFileSync('src/'+file+'.js','utf8')).join('\n');
vm.runInContext(source+'\nlet s=validate(example),notebook=migrateNotebook();this.PlanSync=PlanSync;',context);
const {calendarDay,calendarCycle,cleanCalendar,migrateNotebook,importNotebook,cleanSyncPayload,blankSyncPayload,PlanSync}=context;
const clone=data=>structuredClone(data);
const events=[
 {id:'a',title:'Request details',date:'2026-12-24',time:'09:45',topic:'lease',area:'',note:'Keep the original.\nCheck the dates.',follow:'2027-01-03',after:'',done:true,files:[{name:'Plan.pdf',data:'data:application/octet-stream;base64,QQ=='}]},
 {id:'b',title:'Review details',date:'2027-05-15',time:'',topic:'',area:'Documents',note:'',follow:'',after:'a',done:false,files:[{name:'Photo',data:'data:image/png;base64,QQ=='}]}
];
assert.deepEqual(clone(cleanCalendar(events)),events);
assert.equal(calendarDay('2027-03-14'),true);
for(const value of ['2026-12-23','2100-01-01','2027-02-29','2027-04-31','2027-01-01T10:00:00Z',42])assert.equal(calendarDay(value),false);
assert(!calendarCycle(events));
assert(calendarCycle([{id:'a',after:'b'},{id:'b',after:'c'},{id:'c',after:'a'}]));
for(const patch of [
 {id:'a'},{id:'<'},{after:'missing'},{after:'b'},{date:'2027-02-30'},{title:' '},{title:'x'.repeat(161)},
 {time:'24:00'},{follow:'2100-01-01'},{note:'n'.repeat(20001)},{area:'x'.repeat(81)},{done:'false'},
 {files:[{name:'script',data:'data:text/html;base64,QQ=='}]},{files:Array(6).fill(events[0].files[0])}
])assert.throws(()=>cleanCalendar([events[0],{...events[1],...patch}]));
assert.throws(()=>cleanCalendar([{...events[0],after:'b'},events[1]]));
assert.throws(()=>migrateNotebook(null,{calendar:null}));
const book=migrateNotebook();
assert(!Object.hasOwn(book,'calendar'));
book.calendar=events;
assert.deepEqual(clone(importNotebook(null,migrateNotebook(),book).calendar),events);
assert.deepEqual(clone(importNotebook(null,{...book,calendar:[]},book).calendar),[]);
context.book=book;
const payload=vm.runInContext('notebook=book;getSyncPayload()',context);
assert.deepEqual(clone(payload.notebook.calendar),events);
assert.notEqual(payload.notebook.calendar,book.calendar);
assert(!Object.hasOwn(payload.notebook,'selected'));
assert.deepEqual(clone(cleanSyncPayload(JSON.parse(JSON.stringify(payload))).notebook.calendar),events);
assert(!Object.hasOwn(blankSyncPayload().notebook,'calendar'));

// No live network. Emulate the revision-checked account transport on two devices.
const populated=clone(blankSyncPayload());
populated.plan.k=123;
populated.notebook.topics[0].text='Keep this note';
let remote={revision:1,payload:populated};
function device(){
 const api={
  async read(){return clone(remote)},
  async write(payload,revision){
   if(revision!==remote.revision)return null;
   remote={revision:revision+1,payload:clone(payload)};return clone(remote);
  }
 };
 return new PlanSync(api,{apply:()=>{},changed:()=>{},cache:()=>true,canApply:()=>true,
  blankPlan:p=>p.k===0,blankNotes:b=>b.topics.every(t=>!t.text)});
}
const pc=device();
await pc.start(null,()=>payload,()=>false);
assert.equal(remote.payload.plan.k,123);
assert.equal(remote.payload.notebook.topics[0].text,'Keep this note');
assert.deepEqual(remote.payload.notebook.calendar,events);
const mobile=device();
await mobile.start(null,()=>blankSyncPayload(),()=>true);
assert.deepEqual(mobile.payload.notebook.calendar,events);
const legacy=clone(remote.payload);
delete legacy.notebook.calendar;
legacy.notebook.topics[0].text='Legacy edit';
const laptop=device();
await laptop.start({revision:remote.revision,payload:legacy,dirty:true},()=>null,()=>true);
assert.equal(remote.payload.notebook.topics[0].text,'Legacy edit');
assert.deepEqual(remote.payload.notebook.calendar,events);
remote={revision:remote.revision+1,payload:legacy};
await pc.cycle();await pc.cycle();
assert.deepEqual(remote.payload.notebook.calendar,events);
assert.equal(remote.payload.notebook.topics[0].text,'Legacy edit');
await mobile.cycle();
const cleared=clone(mobile.payload);
cleared.notebook.calendar=[];
mobile.edit(cleared);await mobile.cycle();await pc.cycle();
assert.deepEqual(pc.payload.notebook.calendar,[]);
const changed=clone(cleared);
changed.notebook.calendar=events;
pc.edit(changed);await pc.cycle();
mobile.edit({...changed,notebook:{...changed.notebook,calendar:[events[0]]}});
await mobile.cycle();
assert(mobile.conflict);
assert.deepEqual(remote.payload.notebook.calendar,events);
console.log('Calendar validation, backup, account sync, legacy restoration, deletion and conflict tests passed.');

const {packCalendar,unpackCalendar}=context;
for(const d of ['2027-05-16','2028-02-29','2031-11-02','2032-10-31','2099-12-31'])assert(calendarDay(d));
const extended=clone(payload);
const later=clone(events[1]);
Object.assign(later,{id:'long',date:'2031-01-04',follow:'2031-04-04',after:''});
extended.notebook.calendar.splice(1,0,later);
const packed=packCalendar(extended);
assert.deepEqual(clone(cleanCalendar(packed.notebook.calendar)),events);
assert.deepEqual(clone(cleanSyncPayload(JSON.parse(JSON.stringify(packed))).notebook.calendar),extended.notebook.calendar);
assert.deepEqual(clone(importNotebook(null,extended.notebook,book).calendar),extended.notebook.calendar);
const chained=clone(extended);
chained.notebook.calendar[0].follow='2029-01-01';
assert.equal(packCalendar(chained).notebook.calendar.length,0);
assert.deepEqual(clone(unpackCalendar(packCalendar(chained).notebook)),chained.notebook);
assert.throws(()=>cleanSyncPayload({...packed,notebook:{...packed.notebook,calendarLater:[{...later,date:'2031-02-29'}]}}));
assert.equal(packCalendar(cleared).notebook.calendarLater.length,0);
assert(!Object.hasOwn(packCalendar(legacy).notebook,'calendarLater'));
console.log('Multi-year dates, legacy compatibility and backup round trips passed.');
const oldCache=clone(payload);
oldCache.notebook.topics[0].text='Offline edit';
const restored=context.restoreLaterCalendar(oldCache,extended);
assert.equal(restored.notebook.topics[0].text,'Offline edit');
assert.deepEqual(clone(restored.notebook.calendar),extended.notebook.calendar);
remote={revision:50,payload:clone(extended)};
const reopened=device();
reopened.hooks.restoreLater=context.restoreLaterCalendar;
await reopened.start({legacyDates:true,dirty:true,revision:50,payload:oldCache},()=>null,()=>true);
assert.deepEqual(remote.payload.notebook.calendar,extended.notebook.calendar);
assert.equal(remote.payload.notebook.topics[0].text,'Offline edit');
remote={revision:60,payload:clone(extended)};
const retry=device();
retry.hooks.restoreLater=context.restoreLaterCalendar;
const read=retry.api.read;
retry.api.read=async()=>{throw Error('Offline')};
await retry.start({legacyDates:true,dirty:true,revision:60,payload:clone(oldCache)},()=>null,()=>true);
assert(retry.error);
retry.api.read=read;
await retry.cycle();
assert.deepEqual(remote.payload.notebook.calendar,extended.notebook.calendar);
assert.equal(remote.payload.notebook.topics[0].text,'Offline edit');
console.log('Legacy offline edits and reconnect passed.');
