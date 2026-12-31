import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {inflateRawSync} from 'node:zlib';
import {audioHost,audioUI,portableAudioHost} from './build-nour-audio.mjs';

const read=name=>JSON.parse(readFileSync('src/nour-'+name+'.json','utf8'));
const plain=value=>JSON.parse(JSON.stringify(value));
const index=read('audio-index'),COUNTS=index.surahs.map(row=>row[2].length);
const decoded=runInNewContext(audioHost+';nourRecordingIndex',{atob});
assert.deepEqual(plain(decoded),index,'The expanded recording index must be unchanged');

// Exercise the exact code delivered to the private reader and offline file.
const {audioPassage,audioSequence,audioBounds,rangeTime,faqihMarks}=runInNewContext(
 audioUI+';({audioPassage,audioSequence,audioBounds,rangeTime,faqihMarks})',
 {atob,COUNTS,inflateNour:buf=>inflateRawSync(buf),paths:{},
  document:{body:{append(){}},createElement(){return {}}}});
assert.deepEqual(plain(audioPassage([1,6],[3,2],false)),[[1,6,7],[2,1,286],[3,1,2]]);
assert.deepEqual(plain(audioPassage([1,7],[2,2],true)),[[1,7,7],[2,1,1],[2,2,2]]);
assert.equal(audioPassage([1,1],[114,6],true).length,6236);
const unpacked=runInNewContext(portableAudioHost+';[nourVoices,nourAudioFiles,nourRecordingIndex]',{atob,TextDecoder,inflateNour:buf=>inflateRawSync(buf)});
assert.deepEqual(plain(unpacked),[read('voices'),read('audio-files'),index]);
const two=audioPassage([1,2],[1,3],true);
assert.deepEqual(Array.from(audioSequence(two,2,1,'dual'),({item,voice})=>item[1]+voice),
 ['2mishary','2walk','2mishary','2walk','3mishary','3walk','3mishary','3walk']);
const steps=Array.from(audioSequence(two,2,2),({item,play,pass})=>[item[1],play,pass]);
assert.deepEqual(steps,[[2,1,1],[2,2,1],[3,1,1],[3,2,1],[2,1,2],[2,2,2],[3,1,2],[3,2,2]]);
const forever=audioSequence(two,1,Infinity),hold=audioSequence(two,Infinity,1);
for(let k=0;k<20;k++){
 assert.equal(forever.next().value.item[1],2+k%2);
 assert.equal(hold.next().value.item[1],2)
}
assert.equal(rangeTime(3661.2),'1:01:01');
assert.deepEqual(plain(audioBounds([1,1,7],100)),[0,100]);
assert.deepEqual(plain(audioBounds([1,2,4],100,{2:10},{2:11,5:60})),[10,60]);
assert.deepEqual(plain(audioBounds([1,7,7],100,{7:90})),[90,100]);
for(const marks of [{},{2:90},{2:90,3:100.1},{2:90,3:80}]){
 assert.throws(()=>audioBounds([1,2,2],100,marks),/timing/)
}
const rows=read('faqih'),name='Mohamad Fahiq';
let verified=0;
for(const [i,row] of rows.entries()){
 if(!row){
  assert.equal(faqihMarks(name,i+1,0),undefined);
  continue
 }
 const [ms,starts]=row,d=ms/1000;
 assert.equal(faqihMarks('Another reciter',i+1,d),undefined);
 assert.equal(faqihMarks(name,i+1,d+.3),undefined);
 const map=faqihMarks(name,i+1,d);
 for(let k=0;k<starts.length;k++){
  const [a,b]=audioBounds([i+1,k+1,k+1],d,null,map);
  assert.ok(Math.abs(a*1000-starts[k])<=5.001);
  assert.ok(Math.abs(b*1000-(starts[k+1]??ms))<=5.001);
  verified++
 }
}
assert.equal(verified,5848);
assert.equal(faqihMarks('Muhammad Al-Faqih',1,37)[2],5.05);
assert.equal(faqihMarks('محمد الفقيه',1,37)[3],8.83);
console.log('Nour audio passed passage order, repeat loops, manual marks, packed word index and '+verified+' timing checks.');

// Run the media callbacks against a fake clock and a reader on a different
// chapter. Only a chapter change should redraw the page, even across repeats.
{
 const labels={},landed=[],draws=[],loads=[],urls=new Set(),marked=new Set();
 let visible=[3,10],dialog=false,media,created=0;
 const node=()=>({dataset:{},setAttribute(){},append(){},addEventListener(){},
  querySelector(key){return labels[key]??=node()}});
 const verses=Array.from({length:8},(_,i)=>({isConnected:true,classList:{
  add:name=>{if(name==='audio-active')marked.add(i)},
  remove:name=>{if(name==='audio-active')marked.delete(i)}
 }}));
 function makeMedia(){
  const item={duration:20,currentTime:0,paused:true,load(){},removeAttribute(){},
   get currentSrc(){return this.src},replaceWith(other){media=other},
   play(){this.paused=false;this.onplaying({type:'playing'});return Promise.resolve()},
   pause(){this.paused=true}};
  media??=item;
  return item
 }
 const reader={
  COUNTS,view:'read',auto:0,activeWord:null,jumpAnchor:null,current:visible,M:COUNTS.map((_,i)=>({name:'S'+(i+1)})),
  document:{createElement:type=>type==='audio'?makeMedia():node(),getElementsByTagName:()=>[{open:dialog}],addEventListener(){}},
  readingControls:node(),reciterUI:null,voicePlayer:null,addEventListener(){},
  URL:{createObjectURL(){const u='blob:'+(++created);urls.add(u);return u},
   revokeObjectURL(u){assert.ok(urls.delete(u))}},setTimeout:()=>1,clearTimeout(){},
  $:id=>verses[+id.slice(1)]||{querySelector:()=>null},t:x=>x,icon:()=>'',releaseJump(){},
  remember(s,v){reader.current=[s,v]},draw(){draws.push(reader.current[0]);visible=reader.current},
  afterDraw(){},anchorAyah(v){assert.equal(visible[0],reader.current[0]);landed.push([visible[0],v])},
  reciterCall:async(action,m)=>{
   if(action==='verse'&&m.task==='load')loads.push([m.voice,m.s,m.v,m.online]);
   return {blob:{}}
  },faqihMarks:()=>({2:3,3:7,4:9,5:10,6:13,7:18})
 };
 const {makeRangePlayer,audioPoint}=runInNewContext(
  readFileSync('src/nour-range-player.js','utf8')+';({makeRangePlayer,audioPoint})',reader);
 const player=makeRangePlayer(()=>{},reason=>assert.fail(reason));
 async function ready(){await new Promise(setImmediate);media.onloadedmetadata()}
 player.play({id:'husary',start:[1,7],end:[2,1],each:2,cycles:1,rate:1});
 await ready();
 assert.deepEqual(landed.at(-1),[1,7]);
 assert.equal(loads.length,1,'Repeat the same recording without another request');
 media.onended();
 assert.deepEqual(landed.at(-1),[1,7]);
 assert.equal(loads.length,2,'Start preloading before the second play ends');
 media.onended();await ready();
 assert.deepEqual(landed.at(-1),[2,1]);
 assert.deepEqual(draws,[1,2]);
 player.stop();
 player.play({id:'local',start:[1,1],end:[1,7],each:1,cycles:1,rate:1});
 await ready();
 assert.deepEqual(landed.at(-1),[1,1]);
 media.currentTime=7;media.ontimeupdate();
 assert.deepEqual(landed.at(-1),[1,3]);
 assert.deepEqual([...marked],[3]);
 assert.equal(labels.strong.textContent,'S1 1:3');
 dialog=true;media.currentTime=9.5;media.ontimeupdate();
 assert.deepEqual(landed.at(-1),[1,3]);
 dialog=false;media.ontimeupdate();
 assert.deepEqual(landed.at(-1),[1,4]);
 player.pause();media.currentTime=3.1;media.onseeked({type:'seeked'});
 assert.deepEqual(landed.at(-1),[1,2]);
 assert.deepEqual([...marked],[2]);
 assert.deepEqual(draws,[1,2,1]);
 player.stop();
 assert.equal(marked.size,0);
 assert.equal(urls.size,0);
 const flush=()=>new Promise(setImmediate);
 const options={id:'dual',remote:true,online:false,start:[3,4],end:[3,5],each:1,cycles:1,rate:1};
 loads.length=0;
 const call=reader.reciterCall;
 const ordinary=reader.document.createElement;
 reader.document.createElement=type=>type==='audio'?Object.assign(makeMedia(),{readyState:4}):ordinary(type);
 player.play(options);await ready();await flush();
 assert.deepEqual(loads,[['mishary',3,4,false],['walk',3,4,false]]);
 assert.equal(urls.size,2);
 const first=media;
 media.onended();
 assert.notEqual(media,first);
 assert.ok(first.paused&&!media.paused,'Switch directly to the prepared clip');
 assert.deepEqual([...marked],[4]);
 await flush();media.onended();await flush();
 assert.deepEqual([...marked],[5]);
 assert.deepEqual(loads.slice(2),[['mishary',3,5,false],['walk',3,5,false]]);
 media.onended();media.onended();
 assert.equal(loads.length,4);
 assert.equal(urls.size,0);
 assert.equal(marked.size,0);
 let pending;
 reader.reciterCall=(action,m)=>m.voice==='walk'?new Promise(r=>{pending=r}):call(action,m);
 player.play(options);await ready();
 const total=created;
 player.stop();pending({blob:{}});await flush();
 assert.equal(created,total,'Stopped sessions must not stage late responses');
 assert.equal(urls.size,0);
 let retries=0;
 reader.reciterCall=(action,m)=>m.voice==='walk'&&!retries++?Promise.reject(Error('network')):call(action,m);
 player.play(options);await ready();await flush();
 assert.equal(media.paused,false,'A failed preload leaves the current clip playing');
 media.onended();await ready();
 assert.equal(retries,2,'Retry once at the boundary without skipping the clip');
 await flush();player.stop();assert.equal(urls.size,0);
 assert.equal(marked.size,0);
 reader.reciterCall=call;loads.length=0;
 player.play({...options,full:true,id:'whole',start:[1,1],end:[2,286]});await ready();await flush();
 assert.equal(loads.length,1,'Never preload an additional full-surah recording');
 assert.equal(marked.size,0,'Untimed surahs must not show a guessed highlight');
 player.stop();
 assert.equal(audioPoint([1,1,7],6,{2:6.5},{2:4,3:7}).v,1);
 assert.equal(audioPoint([1,1,7],6,{2:4,5:10}).exact,false);
 assert.equal(audioPoint([1,3,4],15,null,{4:12,5:15}).v,4);
 console.log('Nour reader followed the active audio across chapters, loops, dialogs and paused seeks.');
}

// Simulate a small phone with a sticky toolbar, fixed player and a long
// translation. Scrolling must be driven by the ayah clock, not a timer or
// the height of the entire article.
{
 let height=1140,dockTop=560,dialog=false,reduced=false,frame,atRest=0;
 const listeners=new Map(),controls={append(){},getBoundingClientRect:()=>({top:dockTop})};
 const rect=(top,height)=>({getBoundingClientRect:()=>({top:top-env.scrollY,height})});
 const arabic={getBoundingClientRect:()=>({top:1040-env.scrollY,height})};
 const verse={...rect(1000,2300),isConnected:true,classList:{add(){},remove(){}},
  querySelector:q=>q.includes('translation')?rect(2200,860):arabic};
 const verses={querySelector:()=>null,parentElement:{style:{}},nextElementSibling:{getBoundingClientRect:()=>({bottom:3580-env.scrollY})}};
 const nodes={readerbar:{getBoundingClientRect:()=>({bottom:65})},v7:verse,verses};
 const media={currentTime:0,duration:59,paused:false};
 const env={paths:{},COUNTS,view:'read',current:[3,7],auto:0,manualScroll:false,activeWord:null,
  innerHeight:640,scrollY:0,prevScroll:0,$:id=>nodes[id],sheet:{open:false},
  document:{body:{append(){}},createElement:()=>controls,getElementsByTagName:()=>[{open:dialog}]},
  matchMedia:()=>({matches:reduced}),addEventListener:(k,f)=>listeners.set(k,f),
  removeEventListener:k=>listeners.delete(k),requestAnimationFrame:f=>{frame=f;return 1},
  cancelAnimationFrame(){frame=null},scrollTo(x,y){env.scrollY=y},remember(){},
  align(){api.positionJump(verse)}};
 const api=runInNewContext(audioUI+'\n'+readFileSync('src/nour-jump.js','utf8')+
  '\n;({followAyah,followPassage,endAudioFollow,audioPoint,positionJump,releaseJump})',env);
 function play(time,voice='husary',from=0,to=59){
  media.currentTime=time;
  api.followPassage(media,3,api.audioPoint([3,7,7],time,null,null,from),to,voice);
  return env.scrollY
 }
 api.followAyah(3,7);
 atRest=env.scrollY;
 assert.equal(atRest,920);
 assert.equal(play(0),atRest);
 const middle=play(29.5);
 assert.ok(middle>atRest);
 media.currentTime=30.5;frame();
 assert.ok(env.scrollY>middle);
 const late=play(49);
 assert.ok(late>middle);
 assert.ok(1040+height-env.scrollY<=dockTop-11,'Last Arabic row is above the player');
 assert.equal(play(58.9),late,'Do not drift into the translation');
 media.paused=true;
 assert.equal(play(29.5),middle,'Backward seek while paused');
 dockTop=460;
 listeners.get('resize')();
 assert.ok(env.scrollY>middle,'Keep the passage visible after rotation');
 dockTop=560;
 assert.equal(play(0),atRest,'Replay starts at the beginning');
 assert.equal(play(129.5,'local',100,159),middle,'Use the selected ayah bounds');
 const marks={7:100,8:159};
 media.currentTime=129.5;
 api.followPassage(media,3,api.audioPoint([3,1,200],129.5,marks),3600);
 assert.equal(env.scrollY,middle,'Timed full-surah playback');
 media.currentTime=150;
 api.followPassage(media,3,api.audioPoint([3,1,200],150,{7:100,9:200}),3600);
 assert.equal(env.scrollY,middle,'Do not guess across a missing boundary');
 dialog=true;assert.equal(play(56),middle);dialog=false;
 env.auto=1;assert.equal(play(56),middle);env.auto=0;
 env.document.hidden=true;assert.equal(play(56),middle);env.document.hidden=false;
 env.activeWord={};assert.equal(play(56),middle);env.activeWord=null;
 assert.ok(play(40,'walk')>late,'Follow visible spoken English separately');
 height=120;
 assert.equal(play(58),atRest,'Short Arabic with long translation');
 height=1140;reduced=true;media.paused=false;frame=null;
 assert.ok(play(40)>atRest);assert.equal(frame,null);
 reduced=false;play(30);
 const pending=frame;
 api.releaseJump();env.scrollY=67;media.currentTime=37;pending();
 assert.equal(play(45),67,'A swipe releases the current ayah');
 api.followAyah(3,7);
 assert.equal(play(49),late);
 api.endAudioFollow(media);
 assert.equal(listeners.has('resize'),false);
 assert.equal(play(0),late,'Unloading audio must not rewind the page');
 console.log('Long ayah playback passed phone, seek, repeat, manual scroll, reflow and partial timing checks.');
}
