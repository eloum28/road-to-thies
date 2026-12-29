import Table from 'quill/modules/table.js';
import Quill from 'quill/core.js';
import {ClassAttributor,Scope} from 'parchment';
import Bold from 'quill/formats/bold.js';
import Italic from 'quill/formats/italic.js';
import Link from 'quill/formats/link.js';
import {Media,attachTools,prepare} from './note-media.js';
const formats={'formats/media':Media,'formats/link':Link,'formats/bold':Bold,'formats/italic':Italic};
for(const [key,values] of Object.entries({font:['arial','georgia','times','mono'],size:['14','16','18','20','24','28','32'],highlight:['yellow','green','pink','blue','orange']})){
 formats['formats/'+key]=new ClassAttributor(key,'note-'+key,{scope:Scope.INLINE,whitelist:values});
}
Quill.register(formats,true);
Quill.register('modules/table',Table,true);
window.mountNotebookEditor=(host,topic,save,planSize)=>{
 const editor=new Quill(host,{formats:['table','media','link','font','size','highlight','bold','italic'],placeholder:'Write or dictate your notes…',modules:{table:true,history:{userOnly:true}}});
 const root=editor.root;
 root.id='personalNote';root.setAttribute('aria-labelledby','noteHeading');root.setAttribute('role','textbox');root.setAttribute('aria-multiline','true');
 root.spellcheck=true;
 const ops=[];let pos=0;
 for(const [start,end,attributes] of topic.styles||[]){
  if(start>pos)ops.push({insert:topic.text.slice(pos,start)});
  ops.push(attributes.media?{insert:{media:attributes.media}}:{insert:topic.text.slice(start,end),attributes});pos=end;
 }
 ops.push({insert:topic.text.slice(pos)+'\n'});
 // Older versions placed images in the middle of sentences with fixed pixel gaps.
 // Rejoin the original text without rewriting the saved note on open.
 const clean=[],pending=[];
 function flush(){for(const op of pending)clean.push(op);pending.length=0}
 let hasText=false;
 for(const op of ops){
  if(op.insert.media){
   const m=op.insert.media;
   if(!m.flow||m.flow==='free'||m.flow==='center'){
    const normalized={insert:{media:{name:m.name,width:m.width,data:m.data,flow:'block'}}};
    if(hasText)pending.push(normalized);else clean.push(normalized);
   }else clean.push(op);
   continue;
  }
  const lines=op.insert.split('\n');
  lines.forEach((part,i)=>{
   if(i){flush();clean.push({...op,insert:'\n'});hasText=false}
   if(part){clean.push({...op,insert:part});hasText=true}
  });
 }
 flush();
 // An image is noneditable. Give older image-only notes a real caret line.
 if(clean.at(-2)?.insert?.media?.data.startsWith('data:image/')&&topic.text.length<20000){
  clean.push({insert:'\n'});
 }
 editor.setContents(clean,'silent');editor.history.clear();
 const bar=document.querySelector('#noteFormat');
 let selection={index:editor.getLength()-1,length:0};
 function syncControls(range){
  const attrs=editor.getFormat(range.index,range.length);
  for(const el of bar.querySelectorAll('select'))el.value=attrs[el.dataset.format]||'';
  for(const el of bar.querySelectorAll('button[data-format]'))el.setAttribute('aria-pressed',String(attrs[el.dataset.format]===(el.dataset.value||true)));
 }
 editor.on('selection-change',range=>{if(range){selection=range;syncControls(range)}});
 bar.addEventListener('mousedown',e=>{if(e.target.closest('button'))e.preventDefault()});
 function apply(el){
  const start=Math.min(selection.index,editor.getLength()-1);
  const length=Math.min(selection.length,editor.getLength()-1-start);
  editor.setSelection(start,length,'silent');
  const key=el.dataset.format;
  if(key==='clear'&&length)editor.formatText(start,length,{bold:false,italic:false,link:false,font:false,size:false,highlight:false},'user');
  else if(key==='clear')editor.removeFormat(start,0,'user');
  else{
   const value=el.tagName==='SELECT'?el.value||false:el.dataset.value||!editor.getFormat(start,length)[key];
   editor.format(key,value,'user');
  }
  syncControls({index:start,length});
 }
 bar.addEventListener('click',e=>{const el=e.target.closest('button');if(el?.dataset.format)apply(el)});
 bar.addEventListener('change',e=>{if(e.target.dataset.format)apply(e.target)});
 attachTools(editor,bar,()=>selection,planSize);
 const plain=()=>editor.getContents().ops.map(op=>typeof op.insert==='string'?op.insert:'\uFFFC').join('').slice(0,-1);
 editor.on('text-change',()=>{
  if(!root.isConnected)return;
  if(editor.getLength()>20001){
   editor.deleteText(20000,editor.getLength()-20001,'silent');
   document.querySelector('#noteLimit').hidden=false;
  }
  const text=plain();
  let offset=0;const styles=[];
  for(const op of editor.getContents().ops){
   if(op.insert.media){styles.push([offset,offset+1,{media:op.insert.media}]);offset++;continue}
   const end=Math.min(text.length,offset+op.insert.length);
   if(op.attributes&&end>offset)styles.push([offset,end,op.attributes]);
   offset=end;
  }
  save(text,styles);
 });
 Object.defineProperty(root,'value',{get:()=>plain(),set:next=>{
  const start=editor.getLength()-1;
  editor.insertText(start,next.slice(start),{},'user');
 }});
 window.mountFreeform(topic,prepare);
};
