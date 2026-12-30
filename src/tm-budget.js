// The application release and journal are private, separate account rows.
// The isolated application receives only a journal port, never a cloud session.
function tmBudgetUnlocked(id){
 return !!id&&cloudUser?.id===id&&!!tmBudgetLink()&&
  !document.documentElement.hasAttribute('data-tm-locked');
}
function tmBudgetReady(){
 if(view==='roadmap'&&location.hash==='#tm-budget'&&$('#noteTmBudget')&&!$('#tmBudgetDialog'))
  void openTmBudget();
}
function dismissTmBudget(){
 const dialog=$('#tmBudgetDialog');
 if(dialog){dialog.dispose?.();dialog.close();dialog.remove()}
}
async function tmBudgetDocument(gzip){
 if(typeof gzip!=='string'||gzip.length>300000)throw Error('Missing budget app');
 const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(gzip));
 const hex=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
 if(hex!=='4421b646538696d3ead9c9e745c437fee86bb1b6798c8140b0296d9f04974e11')throw Error('Unknown budget release');
 const bytes=Uint8Array.from(atob(gzip),c=>c.charCodeAt(0));
 const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
 const html=await new Response(stream).text();
 const policy=`<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">`;
 return html.replace('<head>','<head>'+policy);
}

// A single compare-and-swap guards a complete journal append. Never initialize
// an absent private journal as an empty account or overwrite a newer revision.
function tmBudgetJournal(transport,active){
 const check=()=>{if(!active())throw Error('Budget closed')};
 let cache;
 async function load(){
  check();
  const row=await transport.read(cache?.revision||0);
  check();
  if(row&&(!cache||row.revision>cache.revision)){
   const list=row.payload?.entries;
   if(row.payload?.format!==1||!Array.isArray(list)||
      !list.every((e,i)=>e?.seq===i+1&&e.nonce&&e.change?.type&&e.saved)||
      list.length<(cache?.payload.entries.length||0))throw Error('Invalid journal');
   cache=row;
  }
  if(!cache)throw Error('Missing journal');
  return cache;
 }
 // Database JSON can reorder keys between an append and its retry.
 function same(a,b){
  if(a===b)return true;
  if(!a||!b||typeof a!=='object'||typeof b!=='object'||Array.isArray(a)!==Array.isArray(b))return false;
  const keys=Object.keys(a);
  return keys.length===Object.keys(b).length&&keys.every(k=>Object.hasOwn(b,k)&&same(a[k],b[k]));
 }
 const conflict={status:409};
 const success=data=>({status:200,data});
 function receipt(list,nonce,change){
  const prior=list.find(e=>e.nonce===nonce);
  return prior&&same(prior.change,change)?success(prior):conflict;
 }
 return async function request({op,after,base,nonce,change}){
  if(op==='read'&&Number.isSafeInteger(after)&&after>=0){
   const list=(await load()).payload.entries;
   if(after>list.length)throw Error('Missing entries');
   return success({entries:list.slice(after,after+250),more:list.length>after+250});
  }
  if(op!=='append'||!Number.isSafeInteger(base)||base<0||typeof nonce!=='string'||
     !/^[a-zA-Z0-9-]{1,64}$/.test(nonce)||typeof change?.type!=='string'||
     JSON.stringify(change).length>85000)throw Error('Invalid entry');
  const row=await load();
  const list=row.payload.entries;
  if(base!==list.length||list.some(e=>e.nonce===nonce))return receipt(list,nonce,change);
  const entry={seq:base+1,change,nonce,saved:new Date().toISOString()};
  const payload={...row.payload,entries:list.concat(entry)};
  check();
  const result=await transport.write(payload,row.revision);
  check();
  if(!result)return receipt((await load()).payload.entries,nonce,change);
  if(result.revision>cache.revision)cache={revision:result.revision,payload};
  return success(entry);
 };
}
async function openTmBudget(){
 const id=cloudUser?.id;
 if(view!=='roadmap'||!tmBudgetUnlocked(id)||$('#tmBudgetDialog'))return;
 const link=tmBudgetLink();
 endDictation();
 const dialog=document.createElement('dialog');
 dialog.id='tmBudgetDialog';
 dialog.setAttribute('data-hosted','');
 dialog.setAttribute('aria-label','TM Budget');
 dialog.innerHTML='<div class="tmBudgetBar"><button type="button">'+icon('next',18)+'Back to Notebook</button>'+
  '<span role="status"></span></div><p>Opening TM Budget…</p>';
 const info=dialog.querySelector('p'),status=dialog.querySelector('span'),close=dialog.querySelector('button');
 const active=()=>dialog.open&&dialog.isConnected&&view==='roadmap'&&tmBudgetUnlocked(id)&&tmBudgetLink()===link;
 const frame=document.createElement('iframe');
 frame.title='TM Budget';frame.hidden=true;
 frame.setAttribute('sandbox','allow-scripts');
 frame.referrerPolicy='no-referrer';
 let port,timer,saving=false;
 dialog.dispose=()=>{clearTimeout(timer);port?.close();frame.remove()};
 function back(){
  if(saving)return;
  if(location.hash==='#tm-budget')history.replaceState(history.state,'','#roadmap');
  dismissTmBudget();
 }
 function failed(){
  if(!active())return;
  dialog.dispose();
  info.hidden=false;
  info.innerHTML='Could not open your saved budget. <button type="button" class="link">Try again</button>';
  info.querySelector('button').onclick=()=>{dismissTmBudget();void openTmBudget()};
 }
 dialog.oncancel=e=>{e.preventDefault();back()};
 close.onclick=back;
 document.body.append(dialog);
 dialog.showModal();
 if(location.hash==='#roadmap')history.replaceState(history.state,'','#tm-budget');
 try{
  const journal=tmBudgetJournal(workspaceTransport(cloudClient,id,'tm-budget-journal'),active);
  const row=await workspaceTransport(cloudClient,id,'tm-budget-v1').read();
  if(!active())return;
  const html=await tmBudgetDocument(row?.payload?.gzip);
  if(!active())return;
  frame.onload=()=>{
   if(!active()||port)return;
   const channel=new MessageChannel();
   port=channel.port1;
   port.onmessage=async({data:msg})=>{
    if(!active()||!msg)return;
    if(msg.op==='ready'){clearTimeout(timer);frame.hidden=false;info.hidden=true;return}
    if(msg.op==='activity'){window.tmPin.activity();return}
    if(msg.op==='back'){back();return}
    if(!Number.isSafeInteger(msg.id)||!['read','append'].includes(msg.op))return;
    const write=msg.op==='append';
    if(write&&saving){port.postMessage({id:msg.id,status:409});return}
    if(write){saving=true;close.disabled=true;status.textContent='Saving…'}
    try{
     const reply=await journal(msg);
     if(active())port.postMessage({id:msg.id,...reply});
    }catch{
     if(active())port.postMessage({id:msg.id,status:503});
    }finally{
     if(write){saving=false;close.disabled=false;status.textContent=''}
    }
   };
   frame.contentWindow.postMessage('tm-budget-connect','*',[channel.port2]);
  };
  timer=setTimeout(failed,12000);
  frame.srcdoc=html;dialog.append(frame);
 }catch{failed()}
}
