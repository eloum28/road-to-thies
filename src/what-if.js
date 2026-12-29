// The private release and the owner's editable calculator rows are separate.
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
 // Keep the verified template, original entries and formatters. The adapter
 // replaces the release's fixed formula and controls, never the user's data.
 const start=html.indexOf('const data={};'),end=html.indexOf('<\/script>',start);
 if(start<0||end<0)throw Error('Unsupported calculator');
 return (html.slice(0,start)+adapter+html.slice(end)).replace('<head>','<head>'+policy);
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
   const {index,value}=conflict;
   const label=store.layout?.find(row=>row.id===index)?.label||fields[index]?.label||'Amount';
   const amount=n=>money(n??fields[index]?.initial??0);
   const layout=index==='layout';
   review.dataset.index=JSON.stringify(index);
   if(index==='working'||index==='scenarios'){
    const list=index==='scenarios';
    review.querySelector('span').textContent=list?'Saved scenarios changed on both devices. Which list should sync?':
     'The working copy changed on both devices. Which copy should sync?';
    const local=store.scenarios,remote=store.remoteScenarios;
    const summary=(items,other)=>{
     const different=items.filter(item=>!other.some(s=>whatIfSame(s,item)));
     return items.length+' saved'+(different.length?' · '+different[0].name:'');
    };
    review.querySelector('[data-keep=here]').textContent='This device'+(list?' · '+summary(local,remote):'');
    review.querySelector('[data-keep=there]').textContent='Other device'+(list?' · '+summary(remote,local):'');
   }else{
    review.querySelector('span').textContent=layout?'Rows changed on both devices. Which set should sync?':
     label+' changed on both devices. Which amount should sync?';
    const count=rows=>(rows||fields).length+' rows';
    review.querySelector('[data-keep=here]').textContent='This device · '+(layout?count(store.layout):amount(value));
    review.querySelector('[data-keep=there]').textContent='Other device · '+(layout?count(store.remoteLayout):amount(store.remoteValue(index)));
   }
  }
  if(!store.ready){
   if(store.offline)info.textContent='Waiting for your saved amounts. Reconnect to continue.';
   return;
  }
  if(!ready)return;
  const state={working:store.working,original:store.original,scenarios:store.scenarios,seq};
  const stamp=JSON.stringify(state);
  if(last!==stamp){last=stamp;port.postMessage(state)}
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
  seq=msg.seq;
  if(msg.op==='scenario'){
   const {action,id,name}=msg;
   const current=id==='original'?store.original:store.scenarios.find(s=>s.id===id);
   let error;
   if((action==='load'||action==='save')&&!whatIfSame(store.working,msg.before))
    error='The working copy changed. Cancel and check the latest amounts first.';
   else if(action!=='save'&&(!current||!whatIfSame(current,msg.previous)))
    error='This scenario changed. Cancel and check the latest version first.';
   else if(action==='save')error=store.saveScenario(id,name);
   else if(action==='rename')error=store.renameScenario(id,name);
   else if(action==='delete')error=store.deleteScenario(id);
   else if(action==='load')error=store.loadScenario(id);
   else error='Unknown action.';
   if(error)port.postMessage({seq,error});
  }else if(msg.op==='layout'){
   // Avoid silently replacing changes received while the editor was open.
   if(JSON.stringify(msg.before)!==JSON.stringify(store.layout)||!store.setLayout(msg.layout)){
    port.postMessage({seq,error:'Check your row names and try again. If rows changed elsewhere, cancel and reopen the editor.'});
   }
  }else if(msg.op==='reset')store.reset();
  else if(msg.op==='edit'&&store.valid(msg.index,msg.value))store.edit(msg.index,msg.value);
  paint(store);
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
  if(keep&&active()&&!review.hidden)session.store.resolve(JSON.parse(review.dataset.index),keep==='here');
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
