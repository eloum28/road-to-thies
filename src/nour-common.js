// The standalone entry point has its own cache. It never needs Notebook's PIN or session.
const nourPath='/nour/';
async function nourWorker(){
 if(!('serviceWorker' in navigator)||!('caches' in window))throw Error('Offline storage unavailable');
 const service=navigator.serviceWorker;
 const existing=navigator.onLine===false?await service.getRegistration(nourPath):null;
 const reg=existing?.active&&existing.scope===new URL(nourPath,location.href).href?
  existing:await service.register(nourPath+'sw.js',{scope:nourPath,updateViaCache:'none'});
 const worker=reg.installing||reg.waiting||reg.active;
 if(!worker)throw Error('Reader installation unavailable');
 return new Promise((resolve,reject)=>{
  const channel=new MessageChannel(),timer=setTimeout(()=>finish(false),45000);
  function finish(ok){
   clearTimeout(timer);channel.port1.close();
   worker.removeEventListener('statechange',check);
   if(ok)resolve(reg);else reject(Error('Could not verify the offline files.'));
  }
  function check(){
   if(worker.state==='redundant')finish(false);
   if(worker.state!=='activated')return;
   worker.removeEventListener('statechange',check);
   try{worker.postMessage('nour-offline-ready',[channel.port2])}catch{finish(false)}
  }
  channel.port1.onmessage=e=>finish(e.data?.ready===true&&e.data.edition===nourRelease);
  worker.addEventListener('statechange',check);
  check();
 });
}
async function nourBackground(){
 try{
  const registration=await navigator.serviceWorker.getRegistration(nourPath);
  if(registration?.scope===new URL(nourPath,location.href).href)
   await registration.sync?.register('nour-reading');
 }catch{/* Sync also runs when the reader reopens, comes online or resumes. */}
}
async function nourSyncPending(){
 try{
  const saved=await NourDevice.get();
  if(saved?.pending&&!saved.revoked&&navigator.onLine!==false)await NourDevice.sync(nourConfig);
 }catch{void nourBackground()}
}
