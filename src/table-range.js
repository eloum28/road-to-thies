import {copyFormula} from './table-math.mjs';

// The anchor is the cell being edited. The opposite corner can move freely
// without moving the caret or feeding another cell's value into the formula bar.
export function installRange({table,control,address,at,warn,select,changed}){
 const view=table.parentElement,dialog=view.closest('dialog');
 const label=dialog.querySelector('.gridFormula b');
 const pick=control('range'),down=control('down'),undo=control('undoFill');
 pick.title='Select a cell, then choose the opposite corner of the range';
 down.title='Fill the selected cells from the top row (Ctrl+D)';
 down.setAttribute('aria-keyshortcuts','Control+D Meta+D');
 label.setAttribute('aria-live','polite');
 view.insertAdjacentHTML('beforeend','<div class="gridSelection" aria-hidden="true"><span class="gridHandle" title="Drag down to fill"></span></div><div class="gridPreview" hidden></div>');
 const frame=view.querySelector('.gridSelection'),handle=frame.firstChild,preview=view.querySelector('.gridPreview');
 let row,col,endRow,endCol,gesture,scrollFrame,previous;
 const multiple=()=>row!==endRow||col!==endCol;
 const bounds=()=>({top:Math.min(row,endRow),bottom:Math.max(row,endRow),left:Math.min(col,endCol),right:Math.max(col,endCol)});
 const cell=(r,c)=>table.rows[r+1].cells[c+1];
 const name=({top,bottom,left,right})=>address(top,left)+(top===bottom&&left===right?'':':'+address(bottom,right));
 function place(el,{top,bottom,left,right}){
  const a=cell(top,left),b=cell(bottom,right);
  Object.assign(el.style,{left:a.offsetLeft+'px',top:a.offsetTop+'px',
   width:b.offsetLeft+b.offsetWidth-a.offsetLeft+'px',height:b.offsetTop+b.offsetHeight-a.offsetTop+'px'});
 }
 const layout=()=>place(frame,bounds());
 const observer=new ResizeObserver(layout);
 observer.observe(table);
 function refresh(){
  const area=bounds();
  let hasSource=false;
  for(let x=area.left;x<=area.right;x++){
   const source=at(area.top,x);
   if(!source.locked&&source.value!=='')hasSource=true;
  }
  handle.hidden=!hasSource||area.bottom>=table.rows.length-2;
  down.disabled=!hasSource||area.top===area.bottom;
 }
 function extend(r,c){
  endRow=r;endCol=c;
  const area=bounds();
  label.textContent=name(area);
  frame.classList.toggle('multiple',multiple());
  for(const th of table.querySelectorAll('.gridAxis'))th.classList.remove('gridAxis');
  for(let i=area.top;i<=area.bottom;i++)table.rows[i+1].cells[0].classList.add('gridAxis');
  for(let i=area.left;i<=area.right;i++)table.rows[0].cells[i+1].classList.add('gridAxis');
  refresh();place(frame,area);
 }
 function arm(on){
  view.classList.toggle('picking',on);
  pick.setAttribute('aria-pressed',String(on));
  pick.textContent=on?'Tap last cell':'Select range';
 }
 function reset(r,c){row=r;col=c;arm(false);extend(r,c)}
 function forgetUndo(){previous=null;undo.hidden=true}
 // Prepare the entire operation before changing the draft, so a protected
 // attachment, a cancelled overwrite or the note limit never leaves a partial fill.
 function fillThrough(last){
  const area=bounds(),{top,bottom,left,right}=area;
  // Fill down uses the first selected row. Dragging the handle repeats
  // the selected block below it and leaves all the source rows untouched.
  const height=last>bottom?bottom-top+1:1;
  const edits=[];
  let replace=0,size=0;
  for(let y=top+height;y<=last;y++)for(let x=left;x<=right;x++){
   const sourceRow=top+(y-top)%height;
   const source=at(sourceRow,x),target=at(y,x);
   if(source.locked||target.locked){warn('Choose a range without attachments.');return}
   if(source.value==='')continue;
   const value=copyFormula(source.value,y-sourceRow);
   if(target.value===value)continue;
   size+=value.length;
   if(size>20000){warn('Choose fewer rows to stay within the note size limit.');return}
   if(target.value!=='')replace++;
   edits.push({target,value,old:target.value});
  }
  if(replace&&!confirm('Fill '+name({...area,top:top+height,bottom:last})+' and replace '+replace+' existing '+(replace===1?'cell':'cells')+'?'))return;
  if(edits.length){
   for(const {target,value} of edits)target.value=value;
   previous=edits;undo.hidden=false;changed();
  }
  warn('');
  if(last>bottom&&row!==top){
   if(table.contains(document.activeElement))document.activeElement.blur();
   select(top,left);extend(last,right);
  }else extend(row===top?last:top,endCol);
 }
 pick.onclick=()=>arm(!view.classList.contains('picking'));
 down.onclick=()=>{arm(false);fillThrough(bounds().bottom)};
 undo.onclick=()=>{
  if(!previous)return;
  for(const {target,old} of previous)target.value=old;
  forgetUndo();warn('');changed();refresh();
 };
 dialog.addEventListener('keydown',e=>{
  if(e.isComposing||e.altKey)return;
  if((e.ctrlKey||e.metaKey)&&!e.shiftKey&&e.key.toLowerCase()==='d'&&multiple()){
   e.preventDefault();if(!down.disabled)down.click();return;
  }
  if(!table.contains(e.target)||!e.shiftKey||e.ctrlKey||e.metaKey)return;
  const step={ArrowUp:[-1,0],ArrowDown:[1,0],ArrowLeft:[0,-1],ArrowRight:[0,1]}[e.key];
  if(!step)return;
  e.preventDefault();
  const r=endRow+step[0],c=endCol+step[1];
  if(r<0||c<0||r>=table.rows.length-1||c>=table.rows[0].cells.length-1)return;
  extend(r,c);
  cell(r,c).scrollIntoView({block:'nearest',inline:'nearest'});
 });

 // Pointer capture keeps the gesture alive beyond the viewport. Hit-test
 // inside the data area so pinned headers never become fill destinations.
 function track(){
  cancelAnimationFrame(scrollFrame);
  const g=gesture;
  if(!g||!dialog.open||!view.clientWidth)return;
  const box=view.getBoundingClientRect(),corner=table.rows[0].cells[0].getBoundingClientRect();
  const left=corner.right+1,top=corner.bottom+1,right=box.left+view.clientWidth-2,bottom=box.top+view.clientHeight-2;
  const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
  const x=clamp(g.x,left,right),y=clamp(g.y,top,Math.min(bottom,table.getBoundingClientRect().bottom-2));
  const td=document.elementFromPoint(x,y)?.closest('td');
  if(td&&table.contains(td)){
   const r=td.parentNode.rowIndex-1,c=td.cellIndex-1;
   if(g.fill){
    const area=bounds();
    g.last=Math.max(area.bottom,r);
    preview.hidden=g.last===area.bottom;
    if(!preview.hidden)place(preview,{...area,top:area.bottom+1,bottom:g.last});
    label.textContent=name({...area,bottom:g.last});
   }else if(r!==endRow||c!==endCol)extend(r,c);
  }
  const dx=g.fill?0:g.x<left?-16:g.x>right?16:0,dy=g.y<top?-14:g.y>bottom?14:0;
  if(!dx&&!dy)return;
  const sx=view.scrollLeft,sy=view.scrollTop;
  view.scrollBy(dx,dy);
  if(view.scrollLeft!==sx||view.scrollTop!==sy)scrollFrame=requestAnimationFrame(track);
 }
 view.onpointerdown=e=>{
  if(e.button!==0||!e.isPrimary||gesture)return;
  const fill=e.target===handle,td=e.target.closest('td');
  const extendPick=e.shiftKey||view.classList.contains('picking');
  if(!fill&&(!td||!table.contains(td)))return;
  if(fill||extendPick){
   e.preventDefault();
   if(!fill)extend(td.parentNode.rowIndex-1,td.cellIndex-1);
  }else{
   if(td===cell(row,col)&&multiple())reset(row,col);
   if(e.pointerType==='touch')return; // Keep normal swipes available for scrolling.
  }
  gesture={fill,id:e.pointerId,x:e.clientX,y:e.clientY,owner:e.target};
  e.target.setPointerCapture(e.pointerId);
  view.classList.add('tracking');
 };
 view.ondragstart=e=>e.preventDefault();
 view.onpointermove=e=>{
  if(gesture?.id!==e.pointerId)return;
  gesture.x=e.clientX;gesture.y=e.clientY;track();
 };
 function stop(apply){
  const g=gesture;
  gesture=null;cancelAnimationFrame(scrollFrame);arm(false);
  if(!g)return;
  view.classList.remove('tracking');
  if(g.owner.hasPointerCapture(g.id))g.owner.releasePointerCapture(g.id);
  preview.hidden=true;label.textContent=name(bounds());
  if(apply&&g.fill&&g.last>bounds().bottom&&dialog.open&&view.clientWidth&&!window.tmPin?.locked)fillThrough(g.last);
 }
 view.onpointerup=e=>{if(gesture?.id===e.pointerId)stop(true)};
 view.onlostpointercapture=view.onpointercancel=e=>{if(gesture?.id===e.pointerId)stop(false)};
 function cancel(){
  if(!gesture&&!view.classList.contains('picking'))return false;
  stop(false);return true;
 }
 function destroy(){observer.disconnect();stop(false)}
 return {reset,refresh,layout,multiple,forgetUndo,cancel,destroy};
}
