import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {crc32,deflateRawSync} from 'node:zlib';
import vm from 'node:vm';

const read=file=>readFileSync('src/'+file,'utf8');
const index=JSON.parse(read('nour-audio-index.json'));
const hash=x=>createHash('sha256').update(x).digest('hex');
const bytes=x=>new Uint8Array(x).buffer;
const requests=[];
let reply;
const make=vm.runInNewContext(read('nour-audio-source.js')+'\n;nourAudioSource',{
 TextDecoder,crypto,Blob,DecompressionStream,Uint8Array,ArrayBuffer,DataView,AbortController,
 setTimeout,clearTimeout,fetch:(url,options)=>{requests.push({url,options});return reply()}
});

// Every word is either in the ZIP or in the four separate opening clips.
assert.match(index.revision,/^[a-f0-9]{40}$/);
assert.equal(index.surahs.length,114);
assert.equal(Object.keys(index.extra).length,10);
let next=88,directory=1563392053,words=0,verses=0;
for(const [start,end,counts,from,to,checksum] of index.surahs){
 const total=counts.reduce((a,b)=>a+b,0);
 assert.equal(start,next);
 assert.ok(end>start);
 assert.equal(from,directory);
 assert.equal(to-from,(words?total:total-4)*111);
 assert.match(checksum,/^[0-9a-f]{64}$/);
 next=end;directory=to;words+=total;verses+=counts.length;
}
assert.deepEqual([next,directory,words,verses],[1563391957,1571986228,77429,6236]);

// Synthetic, single-entry ZIP slice with the same header layout.
const plain=Buffer.from('sample bytes'),compressed=deflateRawSync(plain),crc=crc32(plain);
const local=Buffer.alloc(119+compressed.length),central=Buffer.alloc(111);
const filename='qh-quran-word-audio-files/001_002_001.mp3';
function fields(data,at,values){
 for(const value of values){data.writeUInt32LE(value,at);at+=4}
}
fields(central,0,[0x02014b50]);
fields(central,8,[0x00080008]);
fields(central,16,[crc,compressed.length,plain.length,0x00180029]);
fields(central,42,[88]);
central.write(filename,46);
fields(local,0,[0x04034b50]);
fields(local,6,[0x00080008]);
fields(local,26,[0x00200029]);
local.write(filename,30);
compressed.copy(local,103);
fields(local,local.length-16,[0x08074b50,crc,compressed.length,plain.length]);
const clip=[plain.length,hash(plain)];
const demo={revision:index.revision,surahs:[[88,88+local.length,[4,1],400,511,hash(central)]],
 extra:{'001_001_001':clip,'099_001_001':clip}};
const api=make(demo);
reply=()=>new Response(central,{status:206,headers:{'Content-Range':'bytes 400-510/1571986326'}});
const [entry]=await api.parse(1,await api.directory(1));
assert.equal(entry.id,'001_002_001');
assert.equal(requests[0].options.headers.Range,'bytes=400-510');
assert.equal(requests[0].options.credentials,'omit');
assert.equal(requests[0].options.referrerPolicy,'no-referrer');
assert.ok(requests[0].url.includes('/'+index.revision+'/'));
assert.deepEqual(Buffer.from(await api.unpack(entry,bytes(local))),plain);
const damaged=Buffer.from(local);
damaged[104]^=16;
await assert.rejects(api.unpack(entry,bytes(damaged)),/integrity/);
await assert.rejects(api.unpack({...entry,id:'001_002_002'},bytes(local)),/integrity/);
await assert.rejects(api.parse(1,new ArrayBuffer(111)),/integrity/);
await assert.rejects(api.directory(0),/integrity/);
await assert.rejects(api.range(0,9000000),/integrity/);
await assert.rejects(api.range(88,102),/integrity/);
reply=()=>new Response(plain);
await assert.rejects(api.directory(1),/integrity/);
await api.extra('001_001_001');
assert.ok(requests.at(-1).url.endsWith('/'+index.revision+'/001_001_001.mp3'));
await api.extra('099_001_001');
assert.ok(requests.at(-1).url.endsWith('/fixes/099_001_001.mp3'));
await assert.rejects(api.verify('099_001_001',new ArrayBuffer(plain.length)),/integrity/);
const before=requests.length;
await assert.rejects(api.extra('../other'),/integrity/);
await assert.rejects(api.directory(1,AbortSignal.abort()),/network/);
assert.equal(requests.length,before);
reply=()=>new Response(null,{status:503});
await assert.rejects(api.directory(1),/network/);
console.log('Word recording index, byte ranges, decompression, integrity and corrections passed.');

// Run the host with an in-memory store. Stop after a complete group, close
// the page, and prove a new host resumes without re-fetching saved bytes.
const disk=new Map(),network=[],device={onLine:true};
const indexedDB={
 open(){
  const operation={result:{close(){},transaction(){
   const tx={objectStore:()=>({
    get:key=>({result:disk.get(key)}),
    getAllKeys:()=>({result:Array.from(disk.keys())}),
    put:(value,key)=>{disk.set(key,value);return {}},
    delete:([lo,hi])=>{for(const k of disk.keys())if(k>=lo&&k<=hi)disk.delete(k);return {}},
    clear:()=>{disk.clear();return {}}
   })};
   queueMicrotask(()=>tx.oncomplete());
   return tx
  }}};
  queueMicrotask(()=>operation.onsuccess());
  return operation
 }
};
const records=Array.from({length:161},(_,i)=>({id:'002_001_'+String(i+1).padStart(3,'0'),start:i,end:i+1}));
const fakeSource={
 directory:async s=>{network.push('dir'+s);return bytes([1])},
 parse:async()=>records,
 range:async (from,to)=>{network.push([from,to]);return bytes(records.slice(from,to).map(r=>r.end))},
 unpack:async (record,buffer)=>{assert.deepEqual([...new Uint8Array(buffer)],[record.end]);return buffer},
 extra:async id=>{network.push(id);return bytes([212])},
 verify:async (id,data)=>data
};
const hub=vm.runInNewContext(read('nour-audio-host.js')+'\n;nourAudioHub',{
 nourRecordingIndex:{revision:'sample',surahs:[demo.surahs[0],[0,161,[161],200,300]],extra:{'002_001_002':[1,'']}},
 nourAudioSource:()=>fakeSource,indexedDB,IDBKeyRange:{bound:(...args)=>args},navigator:device,AbortController
});
let receive;
const port={postMessage:m=>receive(m),close(){}};
const send=data=>port.onmessage({data});
const run=(data,accept=()=>true)=>new Promise(resolve=>{
 receive=m=>{if(accept(m))resolve(m)};
 send(data)
});
let shutdown=hub(port);
send({op:'play',s:2,v:1,w:162,id:0});
const state=await run({op:'status'});
assert.deepEqual([state.kind,state.canSave,state.saved.length],['state',true,0]);
assert.deepEqual(network,[]);
const paused=await run({op:'save',s:2},m=>{
 if(m.job?.done===1)send({op:'pause'});
 return m.info==='paused'
});
assert.deepEqual([...paused.partial],[2]);
assert.equal(paused.saved.length,0);
assert.deepEqual(network,['dir2','002_001_002',[0,160]]);
shutdown();
shutdown=hub(port);
const saved=await run({op:'save',s:2},m=>!m.job);
assert.equal(saved.info,'complete');
assert.deepEqual([...saved.saved],[2]);
assert.deepEqual(network.at(-1),[160,161]);
assert.equal(network.length,4);
shutdown();
device.onLine=false;
shutdown=hub(port);
for(const [w,value] of [[1,1],[2,212],[161,161]]){
 const result=await run({op:'play',s:2,v:1,w,id:w});
 assert.equal(result.id,w);
 assert.deepEqual([...new Uint8Array(result.bytes)],[value])
}
disk.set('1/index',bytes([1]));
const removed=await run({op:'remove',s:2});
assert.equal(removed.info,'removed');
assert.deepEqual([...disk.keys()],['1/index']);
assert.equal((await run({op:'play',s:2,v:1,w:1,id:5})).error,'offline');
assert.equal(network.length,4);
shutdown();
console.log('Word audio pause, restart, resume, offline playback, corrections and isolated removal passed.');
