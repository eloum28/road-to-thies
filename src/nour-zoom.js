// Scale only the reading text. Keep each slider's base value intact.
function adjustZoom(delta){
 pref.zoom=delta?Math.max(75,Math.min(400,pref.zoom+delta)):100;
 $('zoomValue').textContent=pref.zoom+'%';
 setStyle();
 put('prefs',pref)
}

function enableReadingZoom(){
 let gesture,frame;
 const distance=(a,b)=>Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY);
 function consume(event){
  if(event.cancelable)event.preventDefault();
  // A touchmove reaching the manual scrolling handler releases audio follow.
  event.stopPropagation()
 }
 function start(event){
  const touches=event.touches;
  if(touches.length===1){
   if(gesture)finish();
   gesture=null;return
  }
  if(gesture){consume(event);finish();return}
  if(touches.length!==2||view!=='read'||sheet.open)return;
  const [a,b]=touches;
  if(![a,b].every(touch=>touch.target.closest('#verses,.basmala')))return;
  const span=distance(a,b);
  if(span<1)return;
  consume(event);
  const x=(a.clientX+b.clientX)/2,y=(a.clientY+b.clientY)/2;
  const anchor=document.elementFromPoint(x,y)?.closest('.paired,[data-word],.translation,.interlinear,.ar-line,.piece,.ayah,.basmala')||a.target;
  const rect=anchor.getBoundingClientRect();
  // Al-Baqarah has thousands of words. Only reflow the nearby verses
  // while fingers move, then apply the final percentage to the full text.
  const preview=[...page.querySelectorAll('.ayah,.basmala,#verses.flow')].filter(el=>{
   const r=el.getBoundingClientRect();
   return r.bottom>-innerHeight&&r.top<2*innerHeight
  });
  gesture={span,anchor,preview,y,fraction:(y-rect.top)/(rect.height||1),base:pref.zoom,next:pref.zoom}
 }
 function apply(commit){
  frame=0;
  if(!gesture||gesture.done)return;
  const {anchor,y,fraction,next,preview}=gesture;
  if(commit){
   for(const el of preview)el.style.removeProperty('--reading-scale');
   $('readerbar')?.removeAttribute('data-zoom')
  }
  if(!anchor.isConnected||!gesture.moved)return;
  // The media clock already repositions the recited passage on resize.
  // For independent reading, keep the text between the fingers in place.
  if(!jumpMotion)releaseJump();
  if(commit){
   pref.zoom=next;
   document.documentElement.style.setProperty('--reading-scale',next/100)
  }else{
   $('readerbar').dataset.zoom=next+'%';
   for(const el of preview)el.style.setProperty('--reading-scale',next/100)
  }
  if(!jumpMotion){
   const rect=anchor.getBoundingClientRect();
   scrollBy(0,rect.top+fraction*rect.height-y);
   prevScroll=scrollY
  }
 }
 function move(event){
  if(!gesture)return;
  consume(event);
  if(gesture.done||event.touches.length!==2)return;
  const span=distance(...event.touches);
  if(!gesture.moved&&Math.abs(span-gesture.span)<4)return;
  gesture.moved=true;
  gesture.next=Math.max(75,Math.min(400,Math.round(gesture.base*span/gesture.span)));
  if(!frame)frame=requestAnimationFrame(()=>apply(false))
 }
 function finish(){
  if(gesture.done)return;
  if(frame)cancelAnimationFrame(frame);
  apply(true);
  gesture.done=true;
  if(pref.zoom!==gesture.base)put('prefs',pref)
 }
 function end(event){
  if(!gesture)return;
  consume(event);
  finish();
  // Keep a trailing finger from tapping a word or canceling follow.
  if(!event.touches.length)gesture=null
 }
 for(const [type,fn] of Object.entries({touchstart:start,touchmove:move,touchend:end,touchcancel:end})){
  page.addEventListener(type,fn,{passive:false})
 }
}
enableReadingZoom();
