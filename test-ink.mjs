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
