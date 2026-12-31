// A separate cache for Husary. Neither names nor URLs come from the frame.
function nourVerseStore(counts){
 const active=new Set(),limit=16*1024*1024;
 let connection,closed=false;
 function open(){
  if(connection)return connection;
  const p=new Promise((resolve,reject)=>{
   const r=indexedDB.open('nour-husary-128-v1',1);
   let blocked=false;
   r.onblocked=()=>{blocked=true;reject()};
   r.onerror=()=>reject(r.error);
   r.onupgradeneeded=()=>r.result.createObjectStore('verses');
   r.onsuccess=()=>{
    const db=r.result;
    if(closed||blocked){db.close();reject();return}
    const reset=()=>{if(connection===p)connection=null};
    db.onclose=reset;db.onversionchange=()=>{db.close();reset()};
    resolve(db)
   }
  });
  connection=p;
  p.catch(()=>{if(connection===p)connection=null});
  return p
 }
 async function store(method,key,blob,signal){
  try{
   const db=await open();
   if(closed||signal?.aborted)throw Error();
   return await new Promise((resolve,reject)=>{
    const tx=db.transaction('verses',method.startsWith('get')?'readonly':'readwrite');
    const table=tx.objectStore('verses'),r=blob?table.put(blob,key):table[method](key);
    tx.oncomplete=()=>resolve(r.result);
    tx.onabort=()=>reject(tx.error||r.error)
   })
  }catch(e){
   if(closed||signal?.aborted)throw Error('stopped');
   throw Error(e?.name==='QuotaExceededError'?'space':'storage')
  }
 }
 async function fetchVerse(key,ctl){
  const timer=setTimeout(()=>ctl.abort(),60000);
  try{
   const url='https://everyayah.com/data/Husary_128kbps/'+String(key).padStart(6,'0')+'.mp3';
   const r=await fetch(url,{signal:ctl.signal,credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store',redirect:'error'});
   const length=Number(r.headers.get('content-length'));
   if(r.status!==200||length>limit)throw Error();
   const reader=r.body.getReader(),parts=[];
   let size=0;
   for(;;){
    const {done,value}=await reader.read();
    if(done)break;
    size+=value.byteLength;
    if(size>limit)throw Error();
    parts.push(value)
   }
   if(size<512||length&&size!==length)throw Error();
   const blob=new Blob(parts,{type:'audio/mpeg'});
   const [a,b,c]=new Uint8Array(await blob.slice(0,3).arrayBuffer());
   if(!(a===73&&b===68&&c===51||a===255&&(b&224)===224))throw Error();
   return blob
  }catch{
   ctl.abort();
   throw Error(navigator.onLine===false?'offline':'network')
  }finally{clearTimeout(timer)}
 }
 function cancel(){
  for(const ctl of active)ctl.abort();
  active.clear()
 }
 async function handle(m){
  if(closed)throw Error('stopped');
  if(m?.op!=='reciter'||m.action!=='verse')throw Error('invalid');
  const {s,v,task,online,save}=m;
  if(task==='cancel'){cancel();return {}}
  if(!Number.isInteger(s)||s<1||s>114||!counts[s-1])throw Error('invalid');
  const count=counts[s-1],base=s*1000;
  if(task==='clear'||task==='check'){
   const range=IDBKeyRange.bound(base+1,base+count);
   if(task==='clear'){cancel();await store('delete',range);return {}}
   return {saved:(await store('getAllKeys',range)).map(k=>k-base)}
  }
  if(task!=='load'||!Number.isInteger(v)||v<1||v>count||
     [online,save].some(x=>x!==undefined&&typeof x!=='boolean'))throw Error('invalid');
  const key=base+v,ctl=new AbortController();
  active.add(ctl);
  try{
   const cached=await store('get',key,null,ctl.signal).catch(e=>{
    if(save===true||online!==true)throw e
   });
   if(!active.has(ctl))throw Error('stopped');
   if(cached instanceof Blob&&cached.type==='audio/mpeg'&&cached.size)return {blob:cached};
   if(online!==true&&save!==true)throw Error('missing');
   if(navigator.onLine===false)throw Error('offline');
   const blob=await fetchVerse(key,ctl);
   if(save===true)await store('put',key,blob,ctl.signal);
   return {blob}
  }finally{
   if(!active.delete(ctl))throw Error('stopped')
  }
 }
 function close(){
  closed=true;cancel();connection?.then(db=>db.close(),()=>{})
 }
 return {handle,close}
}
