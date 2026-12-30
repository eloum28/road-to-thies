// Expand the existing reader in place. Reparenting its iframe would reload the
// chapter. A dialog cannot itself request native fullscreen, so ask on the root.
function nourFullscreen(container,button){
 const doc=document,root=doc.documentElement;
 const request=root.requestFullscreen||root.webkitRequestFullscreen;
 const exit=doc.exitFullscreen||doc.webkitExitFullscreen;
 const current=()=>doc.fullscreenElement||doc.webkitFullscreenElement;
 let expanded=false,owned=false,pending=false,closed=false;
 function render(on){
  expanded=on;
  container.classList.toggle('nourExpanded',on);
  const label=on?'Exit full screen':'Full screen';
  const path=on?'M9 3v6H3m12-6v6h6M9 21v-6H3m12 6v-6h6':'M3 9V3h6m6 0h6v6M3 15v6h6m6 0h6v-6';
  button.title=label;
  button.setAttribute('aria-label',label);
  button.innerHTML='<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+path+'"/></svg><span>'+label+'</span>';
 }
 function leave(){
  if(!owned||current()!==root)return;
  owned=false;
  try{Promise.resolve(exit.call(doc)).catch(()=>{})}catch{}
 }
 function changed(){
  if(current()===root&&pending)owned=true;
  if(owned&&current()!==root){
   owned=false;
   if(expanded)render(false);
  }
  if(!expanded)leave();
 }
 async function toggle(){
  if(closed)return;
  if(expanded){render(false);leave();return}
  render(true);
  // A denied or unavailable Fullscreen API still yields a full-window reader.
  if(pending||current()||!request||!exit)return;
  pending=true;
  try{
   await request.call(root);
   changed();
  }catch{/* Keep the full-window layout. */}
  finally{pending=false}
 }
 function escape(e){
  if(!expanded||e.defaultPrevented||e.cancelable===false)return;
  if(e.type==='cancel'){
   if(e.target!==container)return;
  }else{
   if(e.key!=='Escape'||e.isComposing)return;
   const nested=e.target.closest?.('dialog[open]');
   if(nested&&nested!==container)return;
  }
  e.preventDefault();
  e.stopImmediatePropagation();
  void toggle();
 }
 render(false);button.hidden=false;
 button.addEventListener('click',toggle);
 container.addEventListener('keydown',escape);
 container.addEventListener('cancel',escape,true);
 doc.addEventListener('fullscreenchange',changed);
 doc.addEventListener('webkitfullscreenchange',changed);
 return ()=>{
  if(closed)return;
  closed=true;
  button.removeEventListener('click',toggle);
  container.removeEventListener('keydown',escape);
  container.removeEventListener('cancel',escape,true);
  doc.removeEventListener('fullscreenchange',changed);
  doc.removeEventListener('webkitfullscreenchange',changed);
  render(false);button.hidden=true;leave();
 };
}
