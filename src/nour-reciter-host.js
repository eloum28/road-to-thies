// Personal MP3s belong to this browser. Keep them independent of the book,
// sync records and versioned word recordings, including across app updates.
function nourReciterStore(counts){
 let closed=false,connection;
 const starter='Mohamad Fahiq';
 const clean=name=>typeof name==='string'?Array.from(name.trim().replace(/\s+/g,' ')).slice(0,60).join('').trim():'';
 const fold=name=>name.normalize('NFKC').toLowerCase();
 // r1 owns the original numeric keys. Later collections use their own
 // bounded key ranges, independent of the display name and default.
 const key=(id,s)=>id==='r1'?s:id+':'+String(s).padStart(3,'0');
 const range=id=>IDBKeyRange.bound(key(id,1),key(id,114));
 const trackStore=id=>id==='r1'?'tracks':'libraryTracks';
 const audioStore=id=>id==='r1'?'audio':'libraryAudio';
 function open(){
  if(connection)return connection;
  const pending=new Promise((resolve,reject)=>{
   const request=indexedDB.open('nour-reciter-v1',2);
   let blocked=false;
   request.onblocked=()=>{blocked=true;reject(Error('storage'))};
   request.onerror=()=>reject(request.error);
   request.onupgradeneeded=event=>{
    const db=request.result;
    if(!event.oldVersion){
     db.createObjectStore('tracks');
     db.createObjectStore('audio')
    }
    const catalog=db.createObjectStore('reciters');
    db.createObjectStore('libraryTracks');
    db.createObjectStore('libraryAudio');
    // Only read the optional v1 label. No copies, deletes or reimports of
    // existing recordings or listening positions are needed during upgrade.
    const legacy=request.transaction.objectStore('tracks').get(0);
    legacy.onsuccess=()=>{
     const label=clean(legacy.result);
     const other=label&&fold(label)!==fold(starter);
     const reciters=[{id:'r1',name:other?label:starter}];
     if(other)reciters.push({id:'r2',name:starter});
     catalog.put({reciters,defaultId:other?'r2':'r1'},'catalog')
    }
   };
   request.onsuccess=()=>{
    const db=request.result;
    if(closed||blocked){db.close();reject(Error('storage'));return}
    const reset=()=>{if(connection===pending)connection=null};
    db.onclose=reset;
    db.onversionchange=()=>{db.close();reset()};
    resolve(db)
   }
  });
  connection=pending;
  pending.catch(()=>{if(connection===pending)connection=null});
  return pending
 }
 const valid=s=>Number.isInteger(s)&&s>=1&&s<=114;
 const playable=b=>b instanceof Blob&&b.type==='audio/mpeg'&&b.size>0;
 const time=n=>Number.isFinite(n)&&n>=0&&n<=Number.MAX_SAFE_INTEGER;
 // Copy while the picker still has access. Slicing alone can keep a file
 // backed by its provider. Avoid one large ArrayBuffer for a long recitation.
 async function detach(blob){
  const step=4*1024*1024,parts=[];
  for(let at=0;at<blob.size;at+=step){
   if(closed)throw Error('storage');
   const bytes=await blob.slice(at,at+step).arrayBuffer();
   if(bytes.byteLength!==Math.min(step,blob.size-at))throw Error('storage');
   parts.push(new Blob([bytes]))
  }
  return new Blob(parts,{type:'audio/mpeg'})
 }
 async function handle(m){
  if(closed)throw Error('storage');
  if(m?.op!=='reciter')throw Error('invalid');
  const {action,s,v,seconds,blob,id}=m,name=clean(m.name);
  const trackAction=['save','load','position','mark','remove'].includes(action);
  if(!trackAction&&!['library','create','default','name','list'].includes(action)||
     (!['library','create'].includes(action)&&(typeof id!=='string'||!/^r[1-9]\d*$/.test(id)))||
     (trackAction&&!valid(s)&&!(action==='remove'&&s===0))||
     (action==='save'&&!playable(blob))||(action==='position'&&!time(seconds))||
     (action==='mark'&&(!Number.isInteger(v)||v<2||!Number.isInteger(counts?.[s-1])||v>counts[s-1]||
                        (seconds!==null&&(!time(seconds)||seconds===0))))||
     (['name','create'].includes(action)&&!name))throw Error('invalid');
  try{
   const copy=action==='save'?await detach(blob):null;
   if(closed)throw Error('storage');
   const db=await open();
   if(closed)throw Error('storage');
   return await new Promise((resolve,reject)=>{
    const withAudio=['save','load','remove'].includes(action);
    const mode=['library','list','load'].includes(action)?'readonly':'readwrite';
    const stores=['reciters'];
    if(action==='library')stores.push('tracks','libraryTracks');
    if(action==='list'||trackAction)stores.push(trackStore(id));
    if(withAudio)stores.push(audioStore(id));
    const tx=db.transaction(stores,mode),catalog=tx.objectStore('reciters');
    let result={},failure;
    tx.oncomplete=()=>resolve(result);
    tx.onabort=()=>reject(failure||tx.error);
    const abort=e=>{failure=e;tx.abort()};
    function read(request,apply){
     request.onsuccess=()=>{try{apply(request.result)}catch(e){abort(e)}}
    }
    read(catalog.get('catalog'),library=>{
     const {reciters}=library;
     if(action==='library'){
      result=library;
      for(const item of reciters){
       const tracks=tx.objectStore(trackStore(item.id));
       read(tracks.count(range(item.id)),n=>{item.count=n})
      }
      return
     }
     const item=reciters.find(r=>r.id===id);
     if(!item&&action!=='create')throw Error('missing');
     if(['create','name','default'].includes(action)){
      if(action==='default')library.defaultId=id;
      else{
       if(reciters.some(r=>(action==='create'||r!==item)&&fold(r.name)===fold(name)))throw Error('duplicate');
       if(action==='name')item.name=name;
       else{
        const next='r'+(reciters.length+1);
        reciters.push({id:next,name});
        result={id:next}
       }
      }
      catalog.put(library,'catalog');
      return
     }
     const tracks=tx.objectStore(trackStore(id)),audio=withAudio&&tx.objectStore(audioStore(id));
     const k=key(id,s);
     if(action==='list'){
      read(tracks.getAll(range(id)),rows=>{result={name:item.name,tracks:rows}})
     }else if(action==='remove'){
      const target=s===0?range(id):k;
      audio.delete(target);
      tracks.delete(target)
     }else{
      read(tracks.get(k),track=>{
       // Detect duplicate imports atomically, even from another tab.
       if(action==='save'){
        if(track)throw Error('duplicate');
        audio.put(copy,k);
        tracks.put({s,size:blob.size,seconds:0},k);
        return
       }
       if(!track)throw Error('missing');
       // Ayah 1 starts at zero. Check all other starts against the latest
       // track in this transaction, including changes made in other tabs.
       if(action==='mark'){
        const marks=track.marks||{};
        if(seconds===null)delete marks[v];
        else{
         for(const [n,start] of Object.entries(marks)){
          if(n<v&&start>=seconds||n>v&&start<=seconds)throw Error('invalid')
         }
         marks[v]=seconds
        }
        if(Object.keys(marks).length)track.marks=marks;
        else delete track.marks;
        tracks.put(track,k);
        result={marks}
       }
       else if(action==='position')tracks.put({...track,seconds},k);
       else read(audio.get(k),clip=>{
        if(!playable(clip)||clip.size!==track.size)throw Error('missing');
        result={s,blob:clip,seconds:time(track.seconds)?track.seconds:0};
        if(track.marks)result.marks=track.marks
       })
      })
     }
    })
   })
  }catch(e){
   if(e?.name==='QuotaExceededError')throw Error('space');
   throw Error(['missing','duplicate','invalid'].includes(e?.message)?e.message:'storage')
  }
 }
 function close(){
  closed=true;
  connection?.then(db=>db.close(),()=>{});
  connection=null
 }
 return {handle,close}
}
