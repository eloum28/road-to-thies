import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

// Transactional store double with a forced quota failure at commit time.
const source=readFileSync('src/nour-reciter-host.js','utf8');
let disk=new Map(),quota=false,denied=false,reads=0;
let versionOnDisk=0;
const IDBKeyRange={bound:(from,to)=>({from,to})};
const inRange=(k,r)=>typeof k===typeof r.from&&k>=r.from&&k<=r.to;
const indexedDB={open(name,version){
 assert.equal(name,'nour-reciter-v1');
 assert.equal(version,2);
 if(denied)throw Error('blocked by browser');
 const request={};
 queueMicrotask(()=>{
  request.result={
   close(){},
   createObjectStore(id){
    assert.ok(!disk.has(id));
    const store=new Map();
    disk.set(id,store);
    return {put:(data,key)=>store.set(key,structuredClone(data))}
   },
   transaction(names,mode){
    const snapshot=structuredClone(disk),queue=[];
    const tx={
     abort(){tx.aborted=true},
     objectStore(id){
      assert.ok(names.includes(id));
      const data=snapshot.get(id);
      function read(result){
       if(id==='audio'||id==='libraryAudio')reads++;
       const r={result:structuredClone(result)};
       queue.push(()=>r.onsuccess());
       return r
      }
      return {
       get:key=>read(data.get(key)),
       count:range=>read([...data.keys()].filter(k=>inRange(k,range)).length),
       getAll:range=>read([...data].filter(([k])=>inRange(k,range))
        .sort(([a],[b])=>a<b?-1:1).map(([,value])=>value)),
       put(value,key){data.set(key,value)},
       delete(key){
        if(typeof key!=='object')data.delete(key);
        else for(const k of data.keys())if(inRange(k,key))data.delete(k)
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
  if(versionOnDisk<version){
   const queue=[];
   request.transaction={objectStore(id){
    assert.equal(id,'tracks');
    return {get(key){
     assert.equal(key,0);
     const r={result:disk.get(id).get(key)};
     queue.push(()=>r.onsuccess());
     return r
    }}
   }};
   request.onupgradeneeded({oldVersion:versionOnDisk});
   for(const step of queue)step();
   versionOnDisk=version
  }
  request.onsuccess()
 });
 return request
}};
const make=vm.runInNewContext(source+'\n;nourReciterStore',{indexedDB,IDBKeyRange,Blob});
let client=make();
let id;
const send=async(action,s,data={})=>structuredClone(await client.handle({op:'reciter',id,action,s,...data}));
const library=()=>send('library');
const create=name=>send('create',null,{name});
const save=(s,blob)=>send('save',s,{blob});
const pos=(s,seconds)=>send('position',s,{seconds});
const list=()=>send('list');
const type='audio/mpeg';
const bytes=new Uint8Array(4*1024*1024+11);
bytes[0]=21;bytes[bytes.length-1]=67;
const input=new File([bytes],'fixture.mp3',{type});
const another=new Blob(['fixture'],{type});
denied=true;
await assert.rejects(library(),/^Error: storage$/);
denied=false;
const starter='Mohamad Fahiq';
id=(await library()).defaultId;
assert.deepEqual(await library(),{reciters:[{id,name:starter,count:0}],defaultId:id});
assert.deepEqual(await list(),{name:starter,tracks:[]});
for(const bad of [undefined,'',null,1,'r1:1','r001',{}]){
 await assert.rejects(send('remove',0,{id:bad}),/invalid/);
}
for(const bad of ['','  ',null,{}])await assert.rejects(create(bad),/invalid/);
await assert.rejects(create('  MOHAMAD   fahiq '),/duplicate/);
await assert.rejects(send('default',null,{id:'r999'}),/missing/);
await assert.rejects(send('remove',0,{id:'r999'}),/missing/);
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
await assert.rejects(save(1,another),/duplicate/);
quota=true;
await assert.rejects(save(2,another),/space/);
await assert.rejects(create('space test'),/space/);
quota=false;
assert.equal((await library()).reciters.length,1);
assert.equal((await send('load',1)).blob.size,input.size);
assert.equal((await send('load',1)).seconds,7.5);
assert.equal((await list()).tracks.length,2);
const first=id;
const second=(await create('Second')).id;
assert.notEqual(second,first);
assert.equal((await library()).defaultId,first);
id=second;
await save(1,another);
await pos(1,12.25);
await save(110,another);
await save(2,another);
assert.deepEqual((await list()).tracks.map(r=>r.s),[1,2,110]);
await assert.rejects(send('name',null,{name}),/duplicate/);
await send('name',null,{name:'Second renamed'});
await send('default');
client.close();
client=make();
assert.deepEqual(await library(),{defaultId:second,reciters:[
 {id:first,name,count:2},{id:second,name:'Second renamed',count:3}
]});
assert.equal((await send('load',1)).seconds,12.25);
assert.equal((await send('load',1)).blob.size,another.size);

// Markers are local to a reciter and surah. Editing one start must not
// replace other starts or the playback position, even across sessions.
{
 const counts=[7,286,200];
 const mark=(v,seconds,s=1)=>send('mark',s,{v,seconds});
 await assert.rejects(mark(2,8),/invalid/); // No verse counts supplied yet.
 client.close();
 client=make(counts);
 const before=reads;
 await assert.rejects(mark(2,8,3),/missing/);
 for(const v of [0,1,8,'2',2.5,undefined,null])await assert.rejects(mark(v,8),/invalid/);
 for(const seconds of [0,-1,NaN,Infinity,'8',undefined])await assert.rejects(mark(2,seconds),/invalid/);
 assert.deepEqual(await mark(7,30),{marks:{7:30}});
 await mark(2,5.25);
 await mark(4,13);
 for(const [v,seconds] of [[3,4],[3,5.25],[4,5.25],[4,30],[6,31],[7,12]]){
  await assert.rejects(mark(v,seconds),/invalid/);
 }
 const expected={2:5.25,4:15.5,7:30};
 assert.deepEqual(await mark(4,15.5),{marks:expected});
 quota=true;
 await assert.rejects(mark(2,null),/space/);
 quota=false;
 await pos(1,14);
 client.close();
 client=make(counts);
 const rows=(await list()).tracks;
 assert.deepEqual(rows[0],{s:1,size:another.size,seconds:14,marks:expected});
 assert.equal('marks' in rows[1],false);
 assert.equal(reads,before);
 assert.deepEqual((await send('load',1)).marks,expected);
 assert.equal('marks' in await send('load',1,{id:first}),false);
 await send('mark',1,{id:first,v:2,seconds:3});
 assert.deepEqual((await send('load',1,{id:first})).marks,{2:3});
 assert.deepEqual(await mark(4,null),{marks:{2:5.25,7:30}});
 await mark(2,null);
 assert.deepEqual(await mark(7,null),{marks:{}});
 assert.equal('marks' in await send('load',1),false);
 assert.deepEqual((await list()).tracks[0],{s:1,size:another.size,seconds:14});
 console.log('Local ayah markers, ordering, isolation, rollback and removal passed.');
}
const third=(await create('Third')).id;
await send('save',1,{id:third,blob:input});
// A second tab may change the startup default while the original tab still
// has a pending position update for an entirely different recording.
const otherTab=make();
await otherTab.handle({op:'reciter',action:'default',id:third});
await pos(1,17.5);
assert.equal((await library()).defaultId,third);
assert.equal((await send('load',1,{id:third})).seconds,0);
await assert.rejects(otherTab.handle({op:'reciter',action:'save',id:second,s:1,blob:input}),/duplicate/);
otherTab.close();
id=first;
assert.equal((await send('load',1)).seconds,7.5);
await send('remove',1);
await assert.rejects(pos(1,5),/missing/);
assert.deepEqual((await list()).tracks,[{s:114,size:another.size,seconds:0}]);
await send('remove',0);
assert.equal(disk.get('audio').size,0);
assert.deepEqual(await list(),{name,tracks:[]});
id=second;
assert.equal((await send('load',1)).seconds,17.5);
await send('remove',0);
assert.equal((await list()).tracks.length,0);
assert.equal((await send('load',1,{id:third})).blob.size,input.size);
assert.deepEqual((await library()).reciters.map(r=>r.count),[0,0,1]);
client.close();
console.log('Reciter library validation, independent MP3s, resume, quota rollback and scoped removal passed.');

// A v1 upgrade should touch just the old display label. Keep every original
// media handle and numeric track, even when the default is a new profile.
for(const legacy of [undefined,'',starter,' MOHAMAD  Fahiq ','Another reader']){
 const other=legacy==='Another reader';
 const tracks=new Map([[3,{s:3,size:another.size,seconds:9.75}]]),audio=new Map([[3,another]]);
 if(legacy!==undefined)tracks.set(0,legacy);
 disk=new Map([['tracks',tracks],['audio',audio]]);
 versionOnDisk=1;
 reads=0;
 client=make();
 const info=await library();
 assert.equal(info.reciters.length,other?2:1);
 assert.equal(info.reciters.find(r=>r.id===info.defaultId).name,starter);
 const prior=info.reciters.find(r=>r.count===1);
 id=prior.id;
 assert.equal(prior.name,other?legacy:starter);
 assert.equal(id===info.defaultId,!other);
 assert.equal((await list()).tracks[0].seconds,9.75);
 assert.equal(reads,0);
 assert.equal(disk.get('audio'),audio);
 assert.equal(disk.get('tracks'),tracks);
 assert.equal(audio.get(3),another);
 const original=await send('load',3);
 assert.equal(original.seconds,9.75);
 assert.equal(await original.blob.text(),'fixture');
 if(other)await assert.rejects(send('load',3,{id:info.defaultId}),/missing/);
 client.close();
}
console.log('Legacy MP3s and positions retained in place with named and unnamed collections.');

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
