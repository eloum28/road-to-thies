// A read-only, account-specific release. The bookmark controls discovery.
// Never send the editor, credentials or a storage API to the calculator.
function whatIfLink(){
 if(!window.tmPin||!cloudUser?.id||homeState?.id!==cloudUser.id)return '';
 return homeLinks().find(l=>l.group==='Quick'&&
  /^https:\/\/tm-what-if-notes\.[a-z0-9-]+\.chatgpt\.site\/$/i.test(l.url))?.url||'';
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
 // Only send activity and close signals out of the opaque, offline frame.
 const policy=`<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">`;
 const activity=`<script>
  for(const type of ['pointerdown','keydown','wheel','input','touchstart'])
   addEventListener(type,e=>{
    if(e.isTrusted)parent.postMessage(e.key==='Escape'?'calculator-close':'calculator-activity','*');
   },{passive:true,capture:true});
 <\/script>`;
 return html.replace('<head>','<head>'+policy).replace('</body>',activity+'</body>');
}
async function openWhatIf(){
 const url=whatIfLink(),id=cloudUser?.id;
 const allowed=()=>view==='roadmap'&&id===cloudUser?.id&&!window.tmPin?.locked&&
  !document.documentElement.hasAttribute('data-tm-locked')&&url===whatIfLink();
 if(!url||!allowed()||$('#whatIfDialog'))return;
 endDictation();
 const dialog=document.createElement('dialog');
 dialog.id='whatIfDialog';
 dialog.setAttribute('data-hosted','');
 dialog.setAttribute('aria-label','What-If Calculator');
 dialog.innerHTML='<button id="whatIfClose" type="button">'+icon('next',18)+'Back to Notebook</button>'+
  '<p role="status">Opening calculator…</p>';
 const info=dialog.querySelector('p');
 const active=()=>dialog.open&&dialog.isConnected&&allowed();
 const frame=document.createElement('iframe');
 frame.title='What-If Calculator';
 frame.setAttribute('sandbox','allow-scripts');
 frame.referrerPolicy='no-referrer';
 function receive(event){
  if(!frame.isConnected||event.source!==frame.contentWindow||!active())return;
  if(event.data==='calculator-activity')window.tmPin.activity();
  if(event.data==='calculator-close')dismissWhatIf();
 }
 dialog.onclose=()=>{window.removeEventListener('message',receive);dialog.remove()};
 dialog.querySelector('button').onclick=dismissWhatIf;
 document.body.append(dialog);
 dialog.showModal();
 try{
  const row=await workspaceTransport(cloudClient,id,'what-if-v1').read();
  if(!active())return;
  const html=await whatIfDocument(row?.payload?.html);
  if(!active())return;
  window.addEventListener('message',receive);
  frame.srcdoc=html;
  info.replaceWith(frame);
 }catch{
  if(active())info.innerHTML='Could not load the calculator here. <a '+homeHref(url)+'>Open in a new tab</a>';
 }
}
