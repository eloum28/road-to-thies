import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const read=file=>readFileSync(file,'utf8');
const source=read('src/nour-jump.js');
const recipe=JSON.parse(read('dist/nour/standalone.json'));
const injection=recipe.changes.find(([at])=>at==='function jump(){');
assert.equal(injection[1],'function credits(){');
assert.equal(injection[2].trim(),source.trim());
for(const file of ['dist/index.html','dist/nour/index.html']){
 const edits=JSON.parse(read(file).match(/^const nourAskEdits=(.+);$/m)[1]);
 assert.ok(edits.some(edit=>edit[2]===injection[2]));
 assert.ok(edits.some(edit=>edit[2].includes('class="textbtn" data-act="jump"')));
}
assert.doesNotMatch(source,/fetch\(|localStorage|sessionStorage|\.postMessage\(/);

// Fabricated metadata with a shared page and overlapping search prefixes.
const M=[
 {name:'Al-Example',ar:'ألف',en:'Example',fr:'Exemple',pages:[1,1,2]},
 {name:'Al-Exam',ar:'باء',en:'Second',fr:'Deuxième',pages:[2,3]}
];
const env={M,COUNTS:M.map(m=>m.pages.length),groups:{pages:[[1,1],[1,3],[2,2]]},
 fold:s=>s.normalize('NFD').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'')};
const {jumpTarget,jumpNumber,jumpSurah}=vm.runInNewContext(source+'\n;({jumpTarget,jumpNumber,jumpSurah})',env);
for(const name of ['2','٢','۲','باء','deuxieme','Al-Exam','Second'])assert.equal(jumpSurah(name),2);
assert.equal(jumpSurah('exampl'),1);
for(const name of ['3','none','','0','-'])assert.equal(jumpSurah(name),0);
assert.equal(jumpNumber(' ٢٥٥ '),255);
for(const text of ['-2','1.5','1e2','9999','1a'])assert.equal(jumpNumber(text),0);

const target=(key,n)=>Array.from(jumpTarget(1,2,key,n));
assert.deepEqual(target('surah',1),[1,2]);
assert.deepEqual(target('surah',2),[2,1]);
assert.deepEqual(target('ayah',3),[1,3]);
assert.deepEqual(target('page',2),[1,3]);
assert.deepEqual(target('page',3),[2,2]);
for(const [key,max] of [['surah',2],['ayah',3],['page',3]]){
 for(const bad of [0,-1,1.5,NaN,max+1])assert.equal(jumpTarget(1,2,key,bad),null);
}
assert.equal(jumpTarget(2,2,'ayah',3),null);
console.log('Nour navigation, multilingual search, shared pages and offline build checks passed.');
