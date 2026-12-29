// The private release and the owner's mutable calculator amounts are separate.
// Neither account credentials nor notebook contents enter the sandbox.
let whatIfSession=null;
function whatIfLink(){
 if(!window.tmPin||!cloudUser?.id||homeState?.id!==cloudUser.id)return '';
 return homeLinks().find(l=>l.group==='Quick'&&
  /^https:\/\/tm-what-if-notes\.[a-z0-9-]+\.chatgpt\.site\/$/i.test(l.url))?.url||'';
}
function whatIfUnlocked(id){
 return !!id&&id===cloudUser?.id&&window.tmPin&&!window.tmPin.locked&&
  !document.documentElement.hasAttribute('data-tm-locked');
}
function whatIfAccount(id){
 if(whatIfSession?.id===id)return whatIfSession;
 const key=storeKey+'.what-if.'+id;
 const session={id};
 session.store=new WhatIfSync(workspaceTransport(cloudClient,id,'what-if-state'),{
  enabled:()=>whatIfSession===session&&whatIfUnlocked(id),
  cache:raw=>{pinCache.setItem(key,raw);return pinCache.flush()},
  paint:store=>session.paint?.(store)
 },pinCache.getItem(key));
 whatIfSession=session;
 return session;
}
function whatIfSuspend(){
 if(whatIfSession)clearTimeout(whatIfSession.store.timer);
 whatIfSession=null;
 dismissWhatIf();
}
function whatIfReady(){
 if(view==='roadmap'&&location.hash==='#what-if'&&$('#noteWhatIf')&&whatIfLink()&&!$('#whatIfDialog'))
  void openWhatIf();
}
function whatIfResume(){
 const id=cloudUser?.id;
 if(!whatIfUnlocked(id))return;
 // Retry queued edits even when the user returns on a different page.
 try{
  if(pinCache.getItem(storeKey+'.what-if.'+id)&&whatIfAccount(id).store.pending.size)
   void whatIfSession.store.sync();
 }catch{/* Report unreadable drafts when the calculator is opened. */}
 whatIfReady();
}
function whatIfPoll(){
 const store=whatIfSession?.store;
 if(store&&(!document.hidden&&$('#whatIfDialog')?.open||store.pending.size))void store.sync();
}
function dismissWhatIf(){
 const dialog=$('#whatIfDialog');
 if(dialog){dialog.close();dialog.remove()}
}
async function whatIfDocument(html){
 if(typeof html!=='string'||html.length>100000)throw Error('Invalid calculator');
 const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(html));
 const hex=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
 if(hex!=='f20be2bcb31b5ca9530f1424b0810d4b559a9bf839785693f763161804a3e23c')throw Error('Unknown calculator');
 const policy=`<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">`;
 const adapter=/*what-if-frame*/;
 return html.replace('<head>','<head>'+policy)
  .replace('controls.push(()=>set(initial))','controls.push((amount=initial)=>set(amount))')
  .replace('</body>',()=>'<script>'+adapter+'<\/script></body>');
}
async function openWhatIf(){
 const id=cloudUser?.id;
 if(view!=='roadmap'||!whatIfUnlocked(id)||!whatIfLink()||$('#whatIfDialog'))return;
 endDictation();
 const dialog=document.createElement('dialog');
 dialog.id='whatIfDialog';
 dialog.setAttribute('data-hosted','');
 dialog.setAttribute('aria-label','What-If Calculator');
 dialog.innerHTML='<div class="whatIfBar"><button id="whatIfClose" type="button">'+icon('next',18)+'Back to Notebook</button>'+
  '<span id="whatIfStatus" role="status">Loading…</span></div>'+
  '<div class="whatIfReview" role="alert" hidden><span></span>'+
  '<button type="button" class="outline" data-keep="here">This device</button>'+
  '<button type="button" class="outline" data-keep="there">Other device</button></div>'+
  '<p>Opening calculator…</p>';
 const info=dialog.querySelector('p'),status=dialog.querySelector('#whatIfStatus'),review=dialog.querySelector('.whatIfReview');
 const active=()=>dialog.open&&dialog.isConnected&&view==='roadmap'&&whatIfUnlocked(id);
 const frame=document.createElement('iframe');
 frame.title='What-If Calculator';frame.hidden=true;
 frame.setAttribute('sandbox','allow-scripts');
 frame.referrerPolicy='no-referrer';
 let session,port,fields,ready=false,seq=0,last='';
 function back(){
  if(location.hash==='#what-if')history.replaceState(history.state,'','#roadmap');
  dismissWhatIf();
 }
 function paint(store){
  if(!active())return;
  if(status.textContent!==store.status)status.textContent=store.status;
  const conflict=store.collisions[0];
  review.hidden=!conflict||!fields;
  if(!review.hidden){
   const {index,value}=conflict,{label,initial}=fields[index];
   review.dataset.index=String(index);
   review.querySelector('span').textContent=label+' changed on both devices. Which amount should sync?';
   review.querySelector('[data-keep=here]').textContent='This device '+money(value??initial);
   review.querySelector('[data-keep=there]').textContent='Other device '+money(store.base[index]??initial);
  }
  if(!store.ready){
   if(store.offline)info.textContent='Waiting for your saved amounts. Reconnect to continue.';
   return;
  }
  if(!ready)return;
  const values=store.values,stamp=seq+':'+JSON.stringify(values);
  if(last!==stamp){last=stamp;port.postMessage({values,seq})}
 }
 function receive({data:msg}){
  if(!active()||!msg||session!==whatIfSession)return;
  const store=session.store;
  if(msg.op==='activity'){window.tmPin.activity();return}
  if(msg.op==='close'){back();return}
  if(msg.op==='ready'&&Array.isArray(msg.fields)&&msg.fields.length===whatIfCount&&
   msg.fields.every(f=>typeof f?.label==='string'&&f.label.length<100&&Number.isSafeInteger(f.initial))){
   fields=msg.fields;ready=true;paint(store);return;
  }
  if(msg.op==='painted'&&store.ready){info.hidden=true;frame.hidden=false;return}
  if(!ready||!store.ready||!Number.isSafeInteger(msg.seq)||msg.seq!==seq+1)return;
  if(msg.op==='reset'){seq=msg.seq;store.reset()}
  else if(msg.op==='edit'&&store.valid(msg.index,msg.value)){seq=msg.seq;store.edit(msg.index,msg.value)}
 }
 dialog.onclose=()=>{
  port?.close();
  if(session?.paint===paint)session.paint=null;
  if(session?.store.pending.size)void session.store.sync();
  dialog.remove();
 };
 dialog.oncancel=e=>{e.preventDefault();back()};
 dialog.querySelector('button').onclick=back;
 review.onclick=e=>{
  const keep=e.target.dataset.keep;
  if(keep&&active())session.store.resolve(Number(review.dataset.index),keep==='here');
 };
 document.body.append(dialog);
 dialog.showModal();
 if(location.hash==='#roadmap')history.replaceState(history.state,'','#what-if');
 try{
  session=whatIfAccount(id);
  const source=session.html||workspaceTransport(cloudClient,id,'what-if-v1').read().then(row=>whatIfDocument(row?.payload?.html));
  const [html]=await Promise.all([source,session.store.sync()]);
  if(!active()||session!==whatIfSession)return;
  session.html=html;session.paint=paint;paint(session.store);
  frame.onload=()=>{
   if(!active()||port)return;
   const channel=new MessageChannel();
   port=channel.port1;port.onmessage=receive;
   frame.contentWindow.postMessage('what-if-connect','*',[channel.port2]);
  };
  frame.srcdoc=html;dialog.append(frame);
 }catch{
  if(!active())return;
  status.textContent='Sync paused';
  info.innerHTML='Could not open your saved calculator. <button class="link" type="button">Try again</button>';
  info.querySelector('button').onclick=()=>{dismissWhatIf();void openWhatIf()};
 }
}
