// This worker's scope is /nour/ only. Never intercept Notebook, sign-in or API requests.
const base='/nour/', prefix='nour-shell-v1-', version=prefix+'__VERSION__';
const assets=[base,base+'manifest.webmanifest',base+'icon-192.png',base+'icon-512.png'];
async function cacheApp(){
 const cache=await caches.open(version);
 for(const path of assets){
  const response=await fetch(path,{cache:'no-store',credentials:'omit',redirect:'error'});
  if(!response.ok)throw Error('Offline files unavailable');
  if(path===base){
   const bytes=await response.clone().arrayBuffer();
   const digest=await crypto.subtle.digest('SHA-256',bytes);
   if(Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('')!=='__SHELL_SHA__')
    throw Error('Incomplete reader');
  }
  await cache.put(path,response);
 }
}
self.addEventListener('install',event=>event.waitUntil(cacheApp().then(()=>self.skipWaiting())));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 await self.clients.claim();
 for(const name of await caches.keys())if(name.startsWith(prefix)&&name!==version)await caches.delete(name);
})()));
self.addEventListener('message',e=>{
 if(e.data!=='nour-offline-ready'||!e.ports[0])return;
 e.waitUntil((async()=>{
  try{
   const cache=await caches.open(version);
   if(!await cache.match(base,{ignoreVary:true}))await cacheApp();
   e.ports[0].postMessage({ready:true,edition:nourRelease});
  }catch{e.ports[0].postMessage({ready:false})}
 })());
});
self.addEventListener('fetch',event=>{
 const req=event.request,url=new URL(req.url);
 if(req.method!=='GET'||url.origin!==self.location.origin)return;
 const key=url.pathname===base+'index.html'?base:url.pathname;
 if(!assets.includes(key))return;
 event.respondWith((async()=>{
  const cached=await (await caches.open(version)).match(key,{ignoreVary:true});
  if(cached)return cached;
  if(key===base){await cacheApp();return (await caches.open(version)).match(base,{ignoreVary:true})}
  return fetch(req);
 })());
});
self.addEventListener('sync',event=>{
 if(event.tag!=='nour-reading')return;
 event.waitUntil((async()=>{
  const result=await NourDevice.sync(nourConfig);
  if(result?.pending&&!result.revoked)throw Error('More edits pending');
 })());
});
