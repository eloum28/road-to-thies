// Runs only in the isolated planner document. The host provides five narrowly
// scoped operations over a dedicated port, never an account/session token.
;(()=>{
 const copy=plan=>JSON.parse(JSON.stringify(plan));
 const {same,decide}=SolarStore;
 let port,ticket=0,delay,writing=false,again=false,conflict=null,blocked=false,ready=false;
 let rev=0,base=null,previous=null,state='Opening',seq=0;
 const pending=new Map(),dialog=$('syncDialog'),body=$('syncBody');
 const dirty=()=>!same(s,base||initial());
 const editing=()=>document.activeElement?.matches('#app input,#app textarea')||$('modal').open;
 function call(op,args={}){
  return new Promise((resolve,reject)=>{
   const n=++ticket;
   const timeout=setTimeout(()=>{pending.delete(n);reject(Error('No response'))},20000);
   pending.set(n,reply=>{
    clearTimeout(timeout);
    if(reply.ok)resolve(reply.result);else reject(Error('Not available'));
   });
   port.postMessage({op,ticket:n,...args});
  });
 }
 function announce(next,msg=''){
  state=next;
  $('cloudLabel').textContent=next;
  $('cloudBtn').setAttribute('aria-label','TM Home sync · '+next);
  $('cloudBtn').dataset.state=conflict?'review':msg?'offline':'';
  $('syncNotice').innerHTML=msg?'<div class="notice">'+esc(msg)+'<button class="link" type="button">'+(conflict?'Compare':'Details')+'</button></div>':'';
  saveLabel();
  if(dialog.open)panel();
 }
 function schedule(ms=550){
  clearTimeout(delay);
  if(ready&&!blocked&&!conflict)delay=setTimeout(sync,ms);
 }
 function cache(){
  const n=++seq;
  return call('cache',{raw:JSON.stringify({rev,base,plan:s,previous})}).then(()=>{
   if(n===seq){local=true;saveLabel()}
   return true;
  }).catch(()=>{
   if(n===seq){local=false;saveLabel()}
   return false;
  });
 }
 function adopt(row){
  rev=row.revision;base=copy(row.payload);void cache();
 }
 async function sync(){
  if(!ready||blocked||conflict)return;
  if(writing){again=true;return}
  if(navigator.onLine===false){offline();return}
  writing=true;
  try{
   const row=await call('read');
   // A new empty session must not create a plan or win a first-write race.
   if(!row&&!rev&&!dirty()){announce('Ready');return}
   const result=decide({rev,base,plan:s},row);
   if(result.kind==='conflict'){
    conflict=row;announce('Review','Two copies have changes. Choose which plan to keep.');return;
   }
   if(result.kind==='pull'){
    if(editing()){announce('Update');return}
    s=copy(result.plan);adopt(row);render();toast('Updated from TM Home');
   }else if(result.kind==='push'){
    const plan=copy(s);
    const written=await call('write',{plan,rev:row?.revision||0});
    if(!written){again=true;return}
    adopt({revision:written.revision,payload:plan});
   }else if(rev!==row.revision)adopt(row);
   if(dirty()){again=true;announce('Saving')}else announce('Synced');
  }catch(err){
   if(['local-plan','cloud-plan','missing-plan'].includes(err.message))
    announce('Paused','Could not verify the saved plan. No changes were uploaded. Export a backup before continuing.');
   else offline();
  }finally{
   writing=false;if(again){again=false;schedule(300)}
  }
 }
 function offline(){
  announce('Offline',local?'Sync is waiting for a connection. Changes will retry automatically.':'Export a backup before closing the planner.');
 }
 window.solarSync={
  label:()=>state==='Synced'?'Synced with TM Home':'TM Home · '+state,
  save(){
   if(!ready||blocked)return true;
   void cache();
   if(!conflict){
    if(!navigator.onLine)offline();
    else {announce('Saving');schedule()}
   }
   return true;
  }
 };
 const button=(cmd,text,primary=false)=>'<button type="button" class="btn'+(primary?' primary':'')+'" data-solar="'+cmd+'">'+text+'</button>';
 function card(plan,where,title){
  const text=[plan.c.kwh+' kWh · '+plan.build.panels+' panels × '+plan.build.watts+' W · '+plan.build.batteries+' batteries',
   plan.checked.flat().filter(Boolean).length+' of 18 steps · '+plan.log.length+' meter readings',
   fc(+plan.cash)+' available · '+fc(Object.values(plan.costs).reduce((a,v)=>a+(+v.paid||0),0))+' paid',
   ...plan.notes.filter(Boolean)].join('\n');
  return '<div class="syncCopy"><strong>'+title+'</strong><pre>'+esc(text)+'</pre><div class="actions">'+
   button('export-'+where,'Export copy')+button('keep-'+where,'Use '+title,where==='cloud')+'</div></div>';
 }
 function panel(){
  $('syncHeading').textContent=conflict?'Compare solar plans':'TM Home sync';
  $('syncError').textContent='';
  body.innerHTML=conflict?'<p>Choose the plan to sync everywhere. The other copy stays in this browser as a backup.</p>'+
   card(s,'device','this device')+card(conflict.payload,'cloud','TM Home'):
   '<p class="notice plain">'+esc(state)+' · Connected through TM Home</p>'+
   '<p>Changes sync automatically. Your other devices check every 20 seconds while the planner is open.</p>'+
   '<p class="note">For edits saved only in the separate planner, export a JSON backup there, then use Backup &amp; restore here.</p>'+
   '<div class="actions">'+button('retry','Sync now',true)+button('export-device','Export backup')+
   (previous?button('previous','Download previous plan'):'')+'</div>';
 }
 function open(){panel();if(!dialog.open)dialog.showModal()}
 $('cloudBtn').onclick=open;
 $('syncNotice').onclick=e=>{if(e.target.closest('button'))open()};
 $('syncClose').onclick=()=>dialog.close();
 body.onclick=async e=>{
  const cmd=e.target.closest('button')?.dataset.solar;
  if(cmd==='retry'){dialog.close();schedule(0);return}
  if(cmd==='export-device')exportPlan();
  if(cmd==='previous'&&previous)exportPlan(previous);
  if(cmd==='export-cloud'&&conflict)exportPlan(conflict.payload);
  if(!conflict||!['keep-device','keep-cloud'].includes(cmd))return;
  const row=conflict,cloud=cmd==='keep-cloud';
  previous=copy(cloud?s:row.payload);
  if(!await cache()){
   $('syncError').textContent='Could not back up both copies. Export them first and free some space.';return;
  }
  if(conflict!==row)return;
  if(cloud)s={...copy(row.payload),phase:s.phase};
  conflict=null;adopt(row);dialog.close();render();announce('Saving');schedule(0);
 };
 // Keep navigation inside the planner. PDF downloads stay private to this frame.
 document.addEventListener('click',e=>{
  const link=e.target.closest('a');if(!link)return;
  const href=link.getAttribute('href')||'';
  if(href.startsWith('#')){e.preventDefault();go(href.slice(1))}
  else if(link.classList.contains('backTM')){e.preventDefault();port.postMessage({op:'apps'})}
  else if(Object.hasOwn(solarDocs,href)){
   e.preventDefault();
   const bytes=Uint8Array.from(atob(solarDocs[href]),c=>c.charCodeAt(0));
   const a=document.createElement('a');
   a.href=URL.createObjectURL(new Blob([bytes],{type:'application/pdf'}));
   a.download=href.split('/').pop();a.click();setTimeout(()=>URL.revokeObjectURL(a.href),15000);
  }
 });
 let lastInput=0;
 for(const type of ['keydown','pointerdown','pointermove','wheel','touchstart','input']){
  addEventListener(type,e=>{
   if(!e.isTrusted||!port||Date.now()-lastInput<600)return;
   lastInput=Date.now();port.postMessage({op:'activity'});
  },{passive:true,capture:true});
 }
 function draft(){
  port?.postMessage({op:'editing',editing:!!document.querySelector('#modal[open] #review,#modal[open] #meterForm')});
  if(state==='Update')schedule(100);
 }
 new MutationObserver(draft).observe($('modal'),{attributes:true,childList:true});
 document.addEventListener('focusout',()=>{if(state==='Update')schedule(100)});
 addEventListener('online',()=>schedule(0));
 addEventListener('focus',()=>schedule(0));
 document.addEventListener('visibilitychange',()=>{if(!document.hidden||dirty())schedule(0)});
 async function connect(event){
  if(port||event.source!==parent||event.data!=='tm-solar-connect'||event.ports.length!==1)return;
  port=event.ports[0];
  port.onmessage=({data})=>{
   if(data.event==='resume'){schedule(0);return}
   const finish=pending.get(data.ticket);pending.delete(data.ticket);finish?.(data);
  };
  try{
   const raw=await call('open');
   if(raw){
    const saved=JSON.parse(raw);
    if(!validState(saved.plan)||!Number.isSafeInteger(saved.rev)||saved.rev<0||
      (saved.rev?!validState(saved.base):saved.base!==null)||(saved.previous&&!validState(saved.previous)))throw Error();
    ({rev,base,previous,plan:s}=saved);
   }
   ready=true;render();
   announce('Syncing');
   await sync();
  }catch{
   blocked=true;
   $('app').inert=true;
   announce('Paused','Could not read the protected device copy. Reopen TM Home to try again.');
  }
  port.postMessage({op:'ready'});
  setInterval(()=>{if(!document.hidden&&!writing)void sync()},20000);
 }
 addEventListener('message',connect);
})();
