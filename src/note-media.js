import {installTables,plainTables} from './note-tables.js';
import Quill from 'quill/core.js';
import {EmbedBlot} from 'parchment';
import Delta from 'quill-delta';

const wraps=flow=>flow==='left'||flow==='right';
function pictureFlow(media){
 return wraps(media.flow)?media.flow:media.flow==='position'?'position':'center';
}
const records=new WeakMap();
export class Media extends EmbedBlot {
 static blotName='media';
 static tagName='SPAN';
 static className='note-media';
 static create(value){
  const node=super.create();
  records.set(node,value);
  node.contentEditable='false'; node.tabIndex=0;node.setAttribute('role','button');
  node.draggable=false;
  if(value.data.startsWith('data:image/')){
   const img=document.createElement('img');
   img.dataset.flow=pictureFlow(value);img.src=value.data;img.draggable=false;img.alt=value.name;
   img.style.width=value.width+'%';
   if(value.flow==='position')img.style.marginLeft=Math.min(100-value.width,value.left||0)+'%';
   node.append(img);
   node.title='Drag to move. Select a corner to resize.';
  }else{node.textContent='📎 '+value.name;node.title='View attachment options'}
  return node;
 }
 static value(node){return records.get(node)}
}

function canvas(w,h){
 const c=document.createElement('canvas');
 c.width=w;c.height=h;return c;
}
function encode(c){
 const data=c.toDataURL('image/webp',.89);
 if(data.length>3000000)throw Error('This image is too large. Try a smaller picture.');
 return data;
}
export async function prepare(file){
 const name=file.name.slice(0,180)||'Attachment';
 if(/^image\/(jpeg|png|webp|gif|bmp|avif)$/i.test(file.type)){
  if(file.size>30000000)throw Error('Choose a picture under 30 MB.');
  const img=await createImageBitmap(file);
  const scale=Math.min(1,2000/Math.max(img.width,img.height));
  const c=canvas(Math.max(1,Math.round(img.width*scale)),Math.max(1,Math.round(img.height*scale)));
  c.getContext('2d').drawImage(img,0,0,c.width,c.height);img.close();
  return {data:encode(c),name,width:100};
 }
 if(!file.size||file.size>2000000)throw Error('Choose a nonempty file up to 2 MB.');
 const data=await new Promise((resolve,reject)=>{
  const reader=new FileReader();reader.onload=()=>resolve(reader.result);
  reader.onerror=()=>reject(Error('File could not be read.'));
  reader.readAsDataURL(file.slice(0,file.size,'application/octet-stream'));
 });
 return {name,data,width:100};
}

export function attachTools(q,bar,selection,planSize){
 const root=q.root;
 bar.insertAdjacentHTML('beforeend','<button type="button" id="noteAttach">＋ Picture or file</button><input type="file" multiple hidden id="noteUpload">');
 bar.insertAdjacentHTML('afterbegin','<button type="button" data-history="undo">↶ Undo</button><button type="button" data-history="redo">↷ Redo</button>');
 const historyButtons=Array.from(bar.querySelectorAll('[data-history]'));
 const updateHistory=()=>historyButtons.forEach(btn=>btn.disabled=!q.history.stack[btn.dataset.history].length);
 for(const button of historyButtons)button.onclick=()=>{
  q.focus({preventScroll:true});q.history[button.dataset.history]();updateHistory();
 };
 updateHistory();q.on('text-change',updateHistory);
 const picker=bar.querySelector('#noteUpload');
 const status=document.createElement('small');
 status.setAttribute('role','status');bar.after(status);
 const hint='Select a cell for Edit table, or a picture to wrap, resize or edit it. Other files up to 2 MB.';
 status.textContent=hint;
 const warn=e=>{status.classList.add('noteWarning');status.textContent=e.message||'Could not add this item.'};
 function replace(range,delta){
  const {index,length}=range;
  if(q.getLength()-1+delta.length()-length>20000)throw Error('Paste is too long for this note. Try a smaller selection.');
  const change=JSON.stringify(delta.ops).length-JSON.stringify(q.getContents(index,length).ops).length;
  if(change>0 && planSize()+change>4000000)throw Error('Notebook storage is nearly full. Save a backup and remove an attachment before adding more.');
  q.history.cutoff();
  q.updateContents(new Delta().retain(index).delete(length).concat(delta),'user');
  q.history.cutoff();q.setSelection(index+delta.length(),0,'silent');
  status.classList.remove('noteWarning');status.textContent=hint;
 }
 installTables(q,bar,selection,replace,warn);
 let version=0;
 q.on('text-change',()=>version++);
 async function insert(range,files,html='',text=''){
  const before=version;
  try{
   const d=new Delta();
   const line=q.getLine(range.index)[0];

   function add(media){
    if(!media.data.startsWith('data:image/')){d.insert({media}).insert('\n');return}
    d.insert({media:{...media,flow:'block'}});

   }
   if(files.length){
    status.textContent='Adding…';
    for(const file of files){
     add(await prepare(file));
     if(JSON.stringify(d.ops).length>4000000)throw Error('Try fewer or smaller attachments.');
    }
   }
   if(html){
    // Keep links and formatting. Never load remote images or embed active HTML.
    const template=document.createElement('template');template.innerHTML=html;
    template.content.querySelectorAll('script,style,iframe,object,embed,video,audio,svg,link,meta,base,source,.note-media:not(:has(img))').forEach(n=>n.remove());
    for(const img of template.content.querySelectorAll('img')){
     const src=img.getAttribute('src')||'';
     if(!files.length&&/^data:image\/(png|jpeg|webp|gif);base64,/i.test(src)){
      const blob=await (await fetch(src)).blob();
      add(await prepare(new File([blob],'Picture',{type:blob.type})));
      img.remove();
     }else img.replaceWith(!files.length&&/^https?:\/\//i.test(src)?src:'');
    }
    template.content.querySelectorAll('.note-media').forEach(n=>n.remove());
    template.content.querySelectorAll('a').forEach(a=>{if(!/^https?:\/\//i.test(a.getAttribute('href')||''))a.removeAttribute('href')});
    html=template.innerHTML;
   }
   if(html||text){
    const part=!html&&/^https?:\/\/[^\s]+$/i.test(text)?new Delta().insert(text,{link:text}):html?q.clipboard.convert({html,text}):plainTables(text);
    if(part.ops.some(op=>op.attributes?.table)&&q.getModule('table').getTable(range)[0])
     throw Error('Open Edit table to paste multiple cells into this table.');
    if(part.ops.find(op=>typeof op.insert==='string'&&op.insert.includes('\n'))?.attributes?.table){
     if(q.getLine(range.index)[1]||range.index&&q.getModule('table').getTable({index:range.index-1})[0])d.insert('\n');
    }
    for(const op of part.ops)if(typeof op.insert==='string')d.insert(op.insert,op.attributes);
   }
   if(!d.length())throw Error('No supported content found. Use Picture or file to attach it.');
   if(!root.isConnected)return;
   if(before!==version)throw Error('The note changed. Please paste again.');
   // Keep a pasted screenshot outside the sentence under the caret.
   if(d.ops[0]?.insert?.media?.flow==='block'&&line){
    const start=q.getIndex(line);
    const index=range.index===start?start:start+line.length()-1;
    range={index,length:0};
   }
   const endsWithPicture=d.ops.at(-1)?.insert?.media?.data.startsWith('data:image/');
   if(endsWithPicture&&range.index===q.getLength()-1)d.insert('\n');
   replace(range,d);
   if(endsWithPicture){
    q.setSelection(range.index+d.length(),0,'api');
    q.scrollSelectionIntoView();
   }
  }catch(e){warn(e)}
 }
 bar.querySelector('#noteAttach').onclick=()=>picker.click();
 picker.onchange=()=>{if(picker.files.length)insert(selection(),Array.from(picker.files));picker.value=''};
 for(const event of ['drop','paste'])root.addEventListener(event,e=>{
  e.preventDefault();e.stopImmediatePropagation();
  const data=e.clipboardData||e.dataTransfer;
  let range=q.getSelection()||selection();
  if(event==='drop'){
   const point=document.caretRangeFromPoint?.(e.clientX,e.clientY);
   if(point&&root.contains(point.startContainer)){
    const sel=getSelection();sel.removeAllRanges();sel.addRange(point);
    range=q.getSelection()||range;
   }
  }
  insert(range,Array.from(data.files),data.getData('text/html'),data.getData('text/plain')||data.getData('text/uri-list'));
 },true);
 function open(node){
  if(!node||!records.has(node))return;
  hide();
  editMedia(node,records.get(node),value=>{
   if(!node.isConnected||!root.isConnected)throw Error('This note has changed. Reopen the picture.');
   replace({index:q.getIndex(Quill.find(node)),length:1},value?new Delta().insert({media:value}):new Delta());
  }).catch(warn);
 }

 // These controls live outside Quill's editable content and never enter a note.
 const host=root.parentElement,frame=document.createElement('div'),marker=document.createElement('div');
 frame.className='pictureFrame';marker.className='pictureDrop';
 frame.innerHTML='<button type="button" class="editInline">Edit picture</button>'+
  ['nw','ne','sw','se'].map(dir=>'<span data-corner="'+dir+'" title="Drag to resize"></span>').join('');
 frame.hidden=marker.hidden=true;
 const ghost=document.createElement('img');
 ghost.className='pictureGhost';ghost.alt='';ghost.hidden=true;
 host.append(frame,marker,ghost);
 const choices=document.createElement('div');
 choices.className='pictureFlow';choices.hidden=true;
 choices.setAttribute('role','group');choices.setAttribute('aria-label','Picture placement');
 for(const [flow,label,title] of [
  ['left','Wrap left','Picture on the left, text on the right'],
  ['center','Center','Picture on its own line'],
  ['right','Wrap right','Picture on the right, text on the left'],
  ['position','Align','Drag sideways on its own line']
 ]){
  const button=document.createElement('button');
  button.type='button';button.dataset.flow=flow;button.textContent=label;button.title=title;
  choices.append(button);
 }
 choices.insertAdjacentHTML('beforeend','<button type="button" data-type="above">Type above</button><button type="button" data-type="below">Type below</button>');
 status.after(choices);
 function typeBeside(index,above){
  hide();
  let caret=above?index:index+1;
  const adjacent=above?caret-1:caret;
  const neighbor=adjacent>=0?q.getContents(adjacent,1).ops[0]?.insert:null;
  if(neighbor==='\n'&&(above||caret<q.getLength()-1)){
   caret+=above?-1:1;
  }else{
   if(q.getLength()>20000)return warn(Error('This note has reached its character limit.'));
   q.history.cutoff();q.insertText(caret,'\n','user');q.history.cutoff();
   if(!above)caret++;
  }
  q.focus({preventScroll:true});q.setSelection(caret,0,'api');q.scrollSelectionIntoView();
 }
 choices.onmousedown=e=>e.preventDefault();
 function moveTo(index,dest,moved){
  const change=dest<index?
   new Delta().retain(dest).insert({media:moved}).retain(index-dest).delete(1):
   new Delta().retain(index).delete(1).retain(dest-index-1).insert({media:moved});
  const to=dest<index?dest:dest-1;
  q.history.cutoff();q.updateContents(change,'user');q.history.cutoff();
  q.setSelection(to+1,0,'silent');at(to);
 }
 choices.onclick=e=>{
  const flow=e.target.dataset.flow;
  if(!active)return;
  if(e.target.dataset.type)return typeBeside(q.getIndex(Quill.find(active)),e.target.dataset.type==='above');
  if(!flow)return;
  const media=records.get(active),index=q.getIndex(Quill.find(active));
  const width=wraps(flow)&&media.width>55?40:media.width;
  try{
   const next={name:media.name,data:media.data,width,flow:flow==='center'?'block':flow};
   const [line,offset]=q.getLine(index);
   if(wraps(flow)&&offset>0)return moveTo(index,index-offset,next);
   if(!wraps(flow)&&wraps(pictureFlow(media))&&line.length()>2)
    return moveTo(index,index-offset+line.length()-1,next);
   replace({index,length:1},new Delta().insert({media:next}));
   at(index);
  }catch(error){warn(error)}
 };
 function stopPreview(){
  ghost.hidden=true;ghost.removeAttribute('src');
  host.classList.remove('movingPicture');
 }
 let active,gesture,scrollFrame;
 const imageOf=node=>node?.querySelector('img');
 const rect=el=>el.getBoundingClientRect();
 function hide(){
  stopPreview();
  cancelAnimationFrame(scrollFrame);
  if(gesture?.corner&&active){
   imageOf(active).style.width=gesture.original+'%';
   imageOf(active).style.marginLeft=(records.get(active).left||0)+'%';
  }
  frame.hidden=marker.hidden=true;active=gesture=null;
  choices.hidden=true;status.hidden=false;
 }
 function layout(){
  if(!active)return;
  if(!root.contains(active))return hide();
  const b=rect(imageOf(active)),h=rect(host),r=rect(root);
  frame.hidden=b.bottom<r.top||b.top>r.bottom;
  Object.assign(frame.style,{left:b.left-h.left+'px',top:b.top-h.top+'px',width:b.width+'px',height:b.height+'px'});
  const edit=frame.firstChild;
  edit.style.left=Math.min(0,h.right-b.left-112)+'px';
  edit.style.top=(b.top>=r.top+38?-37:Math.max(5,r.top-b.top+4))+'px';
  for(const grip of frame.querySelectorAll('span')){
   const y=grip.dataset.corner.startsWith('n')?b.top:b.bottom;
   grip.hidden=y<r.top||y>r.bottom;
  }
 }
 function select(node){
  active=node;
  const flow=pictureFlow(records.get(node));
  for(const button of choices.querySelectorAll("[data-flow]"))button.setAttribute('aria-pressed',String(button.dataset.flow===flow));
  status.hidden=true;choices.hidden=false;layout();
 }
 function at(index){
  const [leaf]=q.getLeaf(index+1);
  if(leaf&&records.has(leaf.domNode))select(leaf.domNode);
 }
 frame.firstChild.onmousedown=e=>e.preventDefault();
 frame.firstChild.onclick=()=>open(active);
 root.addEventListener('scroll',layout);
 const observer=new ResizeObserver(layout);observer.observe(root);
 root.addEventListener('load',layout,true);
 q.on('text-change',hide);
 host.addEventListener('keydown',e=>{if(e.key==='Escape'&&active){e.preventDefault();hide()}});
 host.addEventListener('focusout',()=>setTimeout(()=>{if(!gesture&&!host.contains(document.activeElement)&&!choices.contains(document.activeElement))hide()}));
 // Only allow drops at paragraph or picture boundaries, never inside a word.
 function placement(y){
  let best=null;
  function consider(index,edge){
   const distance=Math.abs(edge-y);
   if(!best||distance<best.distance)best={index,edge,distance};
  }
  for(const line of q.getLines()){
   const bounds=rect(line.domNode);
   const start=q.getIndex(line);
   consider(start,bounds.top);
   consider(start+line.length()-1,bounds.bottom);
   for(const img of line.domNode.querySelectorAll('.note-media img')){
    const offset=q.getIndex(Quill.find(img.parentElement));
    const box=rect(img);
    consider(offset,box.top);consider(offset+1,box.bottom);
   }
  }
  return best;
 }
 function aim(){
  if(!gesture)return;
  const {x,y}=gesture,r=rect(root);
  frame.hidden=true;
  const target=placement(y);
  const g=gesture,index=q.getIndex(Quill.find(active));
  const b=rect(imageOf(active)),h=rect(host);
  const w=root.clientWidth;
  const x0=Math.max(r.left,Math.min(r.left+w-b.width,x-g.grabX));
  const y0=Math.max(r.top,y-g.grabY);
  if(!ghost.src)ghost.src=imageOf(active).src;
  ghost.hidden=false;host.classList.add('movingPicture');
  Object.assign(ghost.style,{width:b.width+'px',left:x0-h.left+'px',top:y0-h.top+'px'});
  const same=(y>=b.top&&y<=b.bottom)||Math.abs(y-g.startY)<8;
  g.dest=same?index:target.index;
  g.left=Math.max(0,Math.min(100-records.get(active).width,Math.round(100*(x0-r.left)/w)));
  layout();
  marker.hidden=same;
  if(!same)Object.assign(marker.style,{left:r.left-h.left+'px',top:target.edge-h.top+'px',height:'3px',width:w+'px'});
  const prev=root.scrollTop;
  if(y<r.top+20)root.scrollTop-=12;
  if(y>r.bottom-20)root.scrollTop+=12;
  if(root.scrollTop!==prev)scrollFrame=requestAnimationFrame(aim);
 }
 host.addEventListener('pointerdown',e=>{
  if(e.button!==0||!e.isPrimary||e.target===frame.firstChild)return;
  const corner=e.target.dataset.corner;
  const node=corner?active:e.target.closest('.note-media');
  if(!imageOf(node))return hide();
  e.preventDefault();
  if(active!==node)hide();
  root.focus({preventScroll:true});select(node);
  const original=records.get(node).width;
  const box=rect(imageOf(node));
  gesture={grabX:e.clientX-box.left,grabY:e.clientY-box.top,id:e.pointerId,corner,original,width:original,height:rect(imageOf(node)).height,px:rect(imageOf(node)).width,startX:e.clientX,startY:e.clientY};
  e.target.setPointerCapture(e.pointerId);
 },true);
 host.addEventListener('pointermove',e=>{
  const g=gesture;
  if(!g||g.id!==e.pointerId)return;
  const dx=e.clientX-g.startX,dy=e.clientY-g.startY;
  if(!g.moved&&Math.hypot(dx,dy)<4)return;
  g.moved=true;
  if(g.corner){
   const diff=Math.abs(dx)>=Math.abs(dy)?dx*(g.corner.endsWith('e')?1:-1):dy*(g.corner.startsWith('s')?1:-1)*g.px/g.height;
   g.width=Math.max(10,Math.min(wraps(pictureFlow(records.get(active)))?55:100,Math.round(g.original*(1+diff/g.px))));
   imageOf(active).style.marginLeft=Math.min(records.get(active).left||0,100-g.width)+'%';
   imageOf(active).style.width=g.width+'%';layout();
  }else{
   g.x=e.clientX;g.y=e.clientY;cancelAnimationFrame(scrollFrame);aim();
  }
 });
 host.addEventListener('pointercancel',hide);
 host.addEventListener('pointerup',e=>{
  const g=gesture;
  if(!g||g.id!==e.pointerId)return;
  stopPreview();gesture=null;marker.hidden=true;cancelAnimationFrame(scrollFrame);
  if(!g.moved||!active)return;
  const index=q.getIndex(Quill.find(active)),media=records.get(active);
  if(g.corner){
   if(g.original===g.width)return;
   imageOf(active).style.width=g.original+'%';
   try{replace({index,length:1},new Delta().insert({media:{...media,width:g.width,left:Math.min(100-g.width,media.left||0)}}));at(index)}
   catch(err){layout();warn(err)}
   return;
  }
  const dest=g.dest;
  if(dest==null)return;
  const wrapped=wraps(pictureFlow(media));
  const flow=wrapped?(g.x<rect(root).left+root.clientWidth/2?'left':'right'):'block';
  const sideways=Math.abs(g.x-g.startX)>12;
  const moved=wrapped?{...media,flow}:{name:media.name,data:media.data,width:media.width,
   flow:sideways?'position':media.flow,left:sideways?g.left:media.left||0};
  if(dest===index||dest===index+1){
   if(wrapped?flow===pictureFlow(media):!sideways)return;
   replace({index,length:1},new Delta().insert({media:moved}));at(index);return;
  }
  moveTo(index,dest,moved);
 });
 root.addEventListener('click',e=>{
  const node=e.target.closest('.note-media');
  if(!node)return;
  e.preventDefault();
  if(!imageOf(node))open(node);
 });
 root.addEventListener('keydown',e=>{
  if(e.key==='Enter'&&e.target.matches('.note-media')){e.preventDefault();open(e.target)}
 },true);

}

async function editMedia(node,media,commit){
 const img=node.querySelector('img');
 if(img)await img.decode();
 const box=document.createElement('dialog');
 box.className='pictureEdit';
 box.innerHTML=`<strong></strong>
 <section>
  <div><button data-tool="crop" aria-pressed="true">Crop</button><button data-tool="pen">Draw</button>
  <input type="color" value="#db2838" aria-label="Pen color">
  <button data-tool="rotate">Rotate ↻</button><button data-tool="undo">Undo</button><button data-tool="redo" disabled>Redo</button></div>
  <small>Drag across the area to keep. Use Undo to reverse an edit.</small>
  <canvas></canvas>
  <label>Note width <input type="range" min="10" max="100" step="5"><output></output></label>
 </section><p role="alert"></p>
 <div><button data-tool="download">Download</button><button data-tool="remove">Remove</button>
 <button data-tool="cancel">Cancel</button><button data-tool="save">Save picture</button></div>`;
 const el=s=>box.querySelector(s),btn=s=>el('[data-tool="'+s+'"]');
 el('strong').textContent=media.name;
 const slider=el('[type=range]');slider.max=wraps(pictureFlow(media))?55:100;slider.step=1;slider.value=media.width;
 slider.oninput=()=>el('output').textContent=slider.value+'%';slider.oninput();
 const c=el('canvas'),ctx=c.getContext('2d');
 let mode='crop',start,base,stack=[],future=[],lastWidth=slider.value;
 slider.onchange=()=>{
  if(slider.value!==lastWidth)record(clone(),lastWidth);
  lastWidth=slider.value;
 };
 function show(source){
  c.width=source.naturalWidth||source.width;c.height=source.naturalHeight||source.height;
  ctx.drawImage(source,0,0);btn('undo').disabled=!stack.length;btn('redo').disabled=!future.length;
 }
 function snapshot(image,width=slider.value){return {image,width}}
 function restore(from,to){
  const state=from.pop();to.push(snapshot(clone()));
  slider.value=lastWidth=state.width;slider.oninput();show(state.image);
 }
 function record(previous,width=slider.value){future=[];btn("redo").disabled=true;stack.push(snapshot(previous,width));if(stack.length>5)stack.shift();btn('undo').disabled=false}
 function clone(){const copy=canvas(c.width,c.height);copy.getContext('2d').drawImage(c,0,0);return copy}
 if(img)show(img);
 else {el('section').hidden=true;btn('save').hidden=true}
 function point(e){
  const r=c.getBoundingClientRect();
  return [Math.round(c.width*Math.max(0,Math.min(1,(e.clientX-r.left)/r.width))),Math.round(c.height*Math.max(0,Math.min(1,(e.clientY-r.top)/r.height)))];
 }
 function rect(e){
  const [x,y]=point(e);
  return [Math.min(x,start[0]),Math.min(y,start[1]),Math.abs(start[0]-x),Math.abs(start[1]-y)];
 }
 c.onpointerdown=e=>{
  if(!e.isPrimary)return;
  c.setPointerCapture(e.pointerId);base=clone();start=point(e);
  ctx.lineWidth=Math.max(2,c.width/c.clientWidth*3);ctx.lineCap='round';
  ctx.beginPath();ctx.moveTo(...start);
 };
 c.onpointermove=e=>{
  if(!start||!e.isPrimary)return;
  if(mode==='pen'){ctx.strokeStyle=el('[type=color]').value;ctx.lineTo(...point(e));ctx.stroke()}
  else{
   ctx.clearRect(0,0,c.width,c.height);ctx.drawImage(base,0,0);
   ctx.fillStyle='#0008';ctx.beginPath();ctx.rect(0,0,c.width,c.height);ctx.rect(...rect(e));ctx.fill('evenodd');
   ctx.strokeStyle='white';ctx.strokeRect(...rect(e));
  }
 };
 c.onpointercancel=()=>{if(start)show(base);start=null};
 c.onpointerup=e=>{
  if(!start||!e.isPrimary)return;
  const [x,y,w,h]=rect(e);start=null;
  if(mode==='crop'){
   if(w<8||h<8){show(base);return}
   c.width=w;c.height=h;ctx.drawImage(base,-x,-y);
  }
  record(base);
 };
 box.onclick=e=>{
  const action=e.target.dataset.tool;
  if(!action)return;
  try{
   if(['crop','pen'].includes(action)){
    mode=action;
    for(const k of ['crop','pen'])btn(k).setAttribute('aria-pressed',String(k===mode));
    el('small').textContent=mode==='pen'?'Draw on the picture with your finger or mouse.':'Drag across the area to keep.';
   }
   if(action==='rotate'){
    const copy=clone();record(copy);c.width=copy.height;c.height=copy.width;
    ctx.save();ctx.translate(c.width,0);ctx.rotate(Math.PI/2);ctx.drawImage(copy,0,0);ctx.restore();
   }
   if(action==='undo'&&stack.length){restore(stack,future)}
   if(action==='redo'&&future.length){restore(future,stack)}
   if(action==='download'){
    const a=document.createElement('a');a.href=img?encode(c):media.data;
    a.download=img?'Picture.'+(a.href.startsWith('data:image/png')?'png':'webp'):media.name;a.click();
   }
   if(action==='save')commit({...media,width:Number(slider.value),data:stack.length?encode(c):media.data});
   if(action==='remove')commit(null);
   if(['cancel','save','remove'].includes(action)){box.close();document.querySelector('#personalNote')?.focus()}
  }catch(err){el('p').textContent=err.message}
 };
 document.body.append(box);box.onclose=()=>{box.remove();if(node.parentElement)node.focus();else document.querySelector('#personalNote')?.focus()};box.showModal();
}
