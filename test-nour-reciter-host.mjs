import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

// Transactional store double with a forced quota failure at commit time.
const source=readFileSync('src/nour-reciter-host.js','utf8');
let disk=new Map(),quota=false,denied=false,reads=0;
const IDBKeyRange={lowerBound:n=>({from:n})};
const indexedDB={open(name,version){
 assert.equal(name,'nour-reciter-v1');
 assert.equal(version,1);
 if(denied)throw Error('blocked by browser');
 const request={};
 queueMicrotask(()=>{
  request.result={
   close(){},createObjectStore:id=>disk.set(id,new Map()),
   transaction(names,mode){
    const snapshot=structuredClone(disk),queue=[];
    const tx={
     abort(){tx.aborted=true},
     objectStore(id){
      assert.ok(names.includes(id));
      const data=snapshot.get(id);
      function read(result){
       if(id==='audio')reads++;
       const r={result};
       queue.push(()=>r.onsuccess());
       return r
      }
      return {
       get:key=>read(data.get(key)),
       getAll:()=>read([...data].sort(([a],[b])=>a-b).map(([,value])=>value)),
       put(value,key){data.set(key,value)},
       clear(){data.clear()},
       delete(key){
        if(typeof key==='number')data.delete(key);
        else for(const k of data.keys())if(k>=key.from)data.delete(k)
       }
      }
     }
    };
    queueMicrotask(()=>{
     while(queue.length&&!tx.aborted)queue.shift()();
     if(quota&&mode==='readwrite')tx.error={name:'QuotaExceededError'};
     if(tx.aborted||tx.error){tx.onabort();return}
     if(mode==='readwrite')disk=snapshot;
     tx.oncomplete()
    });
    return tx
   }
  };
  if(!disk.size)request.onupgradeneeded();
  request.onsuccess()
 });
 return request
}};
const make=vm.runInNewContext(source+'\n;nourReciterStore',{indexedDB,IDBKeyRange,Blob});
let client=make();
const send=async(action,s,data={})=>structuredClone(await client.handle({op:'reciter',action,s,...data}));
const save=(s,blob)=>send('save',s,{blob});
const pos=(s,seconds)=>send('position',s,{seconds});
const list=()=>send('list');
const type='audio/mpeg';
const bytes=new Uint8Array(4*1024*1024+11);
bytes[0]=21;bytes[bytes.length-1]=67;
const input=new File([bytes],'fixture.mp3',{type});
const another=new Blob(['fixture'],{type});
denied=true;
await assert.rejects(list(),/^Error: storage$/);
denied=false;
assert.deepEqual(await list(),{name:'',tracks:[]});
await assert.rejects(client.handle({op:'other',action:'list'}),/invalid/);
await assert.rejects(send('wipe',1),/invalid/);
for(const s of [0,-1,115,1.5,'1',null,undefined])await assert.rejects(save(s,another),/invalid/);
for(const b of [{},null,new Blob([],{type}),new Blob(['text'])])await assert.rejects(save(1,b),/invalid/);
for(const t of [-1,NaN,Infinity,'8'])await assert.rejects(pos(1,t),/invalid/);
await assert.rejects(send('remove','0'),/invalid/);
await assert.rejects(send('name',null,{name:{}}),/invalid/);
await assert.rejects(send('load',1),/missing/);
await assert.rejects(pos(1,8),/missing/);
assert.deepEqual(await save(114,another),{});
await save(1,input);
await pos(1,7.5);
await send('name',null,{name:'  '+'A'.repeat(64)+'  '});
client.close();
await assert.rejects(list(),/storage/);
client=make();
const name='A'.repeat(60);
assert.deepEqual(await list(),{name,tracks:[
 {s:1,size:input.size,seconds:7.5},{s:114,size:another.size,seconds:0}
]});
assert.equal(reads,0);
const track=await send('load',1);
assert.equal(track.s,1);
assert.equal(track.seconds,7.5);
assert.equal(track.blob.type,type);
assert.equal('name' in track.blob,false);
assert.deepEqual(new Uint8Array(await track.blob.arrayBuffer()),bytes);
quota=true;
await assert.rejects(save(1,another),/space/);
quota=false;
assert.equal((await send('load',1)).blob.size,input.size);
assert.equal((await send('load',1)).seconds,7.5);
await save(1,another);
assert.equal((await send('load',1)).seconds,0);
await send('remove',1);
await assert.rejects(pos(1,5),/missing/);
assert.deepEqual((await list()).tracks,[{s:114,size:another.size,seconds:0}]);
await send('remove',0);
assert.equal(disk.get('audio').size,0);
assert.deepEqual(await list(),{name,tracks:[]});
client.close();
console.log('Personal reciter validation, independent MP3s, resume, quota rollback and removal passed.');

// Match filenames with mixed alphabets and numerals before reading any bytes.
const ui=readFileSync('src/nour-reciter-ui.js','utf8');
const plan=vm.runInNewContext(ui.slice(ui.indexOf('function planReciter('),ui.indexOf('function openReciter('))+'\n;planReciter');
const files=names=>names.map(name=>({name,size:42}));
const picked=plan(files(['114 demo.mp3','٠١٢ demo.MP3','002.mp3','2 copy.mp3','1.mp3','115 invalid.mp3',
 '000.mp3','013001.mp3','unexpected.mp3','۳.mp3','7.txt','١١٤.mp3']),new Map([[1,{}]]));
assert.deepEqual(Array.from(picked.tracks,entry=>entry[0]),[2,3,12,114]);
assert.equal(picked.tracks[0][1].name,'002.mp3');
assert.equal(picked.duplicates,3);
assert.equal(picked.ignored,5);
assert.equal(picked.size,168);
const complete=files(Array.from({length:114},(_,i)=>String(i+1).padStart(3,'0')+'.mp3'));
const repeated=plan([...complete,...complete],new Map());
assert.equal(repeated.tracks.length,114);
assert.equal(repeated.duplicates,114);
assert.equal(plan(complete,new Map(repeated.tracks)).tracks.length,0);
assert.doesNotMatch(ui+source,/\b(?:fetch|XMLHttpRequest|sendBeacon|WebSocket|cloudClient|localStorage)\b/);
console.log('Numbered MP3 import, repeated folders, saved tracks and local-only handling passed.');

// Scrolling updates immediately. Save on release and keep the range, visible
// speed and accessible value in step when the buttons reach either limit.
{
 const pref={speed:24},pace={},saved=[];
 const slider={setAttribute(key,value){this[key]=value},addEventListener(){}};
 const readingControls={insertAdjacentHTML(where,markup){
  assert.equal(where,'afterbegin');
  assert.match(markup,/id="scrollSpeed" min="6" max="102" step="1"/);
 }};
 const controls=ui.slice(ui.indexOf('function setScrollSpeed('),ui.indexOf('paths.headphones='));
 const set=vm.runInNewContext(controls+'\nmountScrollSpeed();setScrollSpeed',{
  readingControls,pref,t:en=>en,tool:()=>'',put:(key,value)=>saved.push([key,value.speed]),
  $:id=>({scrollSpeed:slider,pace})[id]
 });
 assert.equal(slider.value,'24');
 slider.valueAsNumber=37;
 slider.oninput();
 assert.equal(pref.speed,37);
 assert.equal(pace.textContent,'37 px/s');
 assert.equal(slider['aria-valuetext'],'37 pixels per second');
 assert.equal(saved.length,0);
 slider.onchange();
 assert.deepEqual(saved,[['prefs',37]]);
 set(101+6);
 assert.equal(slider.value,'102');
 assert.equal(pace.textContent,'102 px/s');
 set(7-6);
 assert.equal(slider.value,'6');
 assert.equal(pref.speed,6);
 console.log('Auto-scroll slider updates, saved speed and button limits passed.');
}

// Exercise the mini player with a long track and simulated native range events.
{
 const player={currentTime:49,duration:NaN,paused:false},times={},saved=[];
 const seek={setAttribute(key,value){this[key]=value}};
 const timeline=ui.slice(ui.indexOf(' function clock(sec)'),ui.indexOf(' function showDock()'));
 const handlers=ui.slice(ui.indexOf('  seek.oninput='),ui.indexOf("  dock.querySelector('.rc-control').onclick"));
 const paint=vm.runInNewContext('let preview=null;\n'+timeline+'\n'+handlers+'\n;paintTime',{
  player,times,seek,dock:{hidden:false},ready:true,loaded:1,t:en=>en,
  rememberTime:()=>saved.push(player.currentTime)
 });
 paint();
 assert.equal(seek.disabled,true);
 player.duration=3730.25;
 paint();
 assert.equal(seek.disabled,false);
 assert.equal(seek.max,'3730.25');
 assert.equal(times.textContent,'0:49 / 1:02:10');
 seek.valueAsNumber=3620.5;
 seek.oninput();
 player.currentTime++;
 paint();
 assert.equal(player.currentTime,50);
 assert.equal(seek['aria-valuetext'],'1:00:20 of 1:02:10');
 assert.deepEqual(saved,[]);
 seek.onchange();
 seek.onblur();
 assert.equal(player.currentTime,3620.5);
 assert.deepEqual(saved,[3620.5]);
 player.paused=true;
 seek.valueAsNumber=20;
 seek.oninput();
 seek.onpointercancel();
 seek.onchange();
 assert.equal(seek.value,'3620.5');
 assert.equal(saved.length,1);
 const press=key=>seek.onkeydown({key,stopPropagation(){},preventDefault(){}});
 press('ArrowRight');
 assert.equal(player.currentTime,3625.5);
 press('End');
 press('ArrowUp');
 assert.equal(player.currentTime,player.duration);
 press('Home');
 press('PageDown');
 assert.equal(player.currentTime,0);
 assert.equal(player.paused,true);
 console.log('Mini player time preview, seeking, cancellation and keyboard limits passed.');
}
