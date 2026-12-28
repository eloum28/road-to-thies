// The private release is owner-scoped and PIN-gated. This build contains only
// its fingerprint and the host protocol. No session or device key crosses it.
// Persist a full HTTPS link for older clients. Current clients launch the
// same hash in this tab so the unlocked session stays with the planner.
function solarAddress(url){
 if(/^https:\/\/thies-solar-[a-z0-9-]+\.[a-z0-9-]+\.chatgpt\.site\/?$/i.test(url))
  return 'https://tm.gestionimo.com/#solar';
 return url;
}
function solarURL(url){
 if(!window.tmPin||!cloudUser)return url;
 return solarAddress(url)==='https://tm.gestionimo.com/#solar'?'#solar':url;
}
function solarLinked(){
 return !!(window.tmPin&&cloudUser&&homeLinks().some(link=>solarURL(link.url)==='#solar'));
}
function solarEditing(){return !!solarHost?.editing}
let solarHost=null;
function solarOpen(){
 return view==='solar'&&cloudUser?.id&&cloudClient&&window.tmPin&&!window.tmPin.locked&&
  !document.documentElement.hasAttribute('data-tm-locked');
}
function solarClose(){
 const old=solarHost;solarHost=null;
 if(!old)return;
 clearTimeout(old.timer);old.port?.close();
 if(old.frame){old.frame.onload=null;old.frame.remove()}
}
function solarResume(){
 if(!solarOpen())return;
 if(!solarHost||solarHost.id!==cloudUser.id||!solarHost.pane.isConnected)void mountSolar();
 else solarHost.port?.postMessage({event:'resume'});
}
function solarActive(host){
 return solarOpen()&&host===solarHost&&host.id===cloudUser.id&&host.pane.isConnected;
}
async function solarHTML(data){
 if(typeof data!=='string'||data.length>1600000)throw Error('Invalid release');
 const bytes=Uint8Array.from(atob(data),c=>c.charCodeAt(0));
 const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
 if(hash!=='11b19e2c6b08ff014d8afdedb6b1c34c0356dfa928069f27303ffae6ff0596c6')throw Error('Unknown release');
 const plain=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
 const html=await new Response(plain).text();
 const adapter=/*solar-frame*/;
 return html.replace('<!--solar-adapter-->',()=>'<script>'+adapter+'<\/script>');
}
function solarFailure(host){
 if(!solarActive(host))return;
 solarClose();
 host.pane.innerHTML='<div class="solarInfo"><h2>Solar planner</h2><p>Could not load the private planner. Check your connection and try again. Your saved plan is unchanged.</p><button class="primary">Try again</button><a href="#roadmap">Notebook</a></div>';
 host.pane.querySelector('button').onclick=solarResume;
}
async function solarMessage(host,msg){
 if(!solarActive(host)||!msg)return;
 if(msg.op==='activity'){window.tmPin.activity();return}
 if(msg.op==='editing'){host.editing=!!msg.editing;return}
 if(msg.op==='apps'){location.hash='apps';return}
 if(msg.op==='ready'){
  clearTimeout(host.timer);
  host.frame.hidden=false;
  host.pane.querySelector('.solarInfo')?.remove();
  return;
 }
 const {ticket,op}=msg;
 if(!Number.isSafeInteger(ticket)||ticket<1)return;
 try{
  let result;
  if(op==='open')result=pinCache.getItem(host.key);
  else if(op==='cache'){
   if(typeof msg.raw!=='string'||msg.raw.length>3500000)throw Error();
   pinCache.setItem(host.key,msg.raw);
   await pinCache.flush();
  }else if(op==='read')result=await host.api.read();
  else if(op==='write'){
   const {plan,rev}=msg;
   if(!Number.isSafeInteger(rev)||rev<0||plan?.version!==3||!Array.isArray(plan.checked)||
      !Array.isArray(plan.notes)||!Array.isArray(plan.log)||JSON.stringify(plan).length>1000000)throw Error();
   result=await host.api.write(plan,rev);
  }else return;
  if(solarActive(host))host.port.postMessage({ticket,ok:true,result});
 }catch{
  if(solarActive(host))host.port.postMessage({ticket,ok:false});
 }
}
async function mountSolar(){
 if(!solarOpen())return;
 solarClose();
 const id=cloudUser.id;
 const pane=document.createElement('section');
 pane.className='solarPane';
 pane.innerHTML='<div class="solarInfo" role="status">Opening your solar planner…</div>';
 $('#page').replaceChildren(pane);
 const host=solarHost={pane,id,key:storeKey+'.solar.'+id,api:workspaceTransport(cloudClient,id,'thies-solar')};
 host.timer=setTimeout(()=>solarFailure(host),30000);
 try{
  const row=await workspaceTransport(cloudClient,id,'solar-bundle-v1').read();
  if(!solarActive(host))return;
  const html=await solarHTML(row?.payload?.gzip);
  if(!solarActive(host))return;
  const frame=host.frame=document.createElement('iframe');
  frame.title='Thiès Solar planner';frame.hidden=true;
  frame.setAttribute('sandbox','allow-scripts allow-downloads allow-modals allow-popups allow-popups-to-escape-sandbox');
  frame.referrerPolicy='no-referrer';
  frame.onload=()=>{
   if(!solarActive(host)||host.port)return;
   const {port1,port2}=new MessageChannel();
   host.port=port1;
   port1.onmessage=e=>void solarMessage(host,e.data);
   // The sandbox has an opaque origin. Only transfer a dedicated capability
   // to this exact frame. All data operations use the private channel above.
   frame.contentWindow.postMessage('tm-solar-connect','*',[port2]);
  };
  frame.srcdoc=html;
  pane.appendChild(frame);
 }catch{solarFailure(host)}
}
