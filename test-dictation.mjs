import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const code=fs.readFileSync('src/dictation.js','utf8');
function fixture(supported=true,allow=true){
 const node=()=>({value:'',textContent:'',dataset:{},setAttribute(k,v){this[k]=v},focus(){this.focused=true}});
 const nodes=Object.fromEntries(['personalNote','noteDictate','dictationLanguage','dictationStatus'].map(k=>['#'+k,node()]));
 const text=nodes['#personalNote'],status=nodes['#dictationStatus'],btn=nodes['#noteDictate'];
 const storage=new Map(),book={selected:'lease'},saved=[];
 let current,permissions=0;
 class Speech{
  constructor(){current=this;}
  start(){this.onstart()}
  stop(){this.stopped=true}
  abort(){this.aborted=true;this.onend?.()}
 }
 const c=vm.createContext({document:{hidden:false},setTimeout:fn=>{c.resume=fn;return 1},clearTimeout:()=>{c.resume=null},window:{SpeechRecognition:supported?Speech:undefined,confirm:()=>{permissions++;return allow}},navigator:{language:'en-US'},localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)},$:s=>nodes[s],noteCurrent:()=>({id:book.selected}),notebook:book,noteText:v=>v.slice(0,20000),saveNotebookText:v=>saved.push(v),icon:k=>k,button:()=>''});
 vm.runInContext(code,c);
 const run=s=>vm.runInContext(s,c);
 const results=(...pairs)=>pairs.map(([transcript,isFinal=true])=>Object.assign([{transcript}],{isFinal}));
 const speak=(pairs,index=0)=>current.onresult({resultIndex:index,results:results(...pairs)});
 return {text,status,btn,saved,storage,book,run,speak,get rec(){return current},get permissions(){return permissions}};
}
const a=fixture();
a.text.value='Existing note.';
a.run("setDictationLanguage('fr-FR');toggleDictation()");
assert.equal(a.rec.lang,'fr-FR');
assert.equal(a.status.textContent,'Listening…');
assert.equal(a.btn['aria-pressed'],'true');
a.speak([['Bonjour',false]]);
assert.equal(a.saved.length,0);
a.speak([['Bonjour.']]);
assert.equal(a.text.value,'Existing note.\n\nBonjour.');
a.speak([['Bonjour.'],['Deuxième phrase.']]);
assert.equal(a.text.value,'Existing note.\n\nBonjour. Deuxième phrase.');
a.text.value+=' Manual edit.';
a.speak([['Bonjour.'],['Deuxième phrase.'],['Nouvelle phrase.']],2);
assert.ok(a.text.value.endsWith('Manual edit. Nouvelle phrase.'));
a.run('toggleDictation()');
assert.equal(a.rec.stopped,true);
a.speak([['Bonjour.'],['Deuxième phrase.'],['Nouvelle phrase.'],['Fin.']],3);
assert.ok(a.saved.at(-1).endsWith('Fin.'));
a.rec.onend();
assert.equal(a.btn['aria-pressed'],'false');
a.run('toggleDictation()');
assert.equal(a.permissions,1);
const stale=a.rec;
a.run('endDictation(true)');
const before=a.text.value;a.book.selected='kia';
stale.onresult({results:[Object.assign([{transcript:'wrong topic'}],{isFinal:true})]});
assert.equal(a.text.value,before);
a.run('toggleDictation()');
a.rec.onerror({error:'not-allowed'});
assert.match(a.status.textContent,/Microphone access denied/);
assert.equal(a.btn['aria-pressed'],'false');
const b=fixture(false);b.run('toggleDictation()');
assert.match(b.status.textContent,/Win \+ H/);
assert.ok(b.text.focused);
const c=fixture(true,false);c.run('toggleDictation()');assert.equal(c.rec,undefined);
const d=fixture();d.text.value='x'.repeat(19999);d.run('toggleDictation()');d.speak([['Long speech']]);assert.equal(d.text.value.length,20000);assert.ok(d.rec.aborted);
console.log('Dictation tests passed: language, consent, final results, manual edits, saving, stop, topic switch, permission errors, unsupported browser, length limit.');

const pause=fixture();
pause.run('toggleDictation()');
pause.speak([['First sentence.']]);
const first=pause.rec;
first.onerror({error:'no-speech'});first.onend();
pause.run('resume()');
assert.notEqual(pause.rec,first);
pause.speak([['Next sentence.']]);
assert.equal(pause.text.value,'First sentence. Next sentence.');
pause.rec.onend();pause.run('toggleDictation()');
assert.equal(pause.run('resume'),null);
assert.equal(pause.run('dictationSession'),null);

// Exercise both editor paths with the real queue and capture worklet.
// Only the browser's audio devices and model inference are simulated.
let captureClass;
vm.runInNewContext(fs.readFileSync('src/voice-capture.js','utf8'),{
 sampleRate:16000,AudioWorkletProcessor:class{constructor(){this.port={}}},
 registerProcessor:(_,ctor)=>captureClass=ctor
});
const clips=[];
const capture=new captureClass({processorOptions:{continuous:true}});
capture.port.postMessage=chunk=>clips.push(chunk);
function feed(n,level){
 const block=new Float32Array(128).fill(level);
 for(let i=0;i<n;i++)assert(capture.process([[block]]));
}
feed(45,.25);feed(115,0);feed(35,.5);capture.port.onmessage();
assert.equal(clips.length,2);
assert.equal(clips[0].final,false);
assert.equal(clips[1].final,true);
assert.equal(clips[0].samples[0],.25);
assert.equal(clips[1].samples.at(-1),.5);
// A long uninterrupted phrase must survive the hard split without dropping
// the block that crosses the boundary, and Stop must not submit it twice.
const long=new captureClass({processorOptions:{continuous:true}});
let frames=0,finals=0;
long.port.postMessage=({samples,final})=>{frames+=samples.length;if(final)finals++};
for(let i=0;i<3000;i++)long.process([[new Float32Array(128).fill(.25)]]);
long.port.onmessage();long.port.onmessage();
assert.equal(frames,3000*128);assert.equal(finals,1);

let worker,port,released=0;
const sent=[],savedNotes=[],prefs=new Map();
const node=(id,value='')=>({id,value,dataset:{},isConnected:true,setAttribute(k,v){this[k]=v}});
const fields=Object.fromEntries(['personalNote','noteDictate','dictationStatus','dictationLanguage','calLanguage','calVoiceStatus','calTitle','calNote','calDialog'].map(k=>['#'+k,node(k)]));
const ctx=vm.createContext({
 window:{isSecureContext:true,AudioContext:true,AudioWorkletNode:true,Worker:true,WebAssembly:true,crypto:{subtle:true},confirm:()=>true},
 navigator:{language:'en',mediaDevices:{getUserMedia:async()=>({getTracks:()=>[{stop(){released++}}]})}},
 location:{protocol:'https:'},document:{hidden:false,querySelectorAll:()=>[]},
 localStorage:{getItem:k=>prefs.get(k),setItem:(k,v)=>prefs.set(k,v)},queueMicrotask,
 setTimeout:()=>1,clearTimeout(){},$:sel=>fields[sel],icon:k=>k,button:()=>'',notebook:{selected:'one'},
 noteCurrent:b=>({id:b.selected}),noteText:v=>v.slice(0,20000),saveNotebookText:v=>savedNotes.push(v),
 Worker:class{constructor(){worker=this}postMessage(data){sent.push(data)}terminate(){this.dead=true}},
 AudioContext:class{
  audioWorklet={addModule:async()=>{}};
  resume(){} async close(){} createMediaStreamSource(){return {connect(){}}}
 },
 AudioWorkletNode:class{
  constructor(_,name,options){
   assert(options.processorOptions.continuous);
   port=this.port={postMessage:m=>{if(m==='finish')port.onmessage({data:clips[1]})}};
  }
  connect(){}disconnect(){}
 }
});
vm.runInContext(fs.readFileSync('src/search-auto.js','utf8')+'\n'+code,ctx);
const run=expr=>vm.runInContext(expr,ctx),tick=()=>new Promise(resolve=>setImmediate(resolve));
const complete=(text,language)=>worker.onmessage({data:{type:'result',text,language}});
assert.match(ctx.dictationOptions(),/value="auto" selected/);
const note=fields['#personalNote'];
note.value='Keep this.';
ctx.toggleDictation();await tick();
assert.equal(sent[0].type,'init');
worker.onmessage({data:{type:'ready'}});await tick();
port.onmessage({data:clips[0]});
ctx.endDictation();
assert.equal(released,1);
assert.equal(sent.length,2);
assert(run('dictationSession.stopping'));
complete('Bonjour.','fr');
assert.equal(sent.length,3);
note.value+=' Typed.';
complete('Find my notes.','en');
assert.equal(savedNotes.at(-1),'Keep this.\n\nBonjour. Typed. Find my notes.');
assert.equal(run('dictationSession'),null);
fields['#calDialog'].open=true;
ctx.noteCurrent=()=>undefined; // Calendar dictation also works after deleting the last topic.
const title=fields['#calTitle'],draft=fields['#calNote'];
title.type='text';title.maxLength=160;title.value='Workshop';
draft.maxLength=20000;
ctx.toggleDictation(title);await tick();
ctx.endDictation();complete('vendredi','fr');
assert.equal(title.value,'Workshop vendredi');
assert.equal(draft.value,'');
ctx.toggleDictation(draft);await tick();
port.onmessage({data:clips[0]});complete('Notes in English.','en');
ctx.endDictation();const late=worker.onmessage;ctx.endDictation(true);
late({data:{type:'result',text:'Canceled',language:'en'}});
assert.equal(draft.value,'Notes in English.');
assert.equal(savedNotes.length,2);
assert.equal(released,3);
assert(worker.dead);
ctx.setDictationLanguage('fr-FR');
assert.equal(fields['#dictationLanguage'].value,'fr-FR');
ctx.setDictationLanguage('auto');
assert.equal(fields['#calLanguage'].value,'auto');
assert.equal(run('dictationLanguage'),'fr-FR');
console.log('Auto dictation passed: bilingual queue, long speech, Stop, cancel, typing, notebook and calendar.');
