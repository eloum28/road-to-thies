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

