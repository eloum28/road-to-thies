import Quill from 'quill/core.js';
import {EmbedBlot} from 'parchment';
import Delta from 'quill-delta';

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
   img.src=value.data;img.draggable=false;img.alt=value.name;
   img.style.width=value.width+'%';node.append(img);
   node.title='Edit picture';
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
async function prepare(file){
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
 const picker=bar.querySelector('#noteUpload');
 const status=document.createElement('small');
 status.setAttribute('role','status');bar.after(status);
 const hint='Paste or add a picture, then tap it to edit. Other files up to 2 MB.';
 status.textContent=hint;
 const warn=e=>status.textContent=e.message||'Could not add this item.';
 function replace(range,delta){
  const {index,length}=range;
  if(q.getLength()-1+delta.length()-length>20000)throw Error('Paste is too long for this note. Try a smaller selection.');
  const change=JSON.stringify(delta.ops).length-JSON.stringify(q.getContents(index,length).ops).length;
  if(change>0 && planSize()+change>4000000)throw Error('Notebook storage is nearly full. Save a backup and remove an attachment before adding more.');
  q.history.cutoff();
  q.updateContents(new Delta().retain(index).delete(length).concat(delta),'user');
  q.history.cutoff();q.setSelection(index+delta.length(),0,'silent');
  status.textContent=hint;
 }
 let version=0;
 q.on('text-change',()=>version++);
 async function insert(range,files,html='',text=''){
  const before=version;
  try{
   const d=new Delta();
   if(files.length){
    status.textContent='Adding…';
    for(const file of files){
     d.insert({media:await prepare(file)}).insert('\n');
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
      d.insert({media:await prepare(new File([blob],'Picture',{type:blob.type}))}).insert('\n');
      img.remove();
     }else img.replaceWith(!files.length&&/^https?:\/\//i.test(src)?src:'');
    }
    template.content.querySelectorAll('.note-media').forEach(n=>n.remove());
    template.content.querySelectorAll('a').forEach(a=>{if(!/^https?:\/\//i.test(a.getAttribute('href')||''))a.removeAttribute('href')});
    if(template.content.querySelector('table')&&text)html='';
    else html=template.innerHTML;
   }
   if(html||text){
    const part=!html&&/^https?:\/\/[^\s]+$/i.test(text)?new Delta().insert(text,{link:text}):q.clipboard.convert({html,text});
    for(const op of part.ops)if(typeof op.insert==='string')d.insert(op.insert,op.attributes);
   }
   if(!d.length())throw Error('No supported content found. Use Picture or file to attach it.');
   if(!root.isConnected)return;
   if(before!==version)throw Error('The note changed. Please paste again.');
   replace(range,d);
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
 function open(e){
  const node=e.target.closest('.note-media');
  if(!node||!records.has(node))return;
  e.preventDefault();
  const media=records.get(node);
  editMedia(node,media,value=>{
   if(!node.isConnected||!root.isConnected)throw Error('This note has changed. Reopen the picture.');
   replace({index:q.getIndex(Quill.find(node)),length:1},value?new Delta().insert({media:value}):new Delta());
  }).catch(warn);
 }
 root.addEventListener('click',open);
 root.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.matches('.note-media'))open(e)},true);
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
  <button data-tool="rotate">Rotate ↻</button><button data-tool="undo">Undo</button></div>
  <small>Drag across the area to keep. Use Undo to reverse an edit.</small>
  <canvas></canvas>
  <label>Note width <input type="range" min="10" max="100" step="5"><output></output></label>
 </section><p role="alert"></p>
 <div><button data-tool="download">Download</button><button data-tool="remove">Remove</button>
 <button data-tool="cancel">Cancel</button><button data-tool="save">Save picture</button></div>`;
 const el=s=>box.querySelector(s),btn=s=>el('[data-tool="'+s+'"]');
 el('strong').textContent=media.name;
 const slider=el('[type=range]');slider.value=media.width;
 slider.oninput=()=>el('output').textContent=slider.value+'%';slider.oninput();
 const c=el('canvas'),ctx=c.getContext('2d');
 let mode='crop',start,base,stack=[];
 function show(source){
  c.width=source.naturalWidth||source.width;c.height=source.naturalHeight||source.height;
  ctx.drawImage(source,0,0);btn('undo').disabled=!stack.length;
 }
 function record(previous){stack.push(previous);if(stack.length>5)stack.shift();btn('undo').disabled=false}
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
   if(action==='undo'&&stack.length)show(stack.pop());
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
