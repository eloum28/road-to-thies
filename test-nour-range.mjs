import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {inflateRawSync} from 'node:zlib';
import {audioHost,audioUI} from './build-nour-audio.mjs';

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
const two=audioPassage([1,2],[1,3],true);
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
