import {strict as assert} from 'node:assert';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const read=path=>readFileSync(path,'utf8');
const src=read('src/nour-ask.js'),tafsir=read('src/nour-tafsir.js');
const release=JSON.parse(read('dist/nour/standalone.json'));
const notebook=read('dist/index.html');
const changes=notebook.match(/^const nourAskEdits=(.+);$/m);
assert.ok(changes&&read('dist/nour/index.html').includes(changes[0]));
const edits=JSON.parse(changes[1]);
for(const code of [src,tafsir])assert.ok(edits.find(x=>x[2].includes(code)));
// A reopened embedded reader receives its sizes over the private channel.
// The file uses its saved settings without the host.
const sizeInit=edits.find(([at])=>at==='const fr=()=>pref.lang')[2];
const large={arabic:100,latin:89,glossSize:77,tafSize:93,script:'amiri'};
const embedded={pref:{arabic:31,latin:17,glossSize:15},initial:{prefs:large}};
vm.runInNewContext(sizeInit,embedded);
assert.deepEqual(embedded.pref,large);
const local={pref:{...large}};
vm.runInNewContext(sizeInit,local);
assert.deepEqual(local.pref,large);
const oldCopy={pref:{arabic:34,latin:21}};
vm.runInNewContext(sizeInit,oldCopy);
assert.equal(oldCopy.pref.tafSize,21);
assert.equal(oldCopy.pref.script,'madinah');
// Layout changes must survive both the file's local settings and the
// embedded reader's narrower original validation, including large text.
const layoutSource=read('src/nour-layout.js');
for(const changes of [edits,release.changes]){
 assert.ok(changes.some(edit=>edit[2].includes(layoutSource)));
 assert.ok(changes.some(edit=>edit[2].includes("changeLayout(c)")));
 assert.ok(changes.some(edit=>edit[2].includes("layoutChoices()+")));
}
function loadLayout(saved,host=false){
 const ctx={pref:host?{mode:saved.mode,interlinear:saved.interlinear}:{...saved},matchMedia:()=>({matches:true})};
 if(host)ctx.initial={prefs:saved};
 vm.runInNewContext(sizeInit+layoutSource,ctx);
 return ctx;
}
const original={...large,mode:'flow',interlinear:false};
const reader=loadLayout(original);
assert.equal(reader.pref.layout,'regular');
reader.changeLayout('compact');
assert.equal(reader.pref.mode,'verses');
assert.equal(reader.pref.interlinear,true);
assert.equal(reader.pref.glossSize,12);
assert.equal(reader.pref.arabic,23);
assert.equal(reader.pref.latin,16);
assert.equal(reader.pref.tafSize,large.tafSize);
reader.pref.arabic=26;
reader.pref.glossSize=11;
reader.changeLayout('compact');
for(const host of [false,true]){
 const restored=loadLayout(structuredClone(reader.pref),host);
 assert.equal(restored.pref.layout,'compact');
 assert.equal(restored.pref.glossSize,11);
 restored.changeLayout('regular');
 for(const [key,value] of Object.entries(original))assert.equal(restored.pref[key],value,key);
 restored.changeLayout('compact');
 assert.equal(restored.pref.glossSize,11);
 assert.equal(restored.pref.arabic,26);
}
const invalid=loadLayout({layout:'compact',glossSize:10,otherLayout:{arabic:999,glossSize:11,interlinear:1}});
assert.equal(invalid.pref.glossSize,12);
invalid.changeLayout('regular');
assert.equal(invalid.pref.arabic,31);
assert.equal(invalid.pref.glossSize,15);
assert.equal(invalid.pref.interlinear,false);
const faces=read('src/nour-script.js');
assert.ok(edits.some(edit=>edit[2].includes(faces)));
const {scriptExcerpt,scriptWord,scriptChoices}=vm.runInNewContext(faces+'\n;({scriptExcerpt,scriptWord,scriptChoices})',{
 QURAN:[[],[[],[],['one two']]],chapterStudy:()=>({words:[[],[],[0,0,0,0,0,[4,7]]]}),
 t:title=>title,esc:x=>x,chooser:(key,title,items)=>items
});
const choices=scriptChoices();
assert.match(choices.madinah,/madinah".*>two<\/span>Madinah/);
assert.match(choices.amiri,/amiri".*>two<\/span>Amiri/);
assert.equal(scriptWord('abc','<span>abc</span>'),'<span>abc</span>');
for(const sign of ['\u06ea','\u06eb']){
 const token='a'+sign+'b';
 assert.equal(scriptExcerpt('x  '+token+' y'),'x  <span class="amiri-sign">'+token+'</span> y');
 assert.equal(scriptWord(token,'<i>'+token+'</i>'),'<span class="amiri-sign"><i>'+token+'</i></span>');
}
assert.doesNotMatch(tafsir,/fetch\(|XMLHttpRequest|https?:|innerHTML/);
// The compiler resolves one large, hash-pinned insert from the installed
// reader. Check its exact contents as well as the shared interface code.
const pack=edits.find(edit=>edit[2].startsWith('const nourMorphData='));
assert.equal(createHash('sha256').update(pack[2]).digest('hex'),release.wordPackHash);
const expanded=release.changes.map(([a,b,c])=>[a,b,c==='__NOUR_MORPH_DATA__'?pack[2]:c]);
for(const edit of edits)assert.ok(expanded.some(x=>x[0]===edit[0]&&x[1]===edit[1]&&x[2]===edit[2]));
assert.doesNotMatch(src,/fetch\(|\.postMessage\(|localStorage|sessionStorage|document\.cookie|\.sendBeacon\(/);
const prefs={lang:'en',translation:'en',commentary:'en'};
const rows=Buffer.from(JSON.stringify([[1,2,'Sample <tag> passage']]));
const packed=[[rows.length,rows.toString('base64')]];
const fake={
 NOUR_TAFSIR:{kathir:packed,maarif:[[2,'W10=']]},TextDecoder,atob,inflateNour:bytes=>bytes,
 modal:'',sheet:{open:false},studying:[1,2],
 M:[{name:'Example',count:2}],QURAN:[[['arabic A','french A','english A'],['arabic B','french B','english B']]],
 pref:prefs,t:(en,fr)=>prefs.lang==='fr'?fr:en,sr:()=>prefs.lang==='fr'?'Sourate':'Surah',
 chapterStudy:()=>({fr:['fr notes A','fr notes B'],en:['en notes A',null],ar:['ar notes A','ar notes B']}),
 tafLang:()=>prefs.commentary,esc:x=>x
};
const {askPrompt,askButton}=vm.runInNewContext(tafsir+'\n'+src+'\n;({askPrompt,askButton})',fake);
const sliders=[];
Object.assign(fake,{btn:()=>'',icon:()=>'',verseArabic:()=>'',translation:row=>'<p class="translation">'+row[2]+'</p>',
 slider:(id,title,min,max)=>{sliders.push([id,min,max]);return '<input id="'+id+'">'}});
vm.runInNewContext("tafReading(1,1,'')",fake);
assert.deepEqual(sliders,[['arabic',23,100],['tafSize',15,100]]);
// On entry, the slider under Arabic must target the actual verse translation.
sliders.length=0;
const panel=vm.runInNewContext('verseSizeControls()',fake);
assert.match(panel,/class="translation">english A/);
assert.deepEqual(sliders,[['arabic',23,100],['latin',15,100]]);
assert.ok(panel.includes(vm.runInNewContext('translationSlider()',fake)));
for(const [mode,translation] of [['flow','en'],['verses','none']]){
 fake.pref={...prefs,mode,translation};
 const result=vm.runInNewContext('verseSizeControls()',fake);
 assert.doesNotMatch(result,/id="latin"|class="translation"/);
}
fake.pref=prefs;
assert.match(askButton(1,2,'ayah'),/data-act="ask:1:2"/);
assert.match(askButton(1,2,'tafsir'),/data-act="askTafsir:1:2"/);
assert.match(askButton(1,0,'surah'),/data-act="ask:1:0"/);
const question='Example & question? #1 = 50%';
const first=askPrompt(1,1,'ayah','question',question);
assert.ok(first.includes(question)&&first.includes('1:1')&&first.includes('arabic A')&&first.includes('english A'));
assert.doesNotMatch(first,/notes|arabic B|french A/);
const chapter=askPrompt(1,0,'surah','deepen','');
assert.match(chapter,/1:1–2/);
assert.doesNotMatch(chapter,/arabic A|notes|Example & question/);
assert.match(askPrompt(1,2,'tafsir','analyze',''),/Al-Mukhtaṣar \(FR\) — fr notes B/);
prefs.commentary='ar';prefs.lang='fr';prefs.translation='both';
const deep=askPrompt(1,2,'tafsir','deepen','');
for(const value of ['Réponds en français','ar notes B','french B','english B'])assert.ok(deep.includes(value));
assert.ok(!deep.includes('notes A'));
assert.notEqual(deep,askPrompt(1,2,'tafsir','analyze',''));
prefs.translation='none';
assert.doesNotMatch(askPrompt(1,2,'ayah','analyze',''),/english B|french B/);
prefs.tafsir='kathir';
const together=askPrompt(1,2,'tafsir','deepen','');
assert.match(together,/Ibn Kathir · 1:1–2 \(EN\) — Sample <tag> passage/);
assert.doesNotMatch(together,/Mukhtaṣar/);
fake.modal='tafsir';fake.sheet.open=true;
vm.runInNewContext("tafCurrent='maarif'",fake);
const missing=askPrompt(1,2,'tafsir','analyze','');
assert.match(missing,/Al-Mukhtaṣar \(AR\) — ar notes B/);
assert.doesNotMatch(missing,/Sample|Ibn Kathir|Ma’arif/);
assert.equal(prefs.tafsir,'kathir');
fake.sheet.open=false;
assert.match(askPrompt(1,2,'tafsir','question','Example?'),/Ibn Kathir/);
const legacy={...fake,NOUR_TAFSIR:undefined};
const firstEdition=vm.runInNewContext(tafsir+'\n;tafForPrompt(1,1)',legacy);
assert.equal(firstEdition.name,'Al-Mukhtaṣar');
console.log('Nour study actions, prompt references, language fallback and distribution checks passed.');

// Independent scales survive the host's filtered preferences and the
// standalone reader's local settings without changing any size sliders.
for(const host of [false,true]){
 const r=loadLayout({...original,zoom:400},host);
 assert.equal(r.pref.zoom,400);
 r.changeLayout('compact');
 assert.equal(r.pref.zoom,100);
 r.pref.zoom=75;
 const next=loadLayout(structuredClone(r.pref),host);
 assert.equal(next.pref.zoom,75);
 next.changeLayout('regular');
 assert.equal(next.pref.zoom,400);
 assert.equal(next.pref.arabic,original.arabic);
 assert.equal(loadLayout({...original,zoom:401},host).pref.zoom,100);
}
for(const changes of [edits,release.changes]){
 assert.ok(changes.some(edit=>edit[2].includes('enableReadingZoom(')));
 assert.ok(changes.some(edit=>edit[2].includes("if(a==='zoom')")));
 assert.ok(changes.some(edit=>edit[2].includes("setProperty('--reading-scale'")));
}

// Exercise the same touch lifecycle with and without an active recitation.
for(const playing of [true,false]){
 let frame,top=250,saves=0,released=0;
 const listeners={},styles={},indicator={dataset:{},removeAttribute(){delete this.dataset.zoom}};
 const root={style:{setProperty(k,v){styles[k]=v}}};
 const word={
  isConnected:true,closest:()=>word,
  getBoundingClientRect:()=>({top,height:50,bottom:top+50}),
  style:{setProperty(k,v){styles.preview=v;top=350},removeProperty(){delete styles.preview}}
 };
 const ctx={
  page:{addEventListener(k,fn,options){assert.equal(options.passive,false);listeners[k]=fn},querySelectorAll:()=>[word]},
  view:'read',sheet:{open:false},innerHeight:640,document:{documentElement:root,elementFromPoint:()=>word},
  pref:{zoom:100,arabic:23,latin:16,glossSize:12},jumpMotion:playing?()=>{}:null,
  requestAnimationFrame(fn){frame=fn;return 1},cancelAnimationFrame(){frame=null},
  releaseJump(){released++},scrollBy(x,y){top-=y;ctx.scrollY+=y},scrollY:0,prevScroll:0,
  $:id=>id==='readerbar'?indicator:{},put(key){assert.equal(key,'prefs');saves++},setStyle(){}
 };
 vm.runInNewContext(read('src/nour-zoom.js'),ctx);
 function touch(kind,xs,target=word){
  const e={touches:xs.map(clientX=>({target,clientX,clientY:275})),cancelable:true,
   preventDefault(){this.prevented=true},stopPropagation(){this.stopped=true}};
  listeners['touch'+kind](e);
  assert.equal(e.prevented,e.stopped);
  return !!e.stopped
 }
 assert.equal(touch('start',[100]),false);
 assert.equal(touch('move',[110]),false);
 assert.equal(touch('start',[100,200],{closest:()=>null}),false);
 assert.equal(touch('start',[100,200]),true);
 assert.equal(touch('move',[100,202]),true);
 assert.equal(frame,undefined);
 touch('move',[100,250]);frame();
 assert.equal(styles.preview,1.5);
 assert.equal(top,playing?350:250);
 assert.equal(indicator.dataset.zoom,'150%');
 assert.equal(saves,0);
 touch('move',[100,550]);
 touch('end',[100]);
 assert.equal(frame,null);
 assert.equal(touch('move',[98]),true);
 touch('end',[]);
 assert.equal(touch('move',[99]),false);
 assert.equal(styles.preview,undefined);
 assert.equal(styles['--reading-scale'],4);
 assert.equal(indicator.dataset.zoom,undefined);
 assert.equal(saves,1);
 assert.equal(ctx.pref.zoom,400);
 assert.equal(!!released,!playing);
 ctx.adjustZoom(10);
 assert.equal(ctx.pref.zoom,400);
 touch('start',[50,250]);
 touch('move',[50,70]);
 touch('cancel',[]);
 assert.equal(ctx.pref.zoom,75);
 assert.equal(saves,3);
 ctx.adjustZoom(10);
 assert.equal(ctx.pref.zoom,85);
 ctx.adjustZoom(0);
 assert.deepEqual(ctx.pref,{zoom:100,arabic:23,latin:16,glossSize:12});
}
console.log('Nour text zoom passed gesture, playback, anchoring, preference and reset checks.');
