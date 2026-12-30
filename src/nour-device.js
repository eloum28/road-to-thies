// A device opts in separately from the locked Notebook. Store the large edition
// apart from the small reading record. Neither requires a TM Home session.
const NourDevice=(()=>{
 const database='nour-offline-v1',bucket='reader';
 const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 const changed=()=>Error('The offline reader has changed. Reopen Nour.');
 const pending=()=>Error('Sync your saved reading before removing the offline copy.');

 // Synchronous callbacks keep the entire read/merge/write in one transaction,
 // including when two windows or a background worker update the same record.
 function transaction(mode,key,apply){
  return new Promise((resolve,reject)=>{
   const request=indexedDB.open(database,1);
   let blocked=false;
   request.onblocked=()=>{blocked=true;reject(Error('Close other copies of Nour and retry.'))};
   request.onerror=()=>reject(request.error);
   request.onupgradeneeded=()=>request.result.createObjectStore(bucket);
   request.onsuccess=()=>{
    const db=request.result;
    if(blocked){db.close();return}
    let tx,result,failed;
    try{
     tx=db.transaction(bucket,mode);
     tx.onabort=()=>{db.close();reject(failed||tx.error||Error('Could not save Nour on this device.'))};
     tx.oncomplete=()=>{db.close();resolve(result)};
     const store=tx.objectStore(bucket),read=store.get(key);
     read.onsuccess=()=>{
      try{result=apply(read.result,store)}
      catch(error){failed=error;tx.abort()}
     };
    }catch(error){db.close();reject(error)}
   };
  });
 }
 const load=()=>transaction('readonly','state',r=>r);
 const update=fn=>transaction('readwrite','state',fn);
 const book=()=>transaction('readonly','edition',bytes=>bytes||null);
 function view(r){
  if(!r)return null;
  const {owner,reading,prefs,pending,revoked,lastSync,edition}=r;
  return {owner,reading,prefs,pending,revoked,lastSync,edition};
 }
 function save(store,state){
  store.put(state,'state');
  return view(state);
 }
 async function install({owner,token,reading,prefs,edition,bytes}){
  if(!owner||typeof owner!=='string'||!edition||typeof edition!=='string'||
     !(bytes instanceof Uint8Array)||!bytes.length)throw Error('Incomplete offline reader.');
  const fresh=NourSync.checked(reading),settings=NourSync.preferences(prefs);
  return update((r,store)=>{
   if(r&&r.owner!==owner)throw Error('Remove the current offline copy before linking another account.');
   if(r&&!r.revoked){
    if(token&&r.token!==token)throw changed();
    token=r.token;
   }
   if(typeof token!=='string'||!/^[a-f0-9]{64}$/.test(token)||r?.revoked&&token===r.token)
    throw Error('Link this device again in Notebook.');
   const next=r?NourSync.merge(NourSync.checked(r.reading),fresh):fresh;
   store.put(bytes,'edition');
   return save(store,{owner,token,edition,reading:next,prefs:{...r?.prefs,...settings},
    revoked:false,lastSync:r?.lastSync||0,pending:!r||r.revoked||r.pending||!same(next,r.reading)});
  });
 }
 async function edit(owner,reading,prefs=null,linkedOnly=false){
  const incoming=reading==null?null:NourSync.checked(reading);
  const settings=NourSync.preferences(prefs);
  return update((r,store)=>{
   if(!r||r.owner!==owner)throw changed();
   // A disconnected copy remains editable within the standalone reader only.
   if(linkedOnly&&r.revoked)return view(r);
   const previous=NourSync.checked(r.reading);
   const next=incoming?NourSync.merge(previous,incoming):previous;
   const merged={...r.prefs,...settings},dirty=!same(previous,next);
   if(!dirty&&same(merged,r.prefs))return view(r);
   return save(store,{...r,reading:next,prefs:merged,pending:r.pending||dirty});
  });
 }
 async function rpc(config,name,body){
  const url=new URL(config.url);
  if(url.protocol!=='https:'||!config.publishableKey)throw Error('Invalid Nour sync settings.');
  const response=await fetch(url.origin+'/rest/v1/rpc/'+name,{
   method:'POST',credentials:'omit',cache:'no-store',redirect:'error',
   headers:{apikey:config.publishableKey,'Content-Type':'application/json'},
   body:JSON.stringify(body),signal:AbortSignal.timeout(20000)
  });
  const data=await response.json();
  if(!response.ok){
   if(data?.code==='42501')return null;
   throw Error('Nour could not sync. Your reading is saved on this device.');
  }
  if(data==null)throw Error('Incomplete Nour sync response.');
  return data;
 }
 async function sync(config){
  const sent=await load();
  if(!sent||sent.revoked)return view(sent);
  const reply=await rpc(config,'nour_device_sync',{p_token:sent.token,p_reading:NourSync.checked(sent.reading)});
  const remote=reply===null?null:NourSync.checked(reply);
  return update((r,store)=>{
   // A late response must never recreate a forgotten device or update its replacement.
   if(!r||r.owner!==sent.owner||r.token!==sent.token)return null;
   if(r.revoked)return view(r);
   if(reply===null)return save(store,{...r,revoked:true});
   const next=NourSync.merge(NourSync.checked(r.reading),remote);
   // A newer edit arriving during this request stays pending. Conversely, an
   // older reply arriving after a newer success must not undo that success.
   return save(store,{...r,reading:next,pending:r.pending&&!same(next,remote),lastSync:Date.now()});
  });
 }
 async function forget(config,owner){
  const sent=await load();
  if(!sent)return true;
  if(sent.owner!==owner)throw changed();
  if(sent.pending)throw pending();
  if(!sent.revoked&&await rpc(config,'nour_device_remove',{p_token:sent.token})!==true)
   throw Error('Could not disconnect this device. Please retry.');
  const removed=await update((r,store)=>{
   if(!r)return true;
   if(r.owner!==owner||r.token!==sent.token)throw changed();
   if(r.pending){save(store,{...r,revoked:true});return false}
   store.delete('state');store.delete('edition');
   return true;
  });
  if(!removed)throw pending();
  return true;
 }
 return {get:async()=>view(await load()),book,install,edit,sync,forget};
})();
