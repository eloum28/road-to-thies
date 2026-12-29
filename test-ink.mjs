import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const ink=vm.runInNewContext(readFileSync('src/free-ink.js','utf8')+'\nfreeInk');

const a=[];
assert.ok(ink.add(a,-.1,4.7));
assert.equal(ink.add(a,.2,5.3,.7),false);
assert.equal(ink.add(a,NaN,8),false);
ink.add(a,4,0,0);ink.add(a,1030,70000,1);
assert.deepEqual(a,[0,5,5,4,0,1,1024,65535,10]);
assert.ok(ink.valid(a));
for(const bad of [null,{},'abc',[],[1,2],[1,2,5,3],[-1,2,5],[1025,2,5],[0,65536,5],
 [0,-1,5],[1.1,2,5],[1,'2',5],[1,2,0],[1,2,11],[1,2,NaN],Array(3),Array(24003).fill(5)])
 assert.equal(ink.valid(bad),false);

const dot=[30,30,5],line=[30,30,5,130,30,5],corner=[...line,130,130,5];
assert.equal(ink.path([],3),'');
assert.match(ink.path(dot,4),/^M28 30A.*Z$/);
assert.equal(ink.path([...dot,...dot],4),ink.path(dot,4));
assert.notEqual(ink.path([30,30,1,130,30,10],4),ink.path(line,4));
assert.match(ink.path([...line,150,35,8],4),/Q/);
assert.ok(ink.hit(dot,33,34,5));
assert.ok(!ink.hit(dot,33,34,4));
assert.ok(ink.hit(line,80,32,2));
assert.ok(!ink.hit(line,140,30,4));
assert.ok(ink.hit(corner,132,70,3));
assert.ok(!ink.hit(corner,80,80,4));

const ramp=[...dot,80,30,10,130,30,5];
const retrace=[...corner,...dot];
for(const input of [dot,line,corner,ramp,retrace]){
 const output=ink.simplify(input);
 assert.notEqual(output,input);
 assert.deepEqual([...output],input);
 assert.doesNotMatch(ink.path(output,6),/NaN|Infinity|undefined/);
}
const dense=[];
for(let i=0;i<8000;i++)ink.add(dense,70,i,.7);
assert.equal(ink.add(dense,70,8000,.7),false);
const compact=ink.simplify(dense);
assert.ok(ink.valid(compact)&&compact.length<100);
assert.deepEqual([...compact.slice(-3)],[70,7999,7]);
console.log('Notebook pen geometry passed');

// A live trace keeps the current tip precise while legacy storage stays integer.
const tip=ink.pen();
assert.equal(tip.sample(NaN,1,.2),false);
assert.ok(tip.sample(2.1,3.9,.2));
assert.equal(tip.sample(2.12,3.91,.9),false);
assert.deepEqual([...tip.preview()],[2.1,3.9,2]);
tip.sample(8.4,5.6,.9);
tip.sample(10.75,8.2,0);
const live=tip.preview();
assert.deepEqual([...live.slice(-3,-1)],[10.75,8.2]);
assert.ok(live[5]>2&&live[5]<9);
assert.equal(live.at(-1),live[5]);
assert.deepEqual([...tip.finish()],[2,4,2,8,6,5,11,8,5]);
const tap=ink.pen();
tap.sample(150,90,.1);
assert.deepEqual([...tap.finish()],[150,90,1]);

function trace(setting,points){
 const pen=ink.pen(setting);
 let end;
 for(const p of points){
  pen.sample(...p);
  if(!pen.full())continue;
  const fixed=pen.seal(),tail=pen.preview();
  assert.ok(fixed.length<=65*3&&tail.length<=5*3);
  assert.deepEqual(fixed.slice(-3),tail.slice(0,3));
  if(end)assert.deepEqual(fixed.slice(0,3),end);
  end=fixed.slice(-3);
 }
 const result=pen.finish();
 assert.ok(ink.valid(result));
 assert.doesNotMatch(ink.path(result,4),/NaN|Infinity|undefined/);
 return result;
}
const jitter=Array.from({length:601},(_,i)=>[50+i,50+i*.07+1.25*Math.cos(2.9*i)+.42*Math.sin(1.5*i),.5]);
function distance(a){
 let length=0;
 for(let i=3;i<a.length;i+=3)length+=Math.hypot(a[i]-a[i-3],a[i+1]-a[i-2]);
 return length;
}
const light=trace('light',jitter),balanced=trace('balanced',jitter),strong=trace('strong',jitter);
assert.ok(distance(balanced)<distance(light)*.75);
assert.ok(distance(strong)<=distance(balanced));
assert.deepEqual(strong.slice(0,3),light.slice(0,3));
assert.deepEqual(strong.slice(-3),light.slice(-3));
const loop=Array.from({length:129},(_,i)=>[100+6*Math.sin(i*Math.PI/64),100+15*Math.cos(i*Math.PI/64),.5]);
for(const setting of ['light','balanced','strong']){
 const stroke=trace(setting,loop);
 assert.ok(ink.hit(stroke,94,100,2)&&ink.hit(stroke,106,100,2));
 assert.ok(ink.hit(stroke,100,85,2)&&!ink.hit(stroke,100,100,2));
}
console.log('Subpixel ink, smoothing, pressure, bounded previews, loop and tip preservation passed.');
