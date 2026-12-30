// Personal MP3s belong to this browser. Keep them independent of the book,
// sync records and versioned word recordings, including across app updates.
function nourReciterStore(){
 let closed=false,connection;
 function open(){
  if(connection)return connection;
  const pending=new Promise((resolve,reject)=>{
   const request=indexedDB.open('nour-reciter-v1',1);
   let blocked=false;
   request.onblocked=()=>{blocked=true;reject(Error('storage'))};
   request.onerror=()=>reject(request.error);
   request.onupgradeneeded=()=>{
    request.result.createObjectStore('tracks');
    request.result.createObjectStore('audio')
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
  const {action,s,seconds,blob,name}=m;
  if(!['list','save','load','position','remove','name'].includes(action)||
     (action!=='list'&&action!=='name'&&!valid(s)&&!(action==='remove'&&s===0))||
     (action==='save'&&!playable(blob))||(action==='position'&&!time(seconds))||
     (action==='name'&&typeof name!=='string'))throw Error('invalid');
  try{
   const copy=action==='save'?await detach(blob):null;
   if(closed)throw Error('storage');
   const db=await open();
   if(closed)throw Error('storage');
   return await new Promise((resolve,reject)=>{
    const withAudio=['save','load','remove'].includes(action);
    const mode=action==='list'||action==='load'?'readonly':'readwrite';
    const tx=db.transaction(withAudio?['tracks','audio']:['tracks'],mode);
    const tracks=tx.objectStore('tracks'),audio=withAudio&&tx.objectStore('audio');
    let result={},failure;
    tx.oncomplete=()=>resolve(result);
    tx.onabort=()=>reject(failure||tx.error);
    const abort=e=>{failure=e;tx.abort()};
    function read(request,apply){
     request.onsuccess=()=>{try{apply(request.result)}catch(e){abort(e)}}
    }
    try{
     // Key zero holds the optional display name. Numeric surah keys are
     // ordered and can be listed or updated without reading a single MP3.
     if(action==='name'){
      tracks.put(Array.from(name.trim()).slice(0,60).join(''),0)
     }else if(action==='list'){
      read(tracks.getAll(),rows=>{
       result={name:typeof rows[0]==='string'?rows.shift():'',tracks:rows}
      })
     }else if(action==='save'){
      audio.put(copy,s);
      tracks.put({s,size:blob.size,seconds:0},s)
     }else if(action==='remove'){
      if(s===0){
       audio.clear();
       tracks.delete(IDBKeyRange.lowerBound(1))
      }else{audio.delete(s);tracks.delete(s)}
     }else{
      read(tracks.get(s),track=>{
       if(!track)throw Error('missing');
       if(action==='position')tracks.put({s,size:track.size,seconds},s);
       else read(audio.get(s),clip=>{
        if(!playable(clip)||clip.size!==track.size)throw Error('missing');
        result={s,blob:clip,seconds:time(track.seconds)?track.seconds:0}
       })
      })
     }
    }catch(e){abort(e)}
   })
  }catch(e){
   if(e?.name==='QuotaExceededError')throw Error('space');
   throw Error(e?.message==='missing'?'missing':'storage')
  }
 }
 function close(){
  closed=true;
  connection?.then(db=>db.close(),()=>{});
  connection=null
 }
 return {handle,close}
}
