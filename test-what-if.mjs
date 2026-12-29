import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {webcrypto as crypto} from 'node:crypto';

const src=readFileSync('src/what-if.js','utf8');
const url='https://tm-what-if-notes.example.chatgpt.site/';
const link={group:'Quick',url};
const ctx={
 sym:{},window:{tmPin:{locked:false}},cloudUser:{id:'one'},homeState:{id:'one'},
 homeLinks:()=>[link],crypto,TextEncoder,view:'roadmap',
 document:{documentElement:{hasAttribute:()=>false}},$:()=>null
};
vm.runInNewContext(src.replace('/*what-if-frame*/',JSON.stringify(readFileSync('src/what-if-frame.js','utf8'))),ctx);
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
assert.equal(row.payload.values[3],997);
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
assert.equal(row.payload.values[4],912);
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
