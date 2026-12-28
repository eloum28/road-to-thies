import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {webcrypto as crypto,randomBytes} from 'node:crypto';
const read=f=>readFileSync('src/'+f+'.js','utf8');
const memory=new Map();
const localStorage={getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,v),removeItem:k=>memory.delete(k)};
let blocked=false,activity=0;
const pin={locked:false,activity(){activity++}};
const homeURL='https://thies-solar-sample.example.chatgpt.site/';
const ctx={storeKey:'fixture',view:'solar',window:{tmPin:pin},cloudUser:{id:'one'},cloudClient:{},
 document:{documentElement:{hasAttribute:()=>blocked}},homeLinks:()=>[{url:homeURL}],
 crypto,atob,btoa,TextEncoder,TextDecoder,localStorage,clearTimeout};
const adapter=read('solar-frame');
const src=read('solar').replace('/*solar-frame*/',()=>JSON.stringify(adapter));
const api=vm.runInNewContext(read('pin-cache')+'\n'+src+
 '\n;({solarURL,solarLinked,solarOpen,solarClose,solarMessage,solarHTML,pinCache,install(h){solarHost=h}})',ctx);
assert.equal(api.solarURL(homeURL),'#solar');
assert.equal(api.solarLinked(),true);
const integrated='https://tm.gestionimo.com/#solar';
assert.equal(api.solarURL(integrated),'#solar');
ctx.homeLinks=()=>[{url:integrated}];
assert.equal(api.solarLinked(),true);
for(const url of ['https://tm.gestionimo.com/#apps','https://tm.gestionimo.com/?next=1#solar','https://sol.gestionimo.com/','https://tm.gestionimo.com.example/#solar'])
 assert.equal(api.solarURL(url),url);
for(const url of ['https://example.org/','https://thies-solar-sample.example.chatgpt.site.evil.test/',homeURL+'?query=1',homeURL+'other'])
 assert.equal(api.solarURL(url),url);
const user=ctx.cloudUser;ctx.cloudUser=null;
assert.equal(api.solarURL(homeURL),homeURL);assert.ok(!api.solarOpen());
ctx.cloudUser=user;assert.ok(api.solarOpen());
await assert.rejects(api.solarHTML(btoa('incorrect release')),/Unknown release/);
assert.doesNotMatch(adapter,/signInWithPassword|access_token|refresh_token|localStorage|sessionStorage/);
assert.doesNotMatch(src,/allow-same-origin|signInWithPassword|access_token|refresh_token/);
const cache=api.pinCache,key='fixture.solar.one';
assert.throws(()=>cache.setItem(key,'private'),/locked/);
await cache.open(user.id,randomBytes(32).toString('hex'));
const replies=[];
let reads=0,writes=0,closed=0,removed=0;
const host={pane:{isConnected:true},port:{postMessage:m=>replies.push(m),close(){closed++}},
 frame:{remove(){removed++}},id:user.id,key,api:{read:async()=>{reads++;return null},write:async()=>{writes++;return {revision:1}}}};
api.install(host);
const send=(op,extra={})=>api.solarMessage(host,{op,ticket:1,...extra});
await send('cache',{raw:'private draft'});assert.equal(replies.pop().ok,true);
assert.ok(memory.get(key).startsWith('tm-pin:'));assert.ok(!memory.get(key).includes('private draft'));
await send('open');assert.equal(replies.pop().result,'private draft');
await send('read');assert.equal(reads,1);replies.pop();
await send('activity');assert.equal(activity,1);
await send('write',{plan:{},rev:0});assert.equal(replies.pop().ok,false);assert.equal(writes,0);
const valid={plan:{version:3,notes:[],checked:[],log:[]},rev:0};
await send('write',valid);assert.equal(writes,1);assert.equal(replies.pop().ok,true);
for(const test of ['locked','curtain','other-user','other-view']){
 pin.locked=test==='locked';blocked=test==='curtain';
 ctx.cloudUser=test==='other-user'?{id:'two'}:user;
 ctx.view=test==='other-view'?'home':'solar';
 await send('activity');await send('write',valid);await send('read');
 await send('cache',{raw:'must not persist'});await send('open');
 assert.equal(activity,1);assert.equal(writes,1);assert.equal(reads,1);
 assert.equal(cache.getItem(key),'private draft');assert.equal(replies.length,0);
}
ctx.view='solar';
let resolve;
host.api.read=()=>new Promise(r=>resolve=r);
const late=send('read');api.solarClose();resolve({payload:'late'});await late;
assert.equal(replies.length,0);assert.equal(removed,1);assert.equal(closed,1);
cache.close();assert.throws(()=>cache.getItem(key),/locked/);
assert.match(read('roadmap'),/id="noteSolar"[^>]*href="#solar"[\s\S]*id="noteTopics"/);
assert.match(read('account-pin'),/function conceal[\s\S]*solarClose\(\)/);
console.log('Solar link, release integrity, PIN isolation, draft encryption, stale replies and account transitions passed.');
