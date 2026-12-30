// Only the public integration and a release digest live here. The book and
// the signed-in reader's personal progress travel over separate channels.
const nourRelease='56af4053d2f42b9ad282190ad5f5ce1d2e73a4858e010b350000f8a175c4bfd2';
const nourCount=21;
let nourSession=null;
function nourAllowed(id){
 return !!id&&id===cloudUser?.id&&window.tmPin&&!window.tmPin.locked&&
  !document.documentElement.hasAttribute('data-tm-locked')&&!!nourLink();
}
function nourTransport(client,id){
 const own=q=>q.eq('notebook_user_id',id);
 return {
  async read(rev=0){
   const query=own(client.from('nour_reading_state').select('reading,revision')).gt('revision',rev);
   const {data,error}=await query.abortSignal(AbortSignal.timeout(15000)).maybeSingle();
   if(error)throw error;
   if(!data&&!rev)throw Error('Reader unavailable');
   return data?{payload:data.reading,revision:data.revision}:null;
  },
  async write(reading,rev){
   if(!Number.isSafeInteger(rev)||rev<1)throw Error('Read first');
   // A count confirms the revision check without returning private identifiers.
   const change=client.from('nour_reading_state').update({reading,revision:rev+1},{count:'exact'});
   const {count,error}=await own(change).eq('revision',rev).abortSignal(AbortSignal.timeout(15000));
   if(error)throw error;
   if(count===0)return null;
   if(count!==1)throw Error('Unconfirmed reading update');
   return {revision:rev+1};
  }
 };
}
function nourAccount(id){
 if(nourSession?.id===id)return nourSession;
 const key=storeKey+'.nour.'+id,session={id};
 session.active=()=>nourSession===session&&nourAllowed(id);
 session.store=new NourSync(nourTransport(cloudClient,id),{
  enabled:session.active,
  cache:raw=>{pinCache.setItem(key,raw);return pinCache.flush()},
  paint:store=>session.paint?.(store)
 },pinCache.getItem(key));
 nourSession=session;
 return session;
}
function dismissNour(){
 const dialog=$('#nourDialog');
 if(dialog){dialog.cleanup?.();dialog.close();dialog.remove()}
}
function nourSuspend(){
 if(nourSession)clearTimeout(nourSession.store.timer);
 nourSession=null;
 dismissNour();
}
function nourReady(){
 if(nourSession&&!nourAllowed(nourSession.id))nourSuspend();
 if(view==='roadmap'&&location.hash==='#nour'&&$('#noteNour')&&!$('#nourDialog')&&nourAllowed(cloudUser?.id))
  void openNour();
}
function nourResume(){
 const id=cloudUser?.id;
 if(!nourAllowed(id))return;
 try{
  if(pinCache.getItem(storeKey+'.nour.'+id)&&nourAccount(id).store.pending)
   void nourSession.store.sync();
 }catch{/* An unreadable cache is reported when the reader opens. */}
 nourReady();
}
function nourPoll(){
 const store=nourSession?.store;
 if(store&&(!document.hidden&&$('#nourDialog')?.open||store.pending))void store.sync();
}
async function nourUnpack(bytes,edition=nourRelease){
 // Allow only a known, already installed edition to open on an updated shell.
 // Notebook, downloads and new installations always require the current book.
 const legacy='f1e07b2b3654012c2539a504914a01fec97d58ef5987d003e70dbb3b50455fb1';
 if(edition!==nourRelease&&edition!==legacy)throw Error('Unknown book edition');
 if(!bytes||(edition===nourRelease?bytes.length!==12393913:bytes.length!==4717259))throw Error('Incomplete download');
 const hash=await crypto.subtle.digest('SHA-256',bytes);
 if(Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('')!==edition)
  throw Error('Unknown book edition');
 const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
 return new Response(stream).text();
}
async function nourBook(session,progress){
 const {id,active}=session;
 const path='/__nour_book/'+encodeURIComponent(id)+'/'+nourRelease;
 let cache;
 try{
  cache=await caches.open('tm-private-books-v1');
  const file=await cache.match(path);
  if(file&&active()){
   const sealed=new Uint8Array(await file.arrayBuffer());
   const bytes=await pinCache.bookBytes(id,nourRelease,sealed,false);
   const html=await nourUnpack(bytes);
   if(active())session.bytes=bytes;
   return html;
  }
 }catch{/* Missing, stale or damaged copy. Load a verified edition below. */}
 if(!active())throw Error('Locked');
 const parts=Array(nourCount);
 let index=0,completed=0;
 async function worker(){
  while(index<nourCount&&active()){
   const i=index++;
   const app='nour-book-'+nourRelease.slice(0,16)+'-'+i;
   const {data,error}=await cloudClient.from('thies_workspace_data').select('payload')
    .eq('user_id',id).eq('app_id',app).abortSignal(AbortSignal.timeout(45000)).single();
   const part=data?.payload?.chunk;
   if(error||typeof part!=='string'||part.length>800000)throw Error('Unavailable');
   parts[i]=atob(part);
   if(active())progress(++completed,nourCount);
  }
 }
 await Promise.all([worker(),worker(),worker()]);
 if(!active())throw Error('Locked');
 const bytes=new Uint8Array(parts.reduce((sum,p)=>sum+p.length,0));
 let n=0;
 for(const part of parts)for(let j=0;j<part.length;j++)bytes[n++]=part.charCodeAt(j);
 const html=await nourUnpack(bytes);
 if(active())session.bytes=bytes;
 if(cache&&active()){
  // Cache only the verified edition, never progress or account credentials.
  void pinCache.bookBytes(id,nourRelease,bytes,true).then(sealed=>{
   if(sealed&&active())return cache.put(path,new Response(sealed));
  }).catch(()=>{});
 }
 return html;
}
async function openNour(){
 const id=cloudUser?.id;
 if(view!=='roadmap'||!nourAllowed(id)||$('#nourDialog'))return;
 const dialog=document.createElement('dialog');
 dialog.id='nourDialog';
 dialog.setAttribute('data-hosted','');
 dialog.setAttribute('aria-label','Nour Quran');
 dialog.innerHTML='<div class="nourBar"><button type="button" id="nourBack" aria-label="Back to Notebook">'+icon('next',18)+'<span>Back<span class="nourTo"> to Notebook</span></span></button>'+
  '<span id="nourStatus" role="status">Opening…</span>'+
  '<button type="button" id="nourOffline" title="Offline" aria-label="Offline" hidden>'+icon('download',18)+'<span>Offline</span></button>'+
  '<button type="button" id="nourFull" hidden></button></div>'+
  '<div class="nourWait">'+icon('book',38)+'<strong>Nour Quran</strong><p>Opening your reader…</p>'+
  '<progress aria-label="Loading Nour Quran"></progress><button type="button" class="outline" hidden>Try again</button></div>';
 const wait=dialog.querySelector('.nourWait'),message=wait.querySelector('p'),
   meter=wait.querySelector('progress'),retry=wait.querySelector('button'),status=dialog.querySelector('#nourStatus');
 const releaseFull=typeof nourFullscreen==='function'?nourFullscreen(dialog,dialog.querySelector('#nourFull')):null;
 let session,port,timer,frame,offlineTools,closeAudio,ready=false,stopped=false,sent;
 const active=()=>!stopped&&dialog.open&&dialog.isConnected&&view==='roadmap'&&nourAllowed(id);
 function back(){
  if(location.hash==='#nour')history.replaceState(history.state,'','#roadmap');
  dismissNour();
 }
 function cleanup(){
  if(stopped)return;
  stopped=true;clearTimeout(timer);port?.close();closeAudio?.();releaseFull?.();offlineTools?.close();
  if(frame){frame.onload=null;frame.remove()}
  if(session?.paint===paint)session.paint=null;
  if(session?.store.pending&&session.active())void session.store.sync();
 }
 function paint(store){
  if(!active()||!ready)return;
  if(status.textContent!==store.status)status.textContent=store.status;
  offlineTools?.mirror(store);
  if(sent!==store.reading){
   sent=store.reading;
   port.postMessage({op:'reading',reading:sent});
  }
 }
 function failed(){
  if(!active()||ready)return;
  if(session)session.book=null;
  cleanup();
  meter.hidden=true;retry.hidden=false;
  status.textContent='Reader unavailable';
  message.textContent='Check your connection and try again. Your saved reading is unchanged.';
 }
 dialog.cleanup=cleanup;
 dialog.onclose=()=>{cleanup();dialog.remove()};
 dialog.oncancel=e=>{e.preventDefault();back()};
 dialog.querySelector('#nourBack').onclick=back;
 retry.onclick=()=>{dismissNour();void openNour()};
 document.body.append(dialog);
 dialog.showModal();
 if(location.hash==='#roadmap')history.replaceState(history.state,'','#nour');
 try{
  session=nourAccount(id);
  const store=session.store;
  session.paint=paint;
  void store.sync();
  const book=session.book??=nourBook(session,(done,total)=>{
   if(!active())return;
   message.textContent=done===total?'Preparing the reader…':'Loading all 114 surahs…';
   meter.max=total;meter.value=done;
  });
  book.catch(()=>{if(session.book===book)session.book=null});
  const html=await book;
  if(!active()||!session.active())return;
  if(typeof nourTools==='function')offlineTools=nourTools(dialog,session,active,html);
  frame=document.createElement('iframe');
  frame.title='Nour Quran';frame.hidden=true;
  frame.referrerPolicy='no-referrer';
  frame.setAttribute('sandbox','allow-scripts allow-downloads allow-popups allow-popups-to-escape-sandbox');
  frame.onload=()=>{
   if(!active()||port||!session.active())return;
   const channel=new MessageChannel();
   port=channel.port1;
   port.onmessage=({data:m,ports})=>{
    if(!active()||!session.active()||!m)return;
    if(m.op==='ready'&&!ready){
     ready=true;clearTimeout(timer);
     wait.hidden=true;frame.hidden=false;paint(store);return;
    }
    if(!ready)return;
    if(m.op==='audio-connect'&&ports?.length===1&&!closeAudio)closeAudio=nourAudioHub(ports[0]);
    if(m.op==='download-nour')void offlineTools?.download(m.lang);
    if(m.op==='activity')window.tmPin.activity();
    if(m.op==='reading'&&m.reading?.h&&m.reading?.b)store.edit(m.reading);
    if(m.op==='prefs'&&m.prefs)store.setPrefs(m.prefs);
   };
   // A sandboxed srcdoc has an opaque origin. Only the created frame
   // receives this channel. Never send the parent session or notebook.
   sent=store.reading;
   frame.contentWindow.postMessage({op:'nour-connect',reading:sent,prefs:store.prefs},'*',[channel.port2]);
  };
  timer=setTimeout(failed,25000);
  frame.srcdoc=typeof nourDownloadFrame==='function'?nourDownloadFrame(html):html;dialog.append(frame);
 }catch{failed()}
}
