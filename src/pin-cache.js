// Only the signed-in TM Home caches use the account's random key.
// The key stays in memory. Guest and offline desktop storage are independent.
const pinCache=(()=>{
 const scopes=['account','mybudget','workspace','home-links','solar','what-if','nour','royal'];
 const prefix='tm-pin:1:';
 let active=null,generation=0,writes=Promise.resolve(),pending=0;
 const bytes=text=>new TextEncoder().encode(text);
 function encode(buffer){
  const data=new Uint8Array(buffer);
  let binary='';
  for(let i=0;i<data.length;i+=16384)binary+=String.fromCharCode(...data.subarray(i,i+16384));
  return btoa(binary);
 }
 function params(name,iv){return {name:'AES-GCM',iv,additionalData:bytes(prefix+name)}}
 async function seal(key,name,value){
  const iv=crypto.getRandomValues(new Uint8Array(12));
  const cipher=await crypto.subtle.encrypt(params(name,iv),key,bytes(value));
  return prefix+encode(iv)+encode(cipher);
 }
 async function unseal(key,name,raw){
  if(!key||!raw.startsWith(prefix))throw Error('Cannot open protected device copy.');
  const binary=atob(raw.slice(prefix.length)),data=new Uint8Array(binary.length);
  for(let i=0;i<data.length;i++)data[i]=binary.charCodeAt(i);
  const clear=await crypto.subtle.decrypt(params(name,data.subarray(0,12)),key,data.subarray(12));
  return new TextDecoder('utf-8',{fatal:true}).decode(clear);
 }
 const encrypted=raw=>raw?.startsWith('tm-pin:');
 const changed=()=>Error('Device copy changed in another tab. Reopen TM Home.');
 // Never fall back to a plaintext write from an old account after sign-out.
 function record(name){
  if(active?.records.has(name))return active.records.get(name);
  if(!name.endsWith('.guest')&&scopes.some(scope=>name.startsWith(storeKey+'.'+scope+'.')))
   throw Error('Account cache is locked.');
 }
 function persist(entry,raw){
  if(localStorage.getItem(entry.name)!==entry.raw)throw changed();
  if(raw===null)localStorage.removeItem(entry.name);
  else localStorage.setItem(entry.name,raw);
  entry.raw=raw;entry.failed=false;
 }
 function queue(key,entry){
  const version=++entry.version;
  pending++;
  // Coalesce rapid editor updates. A removal supersedes even an in-flight write.
  writes=writes.then(async()=>{
   try{
    if(entry.version!==version)return;
    const raw=await seal(key,entry.name,entry.value);
    if(entry.version===version)persist(entry,raw);
   }catch{if(entry.version===version)entry.failed=true}
   finally{pending--}
  });
 }
 async function drain(){while(pending)await writes}
 function failed(){return !!active&&[...active.records.values()].some(entry=>entry.failed)}
 async function open(id,hexKey){
  const turn=++generation;
  active=null;
  if(!id||id==='guest'||(hexKey!==null&&!/^[0-9a-f]{64}$/.test(hexKey)))throw Error('Invalid account cache key.');
  await drain();
  const key=hexKey===null?null:await crypto.subtle.importKey('raw',
   Uint8Array.from(hexKey.match(/../g),h=>parseInt(h,16)),'AES-GCM',false,['encrypt','decrypt']);
  const records=new Map();
  for(const scope of scopes){
   const name=storeKey+'.'+scope+'.'+id;
   let raw=null;
   try{raw=localStorage.getItem(name)}catch{/* Storage denied. Online sync can still work. */}
   const value=encrypted(raw)?await unseal(key,name,raw):raw;
   records.set(name,key?{name,raw,value,version:0,failed:false}:{name});
  }
  // Validate all existing ciphertext before migrating any older plaintext.
  // localStorage.setItem replaces one record atomically, even on quota errors.
  if(turn!==generation)throw Error('Account changed.');
  active={key,records};
  if(key){
   for(const entry of records.values()){
    if(entry.raw!==null&&!encrypted(entry.raw))queue(key,entry);
   }
   await drain();
   if(turn!==generation)throw Error('Account changed.');
  }
 }
 function getItem(name){
  const entry=record(name);
  if(entry&&active.key)return entry.value;
  const raw=localStorage.getItem(name);
  if(entry&&encrypted(raw))throw changed();
  return raw;
 }
 function setItem(name,value){
  const entry=record(name);
  if(!entry||!active.key){
   if(entry&&encrypted(localStorage.getItem(name)))throw changed();
   localStorage.setItem(name,value);
   return;
  }
  if(entry.value===value&&!entry.failed)return;
  entry.value=value;
  queue(active.key,entry);
 }
 function removeItem(name){
  const entry=record(name);
  if(!entry)return localStorage.removeItem(name);
  if(!active.key){
   if(encrypted(localStorage.getItem(name)))throw changed();
   return localStorage.removeItem(name);
  }
  persist(entry,null);
  entry.version++;entry.value=null;
 }
 // Protect large, immutable book files without putting them in localStorage.
 async function bookBytes(id,name,bytes,writing){
  const current=active;
  if(!current?.records.has(storeKey+'.nour.'+id)||!current.key)return null;
  const context='nour-book:'+id+':'+name;
  let result;
  if(writing){
   const iv=crypto.getRandomValues(new Uint8Array(12));
   const sealed=await crypto.subtle.encrypt(params(context,iv),current.key,bytes);
   result=new Uint8Array(iv.length+sealed.byteLength);
   result.set(iv);result.set(new Uint8Array(sealed),iv.length);
  }else{
   result=new Uint8Array(await crypto.subtle.decrypt(params(context,bytes.subarray(0,12)),current.key,bytes.subarray(12)));
  }
  return active===current?result:null;
 }
 return {open,getItem,setItem,removeItem,bookBytes,
  close(){generation++;active=null},
  async flush(){await drain();if(failed())throw Error('Could not save the encrypted device copy.')},
  get busy(){return pending>0},
  get failed(){return failed()}
 };
})();
