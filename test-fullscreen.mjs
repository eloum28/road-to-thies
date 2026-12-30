import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const source=readFileSync('src/nour-fullscreen.js','utf8');
class Target extends EventTarget{
 classes=new Set();
 classList={toggle:(name,on)=>on?this.classes.add(name):this.classes.delete(name)};
 attributes={};
 setAttribute(k,v){this.attributes[k]=v}
 emit(type,props={}){return this.dispatchEvent(Object.assign(new Event(type,{cancelable:true}),props))}
}
function mount(mode){
 const root={},doc=Object.assign(new Target(),{documentElement:root});
 const box=new Target(),control=new Target();
 const calls={entered:0,exited:0};
 const change=el=>{doc.fullscreenElement=el;doc.emit('fullscreenchange')};
 let grant;
 if(mode!=='unsupported'){
  root.requestFullscreen=function(){
   assert.equal(this,root);calls.entered++;
   if(mode==='denied')return Promise.reject(Error('Denied'));
   if(mode==='delayed')return new Promise(resolve=>{grant=()=>{change(root);resolve()}});
   change(root);return Promise.resolve();
  };
  doc.exitFullscreen=function(){assert.equal(this,doc);calls.exited++;change(null);return Promise.resolve()};
 }
 const attach=vm.runInNewContext(source+'\nnourFullscreen',{document:doc});
 const close=attach(box,control);
 const verify=on=>{
  assert.equal(box.classes.has('nourExpanded'),on);
  assert.equal(control.attributes['aria-label'],on?'Exit full screen':'Full screen');
  assert.equal(control.attributes['aria-label'],control.title);
  assert.ok(control.innerHTML.includes(control.title));
 };
 verify(false);assert.equal(control.hidden,false);
 return {doc,root,box,control,calls,close,change,grant:()=>grant(),verify,
  async click(){control.emit('click');await new Promise(resolve=>setImmediate(resolve))}};
}
for(const mode of ['supported','denied','unsupported']){
 const r=mount(mode);
 await r.click();r.verify(true);
 assert.equal(r.doc.fullscreenElement===r.root,mode==='supported');
 await r.click();r.verify(false);
 assert.equal(r.calls.exited,mode==='supported'?1:0);
 await r.click();
 assert.ok(r.box.emit('keydown',{key:'Enter'}));
 assert.ok(r.box.emit('keydown',{key:'Escape',isComposing:true}));
 r.verify(true);
 assert.equal(r.box.emit('keydown',{key:'Escape'}),false);
 r.verify(false);
 await r.click();
 assert.equal(r.box.emit('cancel'),false);
 r.verify(false);
 assert.ok(r.box.emit('cancel'),'normal close must still return to Notebook');
 await r.click();r.close();r.close();
 assert.ok(!r.doc.fullscreenElement);
 await r.click();r.verify(false);
 assert.ok(r.control.hidden);
}
const os=mount('supported');
await os.click();os.change(null);os.verify(false);
os.close();assert.equal(os.calls.exited,0);
const external=mount('supported');
external.change(external.root);
await external.click();external.verify(true);external.close();
assert.deepEqual(external.calls,{entered:0,exited:0});
assert.equal(external.doc.fullscreenElement,external.root);
const slow=mount('delayed');
await slow.click();slow.close();slow.grant();await new Promise(resolve=>setImmediate(resolve));
assert.equal(slow.calls.exited,1);
assert.equal(slow.doc.fullscreenElement,null);
const host=readFileSync('src/nour.js','utf8');
assert.match(host,/nourFullscreen\(dialog,dialog.querySelector\('#nourFull'\)\)/);
assert.match(host,/releaseFull\?\.\(\)/);
assert.match(host,/Back to Notebook/);
assert.match(readFileSync('src/workspace.css','utf8'),/#nourDialog\.nourExpanded\{width:100vw;height:100dvh/);
console.log('Nour fullscreen, window fallback, Escape, return, lock cleanup and external fullscreen ownership passed.');
