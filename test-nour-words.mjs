import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash,webcrypto} from 'node:crypto';
import {inflateRawSync} from 'node:zlib';
import vm from 'node:vm';

const read=f=>readFileSync(f,'utf8');
const built=read('dist/nour/index.html');
const edits=JSON.parse(built.match(/^const nourAskEdits=(.+);$/m)[1]);
const pack=edits.find(([a,b])=>a==='let activeWord=null;'&&a===b)[2];
const recipe=JSON.parse(read('dist/nour/standalone.json'));
const hash=data=>createHash('sha256').update(data).digest('hex');
const nourMorphData=vm.runInNewContext(pack+'nourMorphData');
const [header,chapters]=nourMorphData;
assert.equal(chapters.length,114);
assert.ok(header.includes('Copyright (C) 2011 Kais Dukes'));
const bytes=Buffer.concat([Buffer.from(header),...chapters.map(([length,base64])=>{
 const decoded=inflateRawSync(Buffer.from(base64,'base64'));
 assert.equal(decoded.length,length);return decoded
})]);
assert.equal(hash(bytes),'a1d12923815341face765083805d2148ed2d9f5cc3f7d6665219d887675d8c46');

const code=read('src/nour-morph.js'),ui=read('src/nour-word.js');
assert.ok(recipe.changes.some(([, ,body])=>body.includes(code)&&body.includes(ui)));
assert.doesNotMatch(code+ui,/fetch\(|XMLHttpRequest|\.postMessage\(|localStorage|sessionStorage|document\.cookie/);
const env={nourMorphData,TextDecoder,atob,inflateNour:buf=>inflateRawSync(buf),t:en=>en};
const {nourMorphChapter,nourMorphArabic,wordMorph,wordPart,wordFeatures}=vm.runInNewContext(
 code+'\n;({nourMorphChapter,nourMorphArabic,wordMorph,wordPart,wordFeatures})',env);
let n=0,segments=0,verses=0;
const tags=new Set();
for(let s=1;s<=114;s++){
 for(const words of nourMorphChapter(s).slice(1)){
  verses++;
  for(const parts of words){
   n++;
   for(const part of parts){segments++;tags.add(part.tag)}
  }
 }
}
assert.deepEqual([n,segments,verses,tags.size],[77429,128219,6236,45]);
for(const tag of tags)assert.ok(wordPart(tag));
assert.equal(wordPart('ADJ'),'Adjective');
assert.deepEqual(Array.from(wordFeatures('STEM|POS:ADJ|MS|GEN')),['Masculine','Singular','Genitive']);
const sampleText=nourMorphChapter(1)[3][1].map(p=>nourMorphArabic(p.form)).join('');
const sample=wordMorph(1,3,1,sampleText);
assert.deepEqual(Array.from(sample,p=>p.tag),['DET','ADJ']);
assert.equal(sample.map(p=>p.text).join(''),sampleText);
assert.equal(sample[1].root,'رحم');
assert.equal(sample[1].lemma.replace(/\p{M}/gu,''),'رحيم');
assert.equal(wordMorph(1,3,1,'unmatched').length,0);
env.t=(en,fr)=>fr;
for(const tag of tags)assert.ok(wordPart(tag));
assert.equal(wordPart('DET'),'Déterminant');

// Exercise speech in isolation. No voice service or book is needed.
function speaker(initial=[]){
 const utterances=[],timers=new Map(),synth=new EventTarget();
 let voices=initial,seq=0,status,cancels=0;
 synth.getVoices=()=>voices;
 synth.speak=u=>utterances.push(u);
 synth.cancel=()=>{cancels++};
 const sandbox={
  window:{speechSynthesis:synth,SpeechSynthesisUtterance:class{constructor(text){this.text=text}}},
  setTimeout:(fn,ms)=>{timers.set(++seq,{fn,ms});return seq},clearTimeout:key=>timers.delete(key),
  t:en=>en
 };
 const make=vm.runInNewContext(ui+'\n;wordSpeaker',sandbox);
 const api=make('sample',(msg,offer=false,busy=false)=>{status={msg,offer,busy}});
 return {...api,utterances,synth,timers,sandbox,get status(){return status},get cancels(){return cancels},
  change(list){voices=list;synth.dispatchEvent(new Event('voiceschanged'))},
  tick(){assert.equal(timers.size,1);const [id,timer]=[...timers][0];timers.delete(id);timer.fn()}
 }
}
const arabic={lang:'ar_SA',localService:true};
const remote={lang:'ar',localService:false};
const english={lang:'en-US',localService:true};
const delayed=speaker();
delayed.play();
assert.equal(delayed.status.busy,true);
delayed.change([english,remote]);
assert.equal(delayed.utterances.length,0);
delayed.change([english,remote,arabic]);
delayed.change([arabic]);
assert.equal(delayed.utterances.length,1);
const spoken=delayed.utterances[0];
assert.equal(spoken.text,'sample');
assert.equal(spoken.voice,arabic);
assert.equal(spoken.lang,'ar-SA');
spoken.onend();
assert.equal(delayed.timers.size,0);
assert.equal(delayed.status.msg,'');

for(const list of [[],[english],[remote],[{lang:'ar',localService:undefined}]]){
 const missing=speaker(list);
 missing.play();missing.tick();
 assert.equal(missing.utterances.length,0);
 assert.equal(missing.status.offer,true);
 missing.change([arabic]);
 assert.equal(missing.utterances.length,0);
 missing.play(true);
 assert.equal(missing.utterances[0].lang,'ar');
 assert.equal(missing.utterances[0].voice,undefined);
 missing.stop();
 assert.equal(missing.cancels,1);
 missing.utterances[0].onerror({error:'canceled'});
 assert.equal(missing.status.msg,'');
}
const closed=speaker();
closed.play();closed.stop();closed.change([arabic]);
assert.equal(closed.utterances.length,0);
assert.equal(closed.timers.size,0);
const polled=speaker();
polled.play();
polled.synth.getVoices=()=>[{lang:'ara-EG',localService:true}];
polled.tick();
assert.equal(polled.utterances[0].lang,'ar-EG');
polled.tick(); // No end/error event from the speech engine.
assert.equal(polled.cancels,1);
assert.equal(polled.status.offer,true);
for(const [reason,pattern,offer] of [['not-allowed',/blocked/,false],['audio-busy',/audio output/,false],
 ['voice-unavailable',/playback failed/,true],['network',/network error/,true]]){
 const failed=speaker([arabic]);
 failed.play();failed.utterances[0].onerror({error:reason});
 assert.match(failed.status.msg,pattern);
 assert.equal(failed.status.offer,offer);
 assert.equal(failed.timers.size,0);
 if(offer){
  failed.play(true);
  assert.equal(failed.utterances[1].voice,undefined);
  failed.play();
  assert.equal(failed.cancels,1);
 }
}
const unsupported=speaker();
delete unsupported.sandbox.window.SpeechSynthesisUtterance;
unsupported.play();
assert.match(unsupported.status.msg,/does not support/);
console.log('Nour speech discovery, local-only default, opt-in system voice, errors and cancellation passed.');

// Confirm the same pinned word data is included offline and mismatch fails
// before saving anything. The compiler input here is just a synthetic marker.
const api=vm.runInNewContext(read('src/nour-download.js')+'\n;({nourCompileFile})',{
 crypto:webcrypto,TextEncoder,nourRelease:recipe.edition,nourAskEdits:edits,location:{origin:'https://example.test'}
});
const sampleFile='sample';
const changes=[['sample','sample','__NOUR_MORPH_DATA__'],['sample',null,'function pairFile(){} startRoute();']];
const payload={format:1,edition:recipe.edition,source:hash(sampleFile),version:recipe.version,changes,wordPackHash:recipe.wordPackHash};
const build=()=>api.nourCompileFile(sampleFile,{...payload,revision:hash(JSON.stringify(payload))});
assert.ok((await build()).startsWith(pack));
payload.wordPackHash='0'.repeat(64);
await assert.rejects(build(),/edition/);
console.log('Nour offline morphology, source integrity, grammar, bilingual labels and standalone checks passed.');

