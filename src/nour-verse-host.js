// The reader sends a voice ID and verse number. Only this host constructs
// URLs from the built-in catalogue. Imported MP3s never enter this store.
function nourVerseStore(counts){
 const active=new Set();
 const full=provider=>['radio','archive','full'].includes(provider);
 const catalogue=new Map(nourVoices.map(row=>[row[0],row]));
 const key=(id,s,v)=>id==='husary'?s*1000+v:id+':'+pad(s)+pad(v);
 const rangeFor=(id,s)=>IDBKeyRange.bound(key(id,s,1),key(id,s,counts[s-1]));
 const pad=n=>String(n).padStart(3,'0');
 const sources={every:'EveryAyah.com',enc:'QuranEnc.com',clip:'MP3Quran.net',
  translation:'MP3Quran.net',opus:'Mualim.app',duo:'EveryAyah.com',
  radio:'QuranicAudio.com',archive:'Archive.org',full:'MP3Quran.net'};
 function address([,,,source,folder],s,v){
  const a=pad(s),b=pad(v);
  switch(source){
   case 'full':return 'https://cdn.mp3quran.net/translation/'+folder+'/'+a+'.mp3';
   case 'radio':return 'https://download.quranicaudio.com/quran/mahmood_khaleel_al-husaree_iza3a/'+a+'.mp3';
   case 'archive':{
    if(folder==='asmari')return 'https://ia600803.us.archive.org/17/items/Mukhtasar_fi_Tafsir/'+a+'.mp3';
    const base=folder==='italian'?
     'https://ia601005.us.archive.org/1/items/il-nobile-corano-e-la-traduzione-dei-suoi-significati-in-SOLO-lingua-italiana-audio-mp3-cd/':
     'https://ia600409.us.archive.org/34/items/terjemahan-quran-30-juz-indonesia/';
    return base+encodeURIComponent(nourAudioFiles[folder][s-1])
   }
   case 'every':return 'https://everyayah.com/data/'+folder+'/'+a+b+'.mp3';
   case 'enc':return 'https://d.quranenc.com/data/audio/'+folder+'/'+a+b+'.mp3';
   case 'translation':return 'https://cdn.mp3quran.net/translation/'+folder+'/'+a+'/'+a+'-'+b+'.mp3';
   case 'opus':return 'https://cdn.mualim.app/'+folder+'/'+a+'/'+a+b+'.opus';
   case 'clip':return 'https://api.mp3quran.net/v4/recitations/'+folder+'/surahs/'+s+'/clip?ayah='+v;
   default:throw Error('invalid')
  }
 }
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
    const table=tx.objectStore('verses');
    if(method==='getChapter'){
     // One transaction, and only the keys for the selected surah.
     const rows=nourVoices.filter(r=>r[3]!=='duo').map(([id])=>[id,table.getAllKeys(rangeFor(id,key))]);
     tx.oncomplete=()=>resolve(Object.fromEntries(rows.map(([id,r])=>[id,r.result.map(k=>typeof k==='number'?k%1000:+k.slice(-3))])))
    }else{
     const r=blob?table.put(blob,key):table[method](key);
     tx.oncomplete=()=>resolve(r.result)
    }
    tx.onabort=()=>reject(tx.error)
   })
  }catch(e){
   if(closed||signal?.aborted)throw Error('stopped');
   throw Error(e?.name==='QuotaExceededError'?'space':'storage')
  }
 }
 async function fetchVerse(row,s,v,ctl){
  const whole=full(row[3]),limit=(whole?320:16)*1024*1024;
  const timer=setTimeout(()=>ctl.abort(),whole?300000:60000);
  try{
   const url=address(row,s,v),clip=row[3]==='clip',opus=row[3]==='opus';
   let r;
   for(let attempt=0;attempt<5;attempt++){
    const {signal}=ctl;
    r=await fetch(url,{signal,credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store',redirect:clip?'follow':'error'});
    if(!clip||![202,503].includes(r.status)||attempt===4)break;
    // MP3Quran may need a moment to prepare a verse the first time.
    await r.body?.cancel();
    await new Promise((resolve,reject)=>{
     if(signal.aborted){reject();return}
     const delay=setTimeout(resolve,5000);
     signal.addEventListener('abort',()=>{clearTimeout(delay);reject()},{once:true})
    })
   }
   if(r.redirected&&!(clip&&r.url.startsWith('https://cdn.mp3quran.net/clips/')))throw Error();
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
   const blob=new Blob(parts,{type:opus?'audio/ogg':'audio/mpeg'});
   const [a,b,c,d]=new Uint8Array(await blob.slice(0,4).arrayBuffer());
   if(!(opus?a===79&&b===103&&c===103&&d===83:a===73&&b===68&&c===51||a===255&&(b&224)===224))throw Error();
   return blob
  }catch{
   ctl.abort();
   throw Error(navigator.onLine===false?'offline':'network')
  }finally{clearTimeout(timer)}
 }
 let sample;
 function cancel(){
  for(const ctl of active)ctl.abort();
  active.clear()
 }
 async function handle(m){
  if(closed)throw Error('stopped');
  if(m?.op!=='reciter'||m.action!=='verse')throw Error('invalid');
  const {s,v,task,online,save,voice='husary'}=m;
  if(task==='cancel'){cancel();return {}}
  if(task==='stopPreview'){
   if(sample){sample.abort();active.delete(sample);sample=null}
   return {}
  }
  if(task==='catalog'){
   const preferred=await store('get',0).catch(()=>null);
   return {preferred:catalogue.has(preferred)?preferred:null,
    voices:nourVoices.map(([id,name,group,provider])=>({id,name,group,source:sources[provider],full:full(provider)}))}
  }
  if(task==='prefer'){
   if(voice===null)await store('delete',IDBKeyRange.bound(0,0));
   else if(catalogue.has(voice))await store('put',0,voice);
   else throw Error('invalid');
   return {}
  }
  const row=catalogue.get(voice);
  if(!row||row[3]==='duo')throw Error('invalid');
  if(!Number.isInteger(s)||s<1||s>114||!counts[s-1])throw Error('invalid');
  // Keep the original numeric Husary keys. Use stable per-voice prefixes
  // for everything else so updates never reassign or erase saved audio.
  if(task==='available')return store('getChapter',s);
  const count=full(row[3])?1:counts[s-1],base=s*1000;
  if(task==='clear'||task==='check'){
   const range=rangeFor(voice,s);
   if(task==='clear'){cancel();await store('delete',range);return {}}
   return {saved:(await store('getAllKeys',range)).map(k=>typeof k==='number'?k-base:+k.slice(-3))}
  }
  if(task!=='load'||!Number.isInteger(v)||v<1||v>count||
     [online,save].some(x=>x!==undefined&&typeof x!=='boolean'))throw Error('invalid');
  const at=key(voice,s,v),ctl=new AbortController();
  if(m.preview===true)sample=ctl;
  active.add(ctl);
  try{
   const cached=await store('get',at,null,ctl.signal).catch(e=>{
    if(save===true||online!==true)throw e
   });
   if(!active.has(ctl))throw Error('stopped');
   if(cached instanceof Blob&&['audio/mpeg','audio/ogg'].includes(cached.type)&&cached.size)return {blob:cached};
   if(online!==true&&save!==true)throw Error('missing');
   if(navigator.onLine===false)throw Error('offline');
   const blob=await fetchVerse(row,s,v,ctl);
   if(save===true)await store('put',at,blob,ctl.signal);
   return {blob}
  }finally{
   if(ctl===sample)sample=null;
   if(!active.delete(ctl))throw Error('stopped')
  }
 }
 function close(){
  closed=true;cancel();connection?.then(db=>db.close(),()=>{})
 }
 return {handle,close}
}
