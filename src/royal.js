// Private, versioned book assets. Only a digest and the Notebook adapter ship publicly.
const royalDigest='741837f569bd7bb11dd8e6bef631629d51eef37ffbee98bdb7c133621ffad9c0';
function royalButton(){
 return '<button type="button" data-hosted id="noteRoyal" data-act="note-royal" style="display:flex;align-items:center;gap:10px;width:calc(100% - 20px);margin:10px;padding:12px;border:1px solid #dfc08a;border-radius:11px;background:#064639;color:#ffedc0;font-weight:600">'+icon('book',20)+'Royal Emerald Quran</button>'
}
function royalAllowed(id){
 return !!id&&cloudUser?.id===id&&!!window.tmPin&&!window.tmPin.locked&&!document.documentElement.hasAttribute('data-tm-locked')
}
function royalReady(){
 if(location.hash==='#royal'&&view==='roadmap'&&royalAllowed(cloudUser?.id)&&!$('#royalDialog'))void openRoyal()
}
function dismissRoyal(){$('#royalDialog')?.stopRoyal?.()}
async function royalBook(id,active,progress){
 const cachePath='/__royal/'+id+'/'+royalDigest;
 let cache;
 async function decode(bytes){
  if(!bytes||bytes.length!==4509287)throw Error('Incomplete reader');
  const hash=await crypto.subtle.digest('SHA-256',bytes);
  if(Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('')!==royalDigest)throw Error('Invalid edition');
  return (await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).text()).replace('pages[state.p][0]).join','pages[state.p][0].slice(0,2)).join')
 }
 try{
  cache=await caches.open('tm-royal-v1');
  const hit=await cache.match(cachePath);
  if(hit)return await decode(await pinCache.bookBytes(id,royalDigest,new Uint8Array(await hit.arrayBuffer()),false))
 }catch{}
 const parts=Array(26);let pos=0,n=0;
 async function fetchPart(){
  while(pos<26&&active()){
   const i=pos++;
   const {data,error}=await cloudClient.from('thies_workspace_data').select('payload').eq('user_id',id).eq('app_id','royal-book-'+royalDigest.slice(0,16)+'-'+i).abortSignal(AbortSignal.timeout(30000)).single();
   if(error||!data?.payload?.chunk)throw Error('Reader unavailable');
   parts[i]=atob(data.payload.chunk);progress(++n)
  }
 }
 await Promise.all(Array.from({length:4},fetchPart));
 if(!active())throw Error('Closed');
 const bytes=Uint8Array.from(parts.join(''),x=>x.charCodeAt(0)),html=await decode(bytes);
 if(cache&&active())void pinCache.bookBytes(id,royalDigest,bytes,true).then(b=>b&&active()&&cache.put(cachePath,new Response(b))).catch(()=>{});
 return html
}
function royalClean(raw){
 const s=raw?.['karim-standalone-v1'],notes=raw?.karimStudyNotes||{};
 const page=p=>Number.isInteger(p)&&p>=1&&p<=604;
 const verse=x=>typeof x==='string'&&/^[1-9]\d{0,2}:[1-9]\d{0,2}$/.test(x)&&+x.split(':')[0]<=114&&+x.split(':')[1]<=286;
 if(!s||!page(s.p)||JSON.stringify(raw).length>2000000)throw Error('Invalid reader data');
 const v={p:s.p,days:{}};
 if(Array.isArray(s.verse)&&s.verse.length===2&&s.verse.every(Number.isInteger)&&verse(s.verse.join(':')))v.verse=s.verse;
 for(const k of ['marks','done','seen','stars'])v[k]=[...new Set((s[k]||[]).filter(['marks','done'].includes(k)?page:verse))];
 for(const [key,a] of Object.entries(s.days||{}))if(/^\d{4}-\d\d-\d\d$/.test(key))v.days[key]=[...new Set(a.filter(page))];
 for(const k of ['gold','colors','gl','showEnglish','whitePaper','hide','reader','boldDefaultApplied'])if(typeof s[k]==='boolean')v[k]=s[k];
 for(const k of ['ra','re'])if(Number.isInteger(s[k])&&s[k]>=80&&s[k]<=145)v[k]=s[k];
 if(page(s.goal))v.goal=s.goal;
 for(const k of ['edition','intensity','look','paper','studyLanguage'])if(typeof s[k]==='string'&&/^[a-zA-Z ]{1,40}$/.test(s[k]))v[k]=s[k];
 return {'karim-standalone-v1':v,karimStudyNotes:Object.fromEntries(Object.entries(notes).filter(([k,x])=>verse(k)&&typeof x==='string'))}
}
function royalMerge(old,add){
 const a=royalClean(old),b=royalClean(add),x=a['karim-standalone-v1'],y=b['karim-standalone-v1'];
 x.p=y.p;x.verse=y.verse||null;
 for(const k of ['marks','done','stars','seen'])x[k]=[...new Set([...y[k],...x[k]])];
 x.seen=x.seen.slice(0,32);
 const counted=new Set(Object.values(x.days).flat());
 for(const [day,list] of Object.entries(y.days))for(const p of list)if(!counted.has(p)){(x.days[day]??=[]).push(p);counted.add(p)}
 for(const [k,value] of Object.entries(b.karimStudyNotes)){
  const prev=a.karimStudyNotes[k];if(!prev)a.karimStudyNotes[k]=value;
  else if(!prev.includes(value))a.karimStudyNotes[k]=prev+'\n\n'+value
 }
 return royalClean(a)
}
async function openRoyal(){
 const id=cloudUser?.id;if(!royalAllowed(id)||$('#royalDialog'))return;
 const d=document.createElement('dialog');d.id='royalDialog';d.dataset.hosted='';
 d.setAttribute('aria-label','Royal Emerald Quran');
 d.style.cssText='padding:0;margin:auto;border:0;max-width:100vw;max-height:100dvh;width:100vw;height:100dvh;background:#fff;display:flex;flex-direction:column';
 d.innerHTML='<div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;background:#073d34;color:white;padding:6px;font:13px system-ui"><button>Notebook</button><span role="status" style="flex:auto">Opening…</span><button disabled>Import progress</button><button disabled>Download HTML</button><input type="file" accept=".json,application/json" hidden></div><div style="margin:auto;padding:18px">Royal Emerald · Loading your private edition…</div>';
 const [back,imp,download]=d.querySelectorAll('button'),file=d.querySelector('input'),status=d.querySelector('span'),wait=d.lastElementChild;
 for(const b of [back,imp,download])b.style.cssText='border:1px solid #ffefbd77;background:#145247;color:white;border-radius:8px;padding:8px;font:13px system-ui';
 const key=storeKey+'.royal.'+id,table=()=>cloudClient.from('thies_workspace_data'),own=q=>q.eq('user_id',id).eq('app_id','royal-progress');
 let frame,html,closed=false,busy=false,timer,poll,ready=false;
 let local={rev:0,data:null,dirty:false};
 const active=()=>!closed&&d.open&&royalAllowed(id);
 const tell=t=>{if(active())status.textContent=t};
 function cache(){try{pinCache.setItem(key,JSON.stringify(local));void pinCache.flush().catch(()=>tell('Device save failed'))}catch{tell('Device save failed')}}
 function mount(){
  frame?.remove();frame=document.createElement('iframe');frame.title='Royal Emerald';
  frame.style.cssText='border:0;width:100%;flex:1;min-height:0';
  frame.setAttribute('sandbox','allow-scripts allow-modals allow-popups allow-popups-to-escape-sandbox allow-downloads');
  frame.allow='fullscreen';frame.referrerPolicy='no-referrer';
  const json=JSON.stringify(local.data||{}).replaceAll('<','\\u003c');
  frame.srcdoc=html.replace('/*royal-data*/null',()=>json);
  d.append(frame);wait.hidden=true
 }
 function edit(data){
  if(JSON.stringify(local.data)===JSON.stringify(data))return;
  local.data=data;local.dirty=true;cache();tell('Saving…');clearTimeout(timer);timer=setTimeout(sync,650)
 }
 function receive(e){
  if(!active()||!frame||e.source!==frame.contentWindow||e.origin!=='null'||e.data?.type!=='royal-save-v1')return;
  try{window.tmPin.activity();edit(royalClean(e.data.data))}catch{tell('Check progress data')}
 }
 async function sync(){
  if(!active()||busy)return;
  busy=true;
  try{
   const {data:row,error}=await own(table().select('revision,payload')).abortSignal(AbortSignal.timeout(12000)).maybeSingle();
   if(!active())return;if(error)throw error;
   if(row&&row.revision>local.rev){
    if(ready){tell('New progress · reopen to merge');return true}
    const cloud=royalClean(row.payload);
    if(local.dirty&&local.data){
     if(JSON.stringify(local.data)===JSON.stringify(cloud))local.dirty=false;
     else{local.data=royalMerge(cloud,local.data)}
    }else local.data=cloud;
    local.rev=row.revision;cache();
   }
   if(!row&&local.rev)throw Error('Missing cloud data');
   if(local.dirty){
    const sent=local.data,revision=local.rev+1,values={payload:sent,revision,updated_at:new Date().toISOString()};
    const req=local.rev?own(table().update(values)).eq('revision',local.rev):table().insert({...values,user_id:id,app_id:'royal-progress'});
    const res=await req.select('revision').abortSignal(AbortSignal.timeout(12000)).single();
    if(!active())return;
    if(res.error||res.data?.revision!==revision)throw Error('Retry');
    local.rev=revision;local.dirty=sent!==local.data;cache()
   }
   tell(local.dirty?'Pending':'Synced');return true
  }catch{tell(local.dirty?'Pending · retrying':'Offline copy');return !!local.data}
  finally{busy=false}
 }
 function close(){
  if(closed)return;closed=true;clearTimeout(timer);clearInterval(poll);window.removeEventListener('message',receive);window.removeEventListener('online',sync);
  d.close();d.remove()
 }
 d.stopRoyal=close;
 back.onclick=async()=>{if(!ready&&!local.dirty){close()}else{if(local.dirty&&!busy)await sync();if(local.dirty&&active()&&!confirm('Changes are pending. Reopen this reader online on this device to finish syncing. Leave now?'))return;close()}
 if(location.hash==='#royal')history.replaceState(null,'','#roadmap')};
 d.oncancel=e=>{e.preventDefault();back.click()};
 document.body.append(d);d.showModal();
 try{
  const saved=pinCache.getItem(key);if(saved){local=JSON.parse(saved);if(local.data)local.data=royalClean(local.data)}
  html=await royalBook(id,active,n=>tell('Loading '+n+'/26'));
  if(!active())return;
  if(!await sync()||!active())throw Error('Connect to load progress');
  ready=true;window.addEventListener('message',receive);window.addEventListener('online',sync);
  poll=setInterval(()=>{if(!document.hidden)void sync()},15000);
  mount();download.disabled=imp.disabled=false;
  download.onclick=()=>{
   let copy=html;
   if(local.data&&confirm('Include your private progress and study notes? Cancel downloads a clean copy.')){
    const seed=JSON.stringify(local.data).replaceAll('<','\\u003c');
    copy=html.replace('/*royal-data*/null',()=>seed).replace(':localStorage.getItem(k)',':(localStorage.getItem(k)??JSON.stringify(royalCurrent[k]))')
   }
   const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([copy],{type:'text/html;charset=utf-8'}));a.download='Royal-Emerald-Notebook.html';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000)
  };
  imp.onclick=()=>file.click();
  file.onchange=async()=>{
   const f=file.files[0];file.value='';if(!f)return;
   try{
    if(f.size>4000000)throw Error();
    const data=JSON.parse(await f.text());if(!active())return;
    if(data.format!=='royal-progress-1'||!local.data)throw Error();
    const next=royalMerge(local.data,{'karim-standalone-v1':data.state,karimStudyNotes:data.notes});
    if(!confirm('Combine bookmarks, notes, favorites and completed pages and resume at page '+data.state.p+'?'))return;
    edit(next);mount();void sync()
   }catch{tell('Choose Royal-Progress.json')}
  }
 }catch{if(active()){tell('Unavailable');wait.textContent='Connect to the internet, unlock Notebook and reopen Royal Emerald.'}}
}