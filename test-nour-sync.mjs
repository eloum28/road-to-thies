import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const src=readFileSync('src/nour-sync.js','utf8');
const timers=new Set();
const Sync=vm.runInNewContext(src+'\nNourSync',{
 setTimeout(fn,delay){const timer={fn,delay};timers.add(timer);return timer},
 clearTimeout(id){timers.delete(id)}
});
const reading=(h={},b={})=>({h,b});
const shared=()=>({
 row:null,writes:0,offline:false,
 async read(rev=0){
  if(this.offline)throw Error('offline');
  return this.row?.revision>rev?structuredClone(this.row):null;
 },
 async write(snapshot,rev){
  this.writes++;
  if(this.offline)throw Error('offline');
  if(rev!==(this.row?.revision??0))return null;
  this.row={payload:structuredClone(snapshot),revision:rev+1};
  return {revision:rev+1};
 }
});
function device(api,raw=null){
 const state={enabled:true,paints:0,raw,saves:0};
 state.store=new Sync(api,{
  enabled:()=>state.enabled,
  cache(value){state.raw=value;state.saves++;return Promise.resolve()},
  paint(){state.paints++}
 },raw);
 return state;
}
const plain=value=>structuredClone(value);
const tick=()=>new Promise(resolve=>setImmediate(resolve));

const regular={arabic:46,latin:25,glossSize:18,mode:'flow',interlinear:false};
const compact={arabic:23,latin:16,glossSize:11,mode:'verses',interlinear:true};
for(const [layout,active,inactive] of [['compact',compact,regular],['regular',regular,compact]]){
 const settings={layout,...active,otherLayout:inactive};
 assert.deepEqual(plain(Sync.preferences({...settings,otherLayout:{...inactive,extra:1}})),settings);
 assert.equal(Sync.preferences({...settings,otherLayout:{...inactive,glossSize:4}}).otherLayout,undefined);
 const zoomed={...settings,zoom:75,otherLayout:{...inactive,zoom:200}};
 assert.deepEqual(plain(Sync.preferences(zoomed)),zoomed);
 assert.equal(Sync.preferences({...zoomed,otherLayout:{...zoomed.otherLayout,arabic:0}}).otherLayout,undefined);
 for(const zoom of [0,74,201,100.1,'125',null]){
  assert.deepEqual(plain(Sync.preferences({...settings,zoom,otherLayout:{...inactive,zoom}})),settings);
 }
}
assert.deepEqual(plain(Sync.preferences({layout:'bad',glossSize:11,otherLayout:compact})),{});

const api=shared(),a=device(api),b=device(api);
await a.store.sync();
assert.equal(a.store.status,'Synced');
assert.equal(api.writes,0);
const prefs={lang:'fr',tone:'sepia',mode:'flow',translation:'both',arabic:100,latin:100,
 speed:37,tajweed:false,interlinear:true,gloss:'fr',commentary:'ar',tafsir:'maarif',glossSize:100,tafSize:100,script:'amiri'};
a.store.setPrefs({...prefs,other:'discard'});
a.store.setPrefs({lang:'invalid',mode:'wrong',tafsir:'wrong',script:'wrong',speed:5,arabic:'55',glossSize:101,tajweed:0,unsafe:true});
for(const speed of [37.5,103,'48'])a.store.setPrefs({speed});
a.store.setPrefs({arabic:101,latin:101,glossSize:12,tafSize:101});
a.store.setPrefs({arabic:22,latin:14,glossSize:100.5,tafSize:14});
assert.deepEqual(plain(a.store.prefs),prefs);
assert.equal(a.saves,1);
assert.equal(a.store.pending,false);
assert.equal(api.writes,0);

a.store.edit(reading({1:[7,100],2:[286,120],114:[6,125],115:[1,25],113:[6,3],101:[0,1]},
 {'1:7':100,'2:286':120,'2:287':150,'114:7':8,'1:1':0}));
const first=reading({1:[7,100],2:[286,120],114:[6,125]},{'1:7':100,'2:286':120});
assert.deepEqual(plain(a.store.reading),first);
assert.deepEqual(JSON.parse(a.raw).reading,first);
assert.equal(JSON.parse(a.raw).pending,true);
assert.equal(api.writes,0);
assert.equal(timers.size,1);
a.store.edit(reading({1:[2,100]},{'1:7':99}));
assert.equal(a.saves,2,'Older timestamps cause no writes');
await a.store.sync();
assert.equal(api.writes,1);
assert.deepEqual(api.row.payload,first);
assert.equal(a.store.pending,false);
await b.store.sync();
assert.deepEqual(plain(b.store.reading),first);
assert.deepEqual(plain(b.store.prefs),{});
const {paints,saves}=b;
await b.store.sync();
assert.equal(b.paints,paints);
assert.equal(b.saves,saves);
assert.equal(timers.size,0);

api.offline=true;
a.store.edit(reading({2:[255,130]},{'1:7':-100}));
await a.store.sync();
await tick();
assert.equal(a.store.status,'Offline · Saved on device');
assert.equal(a.store.pending,true);
assert.ok(timers.has(a.store.timer));
a.enabled=false;
timers.delete(a.store.timer);
const restored=device(api,a.raw);
assert.deepEqual(plain(restored.store.prefs),prefs);
assert.equal(restored.store.pending,true);
api.offline=false;
b.store.edit(reading({2:[260,130],55:[4,230]},{'1:7':100,'55:4':234}));
await Promise.all([b.store.sync(),restored.store.sync()]);
assert.equal(api.writes,4,'One stale writer lost the compare-and-swap and retried');
const joined=reading({...first.h,2:[260,130],55:[4,230]},{...first.b,'1:7':-100,'55:4':234});
assert.deepEqual(api.row.payload,joined);
await b.store.sync();
assert.deepEqual(plain(b.store.reading),joined);
assert.equal(restored.store.pending,false);
assert.equal(JSON.parse(restored.raw).pending,false);

const concurrent=shared();
const c=device(concurrent);
c.store.edit(reading({1:[1,50]}));
let release;
const original=concurrent.write;
concurrent.write=async function(...args){
 await new Promise(resolve=>{release=resolve});
 return original.apply(this,args);
};
const pending=c.store.sync();
await tick();
c.store.edit(reading({1:[2,51]}));
release();
await pending;
assert.equal(c.store.pending,true);
assert.equal(concurrent.row.payload.h[1][0],1);
assert.equal(JSON.parse(c.raw).reading.h[1][0],2);
concurrent.write=original;
await c.store.sync();
assert.equal(concurrent.row.payload.h[1][0],2);
assert.equal(c.store.pending,false);

const guarded=shared(),d=device(guarded);
d.store.edit(reading({2:[10,220]}));
guarded.row={revision:1,payload:{...reading(),unknown:'new data'}};
await d.store.sync();
assert.equal(guarded.writes,0,'Unknown server record must not be overwritten');
assert.equal(d.store.pending,true);
guarded.row={revision:1,payload:reading({1:[90,3]})};
await d.store.sync();
assert.equal(guarded.writes,0);
const inFlight=d.store.sync();
d.enabled=false;
await inFlight;
d.store.edit(reading({3:[1,600]}));d.store.setPrefs({lang:'fr'});
assert.equal(d.store.reading.h[3],undefined);
assert.equal(d.store.prefs.lang,undefined);
assert.equal(guarded.writes,0);

const badCache=shared();
badCache.offline=true;
const stale=new Sync(badCache,{enabled:()=>true,cache:()=>Promise.reject(Error('full')),paint(){}});
stale.edit(reading({1:[1,1]}));
await stale.sync();
assert.equal(stale.status,'Offline · Keep this tab open');
badCache.offline=false;
await stale.sync();
assert.deepEqual(badCache.row.payload,reading({1:[1,1]}));
assert.throws(()=>device(api,'{"version":3}'),/Invalid Nour cache/);
assert.throws(()=>device(api,JSON.stringify({version:1,pending:true,reading:reading({2:[290,4]})})),/Invalid reading/);
console.log('Nour offline restore, private preferences, validation, sync races and timestamp conflicts passed.');
