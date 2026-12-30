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
 for(const marker of ['if(v===1)scrollTo(0,0);',"if(a==='returnVerse'){navigate('read',s,v);return}",'manualScroll=true;freezeUntil=0']){
  const change=recipe.changes.find(edit=>edit[0]===marker);
  assert.ok(change);
  assert.deepEqual(edits.find(edit=>edit[0]===marker),change);
 }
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
assert.deepEqual(target('page',1),[1,2]);
assert.deepEqual(Array.from(jumpTarget(2,1,'page',2)),[2,1]);
assert.deepEqual(target('page',2),[1,3]);
assert.deepEqual(target('page',3),[2,2]);
for(const [key,max] of [['surah',2],['ayah',3],['page',3]]){
 for(const bad of [0,-1,1.5,NaN,max+1])assert.equal(jumpTarget(1,2,key,bad),null);
}
assert.equal(jumpTarget(2,2,'ayah',3),null);

// A short final verse must reach the same spot as a verse mid-chapter.
// Simulate a browser that clamps scrolling at the end of the document.
const style={},listeners=new Map();
let top=860,end=3500,highlight=false;
const verse={isConnected:true,classList:{add:n=>{highlight=n==='jump-target'}},
 getBoundingClientRect:()=>({top:top-screen.scrollY})};
const elements={readerbar:{getBoundingClientRect:()=>({bottom:120})},
 verses:{parentElement:{style},nextElementSibling:{getBoundingClientRect:()=>({bottom:end-screen.scrollY})}}};
const screen={scrollY:0,innerHeight:730,sheet:{open:false},manualScroll:false,auto:0,
 $:id=>elements[id],
 navigate:(to,s,v)=>{assert.equal(to,'read');screen.current=[s,v];elements['v'+v]=verse},
 scrollTo:(x,y)=>{screen.scrollY=Math.min(y,end+parseInt(style.paddingBottom)-screen.innerHeight)},
 addEventListener:(k,f)=>listeners.set(k,f),removeEventListener:k=>listeners.delete(k)};
const landing=recipe.changes.find(edit=>edit[0]==='if(v===1)scrollTo(0,0);')[2];
const {jumpRead,releaseJump}=vm.runInNewContext(source+`
function align(){
 const v=current[1],el=$('v'+v);
 ${landing}if(v===1)scrollTo(0,0);
}
({jumpRead,releaseJump})`,screen);
jumpRead(1,1);
assert.ok(highlight);
assert.equal(top-screen.scrollY,135);
assert.equal(style.paddingBottom,'70px');
releaseJump();
top=3200;
jumpRead(1,3);
assert.equal(top-screen.scrollY,135);
top+=480;end+=480;screen.innerHeight=930;
listeners.get('resize')();
assert.equal(top-screen.scrollY,135);
screen.manualScroll=true;
screen.scrollY-=210;
listeners.get('resize')();
assert.equal(top-screen.scrollY,345);
assert.equal(listeners.has('resize'),false);
console.log('Nour navigation, shared pages, exact landing, reflow and offline build checks passed.');
