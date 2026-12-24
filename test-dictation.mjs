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
