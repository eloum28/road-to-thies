// The HTTPS reader and the downloaded file each own their own audio store.
// This port accepts word requests and local reciter operations. No URLs,
// account details or reading state cross the audio port.
function nourAudioHub(channel){
 const index=nourRecordingIndex,source=nourAudioSource(index);
 const group=160,chapters=index.surahs.map(([start,end,counts,from,to],i)=>{
  const s=i+1,prefix=s+'/',extras=Object.keys(index.extra).filter(id=>+id.slice(0,3)===s);
  const n=counts.reduce((a,b)=>a+b,0)-(s===1?4:0);
  const keys=[prefix+'index',...extras.map(id=>prefix+id)];
  for(let j=0;j<n;j+=group)keys.push(prefix+j);
  const size=end-start+to-from+extras.reduce((a,id)=>a+index.extra[id][0],0);
  return {s,prefix,keys,extras,size,counts}
 });
 const pad=n=>String(n).padStart(3,'0');
 const code=(s,v,w)=>[s,v,w].map(pad).join('_');
 let database,closed=false,playing,job,known=new Set(),canSave=true,seq=0;
 let recentDirectory,reciterStore,verseStore;
 const counts=chapters.map(ch=>ch.counts.length);
 const send=(message,files=[])=>{if(!closed)channel.postMessage(message,files)};
 const stopped=()=>{throw Error('stopped')};
 function guard(signal){if(closed||signal.aborted)stopped()}
 function open(){
  if(!database)database=new Promise((resolve,reject)=>{
   const request=indexedDB.open('nour-qh-'+index.revision,1);
   request.onupgradeneeded=()=>request.result.createObjectStore('audio');
   request.onerror=()=>reject(request.error);
   request.onsuccess=()=>{
    const db=request.result;
    db.onversionchange=()=>{db.close();database=null};
    if(closed)db.close();
    resolve(db)
   }
  });
  return database
 }
 async function storage(method,key,data){
  try{
   const db=await open();
   return await new Promise((resolve,reject)=>{
    const tx=db.transaction('audio',method==='get'||method==='getAllKeys'?'readonly':'readwrite');
    const store=tx.objectStore('audio');
    let request;
    if(method==='put')request=store.put(data,key);
    else if(method==='delete')request=store.delete(IDBKeyRange.bound(key,key+'\uffff'));
    else request=store[method](...(key===undefined?[]:[key]));
    tx.oncomplete=()=>resolve(request.result);
    tx.onabort=()=>reject(tx.error||request.error);
   })
  }catch(error){
   if(error?.name==='QuotaExceededError')throw Error('space');
   throw Error('storage')
  }
 }
 async function refresh(){
  const token=++seq;
  try{
   const keys=await storage('getAllKeys');
   if(seq===token){known=new Set(keys);canSave=true}
  }catch{if(seq===token)canSave=false}
 }
 function report(info=''){
  const saved=[],partial=[];
  for(const ch of chapters){
   if(ch.keys.every(key=>known.has(key)))saved.push(ch.s);
   else if(ch.keys.some(key=>known.has(key)))partial.push(ch.s)
  }
  send({kind:'state',saved,partial,canSave,sizes:chapters.map(c=>c.size),info,
    job:job&&{scope:job.scope,s:job.s,done:job.done,total:job.total}})
 }
 async function get(key){
  if(!canSave)return;
  try{return await storage('get',key)}catch{return undefined}
 }
 async function download(load,signal){
  guard(signal);
  if(navigator.onLine===false)throw Error('offline');
  try{return await load()}catch(error){
   guard(signal);
   if(navigator.onLine===false)throw Error('offline');
   if(error.message!=='network')throw error;
   // A connection can be briefly interrupted on mobile.
   await new Promise(resolve=>setTimeout(resolve,600));guard(signal);
   return load()
  }
 }
 async function directory(ch,signal,save){
  if(!save&&recentDirectory?.s===ch.s)return recentDirectory.rows;
  const key=ch.prefix+'index';
  let buffer=await get(key),rows;
  if(buffer){
   try{rows=await source.parse(ch.s,buffer)}catch{buffer=null}
  }
  if(!buffer){
   buffer=await download(()=>source.directory(ch.s,signal),signal);
   rows=await source.parse(ch.s,buffer);
   if(save){guard(signal);await storage('put',key,buffer);known.add(key)}
  }
  guard(signal);recentDirectory={s:ch.s,rows};return rows
 }
 async function clip(ch,v,w,signal){
  const id=code(ch.s,v,w);
  if(Object.hasOwn(index.extra,id)){
   const bytes=await get(ch.prefix+id);
   if(bytes)return source.verify(id,bytes);
   return download(()=>source.extra(id,signal),signal)
  }
  const rows=await directory(ch,signal,false);
  const pos=ch.counts.slice(0,v-1).reduce((a,b)=>a+b,0)+w-1-(ch.s===1?4:0);
  const record=rows[pos],start=pos-pos%group;
  if(record?.id!==id)throw Error('integrity');
  const data=await get(ch.prefix+start);
  guard(signal);
  const offset=record.start-rows[start].start;
  const bytes=data?data.slice(offset,offset+record.end-record.start):
   await download(()=>source.range(record.start,record.end,signal),signal);
  return source.unpack(record,bytes)
 }
 async function saveChapter(ch,signal){
  const rows=await directory(ch,signal,true);
  for(const id of ch.extras){
   guard(signal);
   const key=ch.prefix+id;
   if(known.has(key))continue;
   const data=await download(()=>source.extra(id,signal),signal);
   guard(signal);await storage('put',key,data);known.add(key)
  }
  // Store verified groups. Even the longest chapter fits in a small working
  // buffer and an interrupted download resumes with the first missing group.
  for(let i=0;i<rows.length;i+=group){
   guard(signal);
   const key=ch.prefix+i;
   if(known.has(key))continue;
   const part=rows.slice(i,i+group),from=part[0].start,to=part.at(-1).end;
   const data=await download(()=>source.range(from,to,signal),signal);
   for(let j=0;j<part.length;j+=8){
    guard(signal);
    await Promise.all(part.slice(j,j+8).map(r=>source.unpack(r,data.slice(r.start-from,r.end-from))))
   }
   guard(signal);await storage('put',key,data);known.add(key);
   job.done++;report()
  }
 }
 async function save(scope){
  if(job)return;
  const ctl=new AbortController(),target=scope?[chapters[scope-1]]:chapters;
  const batches=target.flatMap(ch=>ch.keys.slice(1+ch.extras.length));
  job={ctl,scope,s:target[0].s,total:batches.length,done:0};
  let info;
  try{
   await refresh();guard(ctl.signal);
   if(!canSave)throw Error('storage');
   job.done=batches.filter(k=>known.has(k)).length;
   for(const ch of target){
    guard(ctl.signal);
    if(ch.keys.every(k=>known.has(k)))continue;
    job.s=ch.s;report();
    await saveChapter(ch,ctl.signal)
   }
   info='complete'
  }catch(e){info=ctl.signal.aborted?'paused':e.message}
  finally{
   if(!closed){
    await refresh();
    if(info==='complete'&&target.some(ch=>ch.keys.some(k=>!known.has(k))))info='storage';
    job=null;report(info)
   }
  }
 }
 function stop(){playing?.abort();playing=null}
 async function handle({data:m}){
  if(closed||!m)return;
  if(m.op==='reciter'&&Number.isSafeInteger(m.ticket)){
   const reply={kind:'reciter',ticket:m.ticket};
   try{
    const handler=m.action==='verse'?(verseStore??=nourVerseStore(counts)):(reciterStore??=nourReciterStore(counts));
    const result=await handler.handle(m);
    send({...reply,result})
   }catch(e){
    const error=['invalid','space','missing','duplicate','network','offline','stopped'].includes(e?.message)?e.message:'storage';
    send({...reply,error})
   }
   return
  }
  if(m.op==='status'){await refresh();report();return}
  if(m.op==='stop'){stop();return}
  if(m.op==='pause'){job?.ctl.abort();return}
  if(!Number.isInteger(m.s)||m.s<0||m.s>114)return;
  const ch=chapters[m.s-1];
  if(m.op==='save'){await save(m.s);return}
  if(m.op==='remove'&&!job){
   stop();
   if(ch)await storage('delete',ch.prefix);
   else await storage('clear');
   recentDirectory=null;await refresh();report('removed');return
  }
  if(m.op!=='play'||!ch||!Number.isInteger(m.v)||!Number.isInteger(m.w)||
     !Number.isSafeInteger(m.id)||m.v<1||m.v>ch.counts.length||m.w<1||m.w>ch.counts[m.v-1])return;
  stop();
  const ctl=playing=new AbortController();
  try{
   const bytes=await clip(ch,m.v,m.w,ctl.signal);
   guard(ctl.signal);send({kind:'clip',id:m.id,bytes},[bytes])
  }catch(error){
   if(!ctl.signal.aborted)send({kind:'clip',id:m.id,error:error.message})
  }finally{if(playing===ctl)playing=null}
 }
 channel.onmessage=e=>{handle(e).catch(()=>report('storage'))};
 return ()=>{
  closed=true;verseStore?.close();reciterStore?.close();stop();job?.ctl.abort();channel.close();database?.then(db=>db.close(),()=>{})
 }
}
