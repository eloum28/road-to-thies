import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const source=readFileSync('src/nour-verse-host.js','utf8');
const counts=JSON.parse(readFileSync('src/nour-audio-index.json','utf8')).surahs.map(row=>row[2].length);
const disk=new Map(),calls=[],navigator={onLine:true};
let denied=false,quota=false,closed=0,reply;
const IDBKeyRange={bound:(a,b)=>k=>k>=a&&k<=b};
const indexedDB={open(name,v){
 assert.equal(name,'nour-husary-128-v1');assert.equal(v,1);
 if(denied)throw Error();
 const r={};
 queueMicrotask(()=>{
  r.result={
   close(){closed++},
   createObjectStore(k){assert.equal(k,'verses')},
   transaction(name,mode){
    assert.equal(name,'verses');
    const tx={objectStore(key){
     assert.equal(key,'verses');
     function run(fn,write=false){
      assert.equal(mode,write?'readwrite':'readonly');
      const request={};
      queueMicrotask(()=>{
       if(write&&quota){tx.error={name:'QuotaExceededError'};tx.onabort();return}
       request.result=fn();tx.oncomplete()
      });
      return request
     }
     return {
      get:k=>run(()=>disk.get(k)),
      getAllKeys:match=>run(()=>Array.from(disk.keys()).filter(match).sort((a,b)=>a-b)),
      delete:match=>run(()=>{for(const k of disk.keys())if(match(k))disk.delete(k)},true),
      put:(blob,k)=>run(()=>disk.set(k,blob),true)
     }
    }};
    return tx
   }
  };
  r.onupgradeneeded();r.onsuccess()
 });
 return r
}};
const make=vm.runInNewContext(source+'\nnourVerseStore',{
 indexedDB,IDBKeyRange,Blob,navigator,AbortController,setTimeout,clearTimeout,
 fetch:(url,options)=>{calls.push({url,options});return reply(options)}
});
let store=make(counts);
const call=(task,s,v,options)=>store.handle({op:'reciter',action:'verse',task,s,v,...options});
const stream={online:true},save={save:true};
const check=async s=>Array.from((await call('check',s)).saved);
// Synthetic MP3-like headers. No recitations or network access in tests.
const bytes=Uint8Array.from([73,68,51,...Array(1000).fill(0)]);
const success=()=>new Response(bytes,{headers:{'Content-Length':String(bytes.length)}});
reply=success;
for(const s of ['1',0,1n,1.2,115,null,NaN,{}]){
 for(const task of ['check','clear','load'])await assert.rejects(call(task,s,1,save),/invalid/);
}
for(const v of ['1',0,8,1.5,undefined])await assert.rejects(call('load',1,v,stream),/invalid/);
for(const options of [{online:'true'},{save:1},{op:'play'},{action:'save'}]){
 await assert.rejects(call('load',1,1,options),/invalid/);
}
await assert.rejects(call('erase',1),/invalid/);
await assert.rejects(call('load',1,1),/missing/);
navigator.onLine=false;
await assert.rejects(call('load',1,1,stream),/offline/);
await assert.rejects(call('load',1,1,save),/offline/);
assert.equal(calls.length,0);
navigator.onLine=true;
await call('load',2,255,{...stream,url:'https://example.org/other'});
assert.equal(calls[0].url,'https://everyayah.com/data/Husary_128kbps/002255.mp3');
const {credentials,referrerPolicy,redirect,cache}=calls[0].options;
assert.deepEqual([credentials,referrerPolicy,redirect,cache],['omit','no-referrer','error','no-store']);
assert.deepEqual(await check(2),[]);
await call('load',1,7,save);
const {blob}=await call('load',1,1,save);
assert.equal(blob.type,'audio/mpeg');
assert.deepEqual(new Uint8Array(await blob.arrayBuffer()),bytes);
assert.match(calls.at(-1).url,/001001\.mp3$/);
await call('load',114,6,save);
assert.match(calls.at(-1).url,/114006\.mp3$/);
assert.deepEqual(await check(1),[1,7]);
store.close();store=make(counts);
navigator.onLine=false;
for(const options of [save,stream,{}])assert.equal((await call('load',1,1,options)).blob.size,bytes.length);
assert.equal(calls.length,4);
await call('clear',1);
assert.deepEqual(await check(1),[]);
assert.deepEqual(await check(114),[6]);

navigator.onLine=true;
for(const bad of [
 ()=>new Response(bytes,{status:206}),
 ()=>new Response(bytes,{headers:{'Content-Length':'1004'}}),
 ()=>new Response(bytes,{headers:{'Content-Length':'999999999'}}),
 ()=>new Response(bytes.slice(0,32)),()=>new Response('<html>'.repeat(200)),
 ()=>{throw TypeError('blocked')}
]){
 reply=bad;
 await assert.rejects(call('load',1,1,save),/network/);
 assert.deepEqual(await check(1),[]);
}
reply=success;quota=true;
await assert.rejects(call('load',1,1,save),/space/);
assert.deepEqual(await check(1),[]);
quota=false;store.close();store=make(counts);
denied=true;
await assert.rejects(call('check',1),/storage/);
await assert.rejects(call('load',1,1,save),/storage/);
assert.equal((await call('load',1,1,stream)).blob.size,bytes.length);
denied=false;

const end=async close=>{
 const start=calls.length;
 reply=({signal})=>new Promise((_,reject)=>signal.addEventListener('abort',()=>reject(Error('aborted'))));
 const a=call('load',1,1,save),b=call('load',1,2,stream);
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(calls.length,start+2);
 if(close)store.close();else await call('cancel');
 for(const r of calls.slice(start))assert.ok(r.options.signal.aborted);
 await Promise.all([a,b].map(p=>assert.rejects(p,/stopped/)));
 assert.equal(disk.size,1)
};
await end(false);
await end(true);
await assert.rejects(call('check',1),/stopped/);
assert.equal(closed,3);
console.log('Husary ayah cache, offline playback, consent, failures, isolated removal and cancellation passed.');
