import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const source=['nour-sync','nour-device'].map(f=>readFileSync('src/'+f+'.js','utf8')).join('\n');
const copy=structuredClone;
// A small transactional double. Serialize access and commit all writes together,
// just as IndexedDB does across the app, other windows and the worker.
let records,tail=Promise.resolve(),noSpace=false;
const indexedDB={open(){
 const req={};
 queueMicrotask(()=>{
  req.result={close(){},createObjectStore(){records=new Map()},transaction(){
   const tx={abort(){tx.aborted=true},objectStore(){return store}};
   let snapshot;
   const store={
    get(key){
     const read={};
     tail=tail.then(()=>{
      snapshot=copy(records);
      read.result=snapshot.get(key);
      read.onsuccess();
      if(tx.aborted||noSpace){tx.error=Error('Quota exceeded');tx.onabort();return}
      records=snapshot;tx.oncomplete();
     });
     return read;
    },
    put(value,key){snapshot.set(key,copy(value))},
    delete(key){snapshot.delete(key)}
   };
   return tx;
  }};
  if(!records)req.onupgradeneeded();
  req.onsuccess();
 });
 return req;
}};
const config={url:'https://example.org',publishableKey:'example-publishable'};
let respond=()=>{throw Error('No network')},requests=0;
const fetch=async (url,options)=>{
 requests++;
 assert.equal(options.method,'POST');
 assert.equal(options.credentials,'omit');
 assert.equal(options.redirect,'error');
 assert.equal(options.headers.apikey,config.publishableKey);
 const payload=JSON.parse(options.body);
 const remove=url.endsWith('/nour_device_remove');
 assert.equal(url,config.url+'/rest/v1/rpc/nour_device_'+(remove?'remove':'sync'));
 assert.deepEqual(Object.keys(payload).sort(),remove?['p_token']:['p_reading','p_token']);
 return respond(payload);
};
const client=()=>vm.runInNewContext(source+'\nNourDevice',{indexedDB,fetch,URL,Uint8Array,AbortSignal});
const first=client(),second=client(),worker=client();
const owner='example-reader',token='a'.repeat(64),replacement='b'.repeat(64);
const bytes=new Uint8Array([1,2,3]);
const reading=(h={},b={})=>({h,b});
const initial=reading({1:[3,50]},{'1:7':100});
const input={owner,token,reading:initial,prefs:{lang:'fr',extra:'skip'},edition:'v1',bytes};
const success=value=>({ok:true,json:async()=>value});
const revoked=()=>({ok:false,json:async()=>({code:'42501'})});
const echo=({p_reading})=>success(p_reading||true);
const pause=()=>{
 let resume,started;
 const waiting=new Promise(resolve=>{started=resolve});
 respond=payload=>new Promise(resolve=>{resume=resolve;started(payload)});
 return {waiting,finish:reply=>resume(reply)};
};

assert.equal(await first.get(),null);
assert.equal(await worker.sync(config),null);
assert.equal(await first.book(),null);
assert.equal(requests,0);
await assert.rejects(first.install({...input,token:'bad'}),/Link/);
const record=await first.install(input);
assert.equal(record.pending,true);
assert.equal('token' in record,false);
assert.deepEqual(copy(record.prefs),{lang:'fr'});
assert.deepEqual(await second.book(),bytes);
assert.deepEqual(copy(await second.get()),copy(record));
assert.equal(JSON.stringify(record).includes(token),false);
await assert.rejects(first.install({...input,owner:'different'}),/another account/);
await assert.rejects(first.install({...input,token:replacement}),/changed/);
await assert.rejects(second.edit('different',initial),/changed/);
await assert.rejects(worker.sync(config),/No network/);
await assert.rejects(first.forget(config,owner),/Sync/);
assert.deepEqual(copy(await first.get()),copy(record));

respond=echo;
let saved=await worker.sync(config);
assert.ok(saved.lastSync>0&&!saved.pending&&!saved.revoked);
await first.edit(owner,null,{tone:'night'});
assert.equal((await second.get()).pending,false);
const oldRequest=pause();
const save1=worker.sync(config);
const snapshot=await oldRequest.waiting;
assert.deepEqual(snapshot,{p_token:token,p_reading:initial});
await Promise.all([
 first.edit(owner,reading({18:[4,250]},{'1:7':-120})),
 second.edit(owner,reading({1:[5,299]},{'1:7':110,'18:4':250}))
]);
oldRequest.finish(success(reading({114:[1,200]},{'1:7':100})));
saved=await save1;
const combined=reading({1:[5,299],18:[4,250],114:[1,200]},{'1:7':-120,'18:4':250});
assert.deepEqual(copy(saved.reading),combined);
assert.equal(saved.pending,true);
const updated={...input,token:undefined,bytes:new Uint8Array([7]),edition:'v2'};
noSpace=true;
await assert.rejects(first.install(updated),/Quota/);
noSpace=false;
assert.deepEqual(await second.book(),bytes);
assert.equal((await first.get()).edition,'v1');
saved=await second.install(updated);
assert.deepEqual(await first.book(),updated.bytes);
assert.deepEqual(copy(saved.reading),combined);
assert.equal(saved.pending,true);
assert.equal(saved.prefs.tone,'night');
respond=()=>success({h:{}});
await assert.rejects(worker.sync(config),/Invalid reading/);
assert.equal((await first.get()).pending,true);

const deferred=pause(),sync1=first.sync(config);
const prior=await deferred.waiting;
await second.edit(owner,reading({18:[9,777]}));
respond=echo;
assert.equal((await second.sync(config)).pending,false);
deferred.finish(success(prior.p_reading));
saved=await sync1;
assert.equal(saved.pending,false);
assert.equal(saved.reading.h[18][0],9);
respond=revoked;
saved=await first.sync(config);
assert.equal(saved.revoked,true);
assert.equal(saved.reading.h[18][0],9);
const before=requests;
assert.ok((await worker.sync(config)).revoked);
assert.equal(requests,before);
const blocked=await second.edit(owner,reading({18:[10,810]}),{tone:'light'},true);
assert.deepEqual(copy(blocked),copy(saved));
assert.deepEqual(copy(await first.get()),copy(saved));
await second.edit(owner,reading({114:[3,801]}));
await assert.rejects(first.forget(config,owner),/Sync/);
await assert.rejects(first.install(input),/Link/);
saved=await first.install({...input,token:replacement});
assert.equal(saved.revoked,false);
assert.equal(saved.reading.h[114][0],3);
assert.equal(saved.pending,true);
respond=echo;
await worker.sync(config);
await assert.rejects(second.forget(config,'different'),/changed/);

const late=pause(),inFlight=first.sync(config);
const old=await late.waiting;
assert.equal(old.p_token,replacement);
respond=echo;
assert.equal(await worker.forget(config,owner),true);
assert.equal(await second.get(),null);
assert.equal(await second.book(),null);
await second.install({...input,owner:'other'});
late.finish(success(old.p_reading));
assert.equal(await inFlight,null);
assert.deepEqual(copy((await worker.get()).reading),initial);
await worker.sync(config);
const deleting=pause(),forget=second.forget(config,'other');
await deleting.waiting;
await first.edit('other',reading({2:[77,880]}));
deleting.finish(success(true));
await assert.rejects(forget,/Sync/);
const kept=await second.get();
assert.ok(kept.revoked&&kept.pending);
assert.equal(kept.reading.h[2][0],77);
assert.deepEqual(await second.book(),bytes);
console.log('Nour device install, disconnected edits, storage rollback, conflicts, revocation and removal passed.');
