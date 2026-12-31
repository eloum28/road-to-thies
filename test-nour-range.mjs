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
const unpacked=runInNewContext(portableAudioHost+';[nourVoices,nourAudioFiles]',{atob,TextDecoder,inflateNour:buf=>inflateRawSync(buf)});
assert.deepEqual(plain(unpacked),[read('voices'),read('audio-files')]);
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
 const labels={},landed=[],draws=[];
 let visible=[3,10],dialog=false;
 const node=()=>({dataset:{},setAttribute(){},append(){},addEventListener(){},
  querySelector(key){return labels[key]??=node()}});
 const media={duration:20,currentTime:0,paused:true,load(){},removeAttribute(){},
  get currentSrc(){return this.src},
  play(){this.paused=false;this.onplaying({type:'playing'});return Promise.resolve()},
  pause(){this.paused=true}};
 const reader={
  COUNTS,view:'read',auto:0,activeWord:null,jumpAnchor:null,current:visible,M:COUNTS.map((_,i)=>({name:'S'+(i+1)})),
  document:{createElement:type=>type==='audio'?media:node(),querySelector:()=>dialog,addEventListener(){}},
  readingControls:node(),reciterUI:null,voicePlayer:null,addEventListener(){},
  URL:{createObjectURL:()=>'blob:sample',revokeObjectURL(){}},setTimeout:()=>1,clearTimeout(){},
  $:()=>({querySelector:()=>null}),t:x=>x,icon:()=>'',releaseJump(){},
  remember(s,v){reader.current=[s,v]},draw(){draws.push(reader.current[0]);visible=reader.current},
  afterDraw(){},anchorAyah(v){assert.equal(visible[0],reader.current[0]);landed.push([visible[0],v])},
  reciterCall:async()=>({blob:{}}),faqihMarks:()=>({2:3,3:7,4:9,5:10,6:13,7:18})
 };
 const {makeRangePlayer,audioPoint}=runInNewContext(
  readFileSync('src/nour-range-player.js','utf8')+';({makeRangePlayer,audioPoint})',reader);
 const player=makeRangePlayer(()=>{},reason=>assert.fail(reason));
 async function ready(){await new Promise(setImmediate);media.onloadedmetadata()}
 player.play({id:'husary',start:[1,7],end:[2,1],each:2,cycles:1,rate:1});
 await ready();
 assert.deepEqual(landed.at(-1),[1,7]);
 media.onended();
 assert.deepEqual(landed.at(-1),[1,7]);
 media.onended();await ready();
 assert.deepEqual(landed.at(-1),[2,1]);
 assert.deepEqual(draws,[1,2]);
 player.stop();
 player.play({id:'local',start:[1,1],end:[1,7],each:1,cycles:1,rate:1});
 await ready();
 assert.deepEqual(landed.at(-1),[1,1]);
 media.currentTime=7;media.ontimeupdate();
 assert.deepEqual(landed.at(-1),[1,3]);
 assert.equal(labels.strong.textContent,'S1 1:3');
 dialog=true;media.currentTime=9.5;media.ontimeupdate();
 assert.deepEqual(landed.at(-1),[1,3]);
 dialog=false;media.ontimeupdate();
 assert.deepEqual(landed.at(-1),[1,4]);
 player.pause();media.currentTime=3.1;media.onseeked({type:'seeked'});
 assert.deepEqual(landed.at(-1),[1,2]);
 assert.deepEqual(draws,[1,2,1]);
 player.stop();
 assert.equal(audioPoint([1,1,7],6,{2:6.5},{2:4,3:7}).v,1);
 assert.equal(audioPoint([1,1,7],6,{2:4,5:10}).exact,false);
 assert.equal(audioPoint([1,3,4],15,null,{4:12,5:15}).v,4);
 console.log('Nour reader followed the active audio across chapters, loops, dialogs and paused seeks.');
}
