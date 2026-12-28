import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';
import {randomBytes,randomInt} from 'node:crypto';

const source=fs.readFileSync('src/account-pin.js','utf8');
const events=()=>({listeners:{},addEventListener(k,f){this.listeners[k]=f}});
const noop=()=>{};
const random=n=>randomBytes(n).toString('hex');
const key=random(32),session={user:{id:'test'}},logs=[];
let current,lease,code,offline=false,now=0,poll,mask=false,read=false,idleMinutes=15,lastRenewAge;
const fields={},dialog={
 ...events(),open:false,showModal(){this.open=true},close(){this.open=false},
 setAttribute(k,v){this[k]=v},
 replaceChildren(){this.innerHTML=''},
 querySelector(selector){return selector==='.pinCode'?fields.code:{focus:noop}},
 querySelectorAll(selector){return selector==='[data-minutes]'?this.presets:[]},
 set innerHTML(html){
  this.markup=html;
  this.presets=Array.from(html.matchAll(/data-minutes="(\d+)" aria-pressed="(true|false)"/g),([,minutes,pressed])=>({
   dataset:{minutes},'aria-pressed':pressed,setAttribute:this.setAttribute,
   closest(selector){return selector==='[data-minutes]'?this:null}
  }));
  for(const k of Object.keys(fields))delete fields[k];
  for(const [,id] of html.matchAll(/id="([^"]+)"/g))fields['#'+id]={focus:noop,value:''};
  if(html.includes('class="pinCode"'))fields.code={};
 }
};
const win={...events(),thiesCloudClient:{}};
const document={...events(),querySelectorAll:()=>[],documentElement:{toggleAttribute(k,v){mask=v}}};
function rpc(name,{p_owner,p_action,p_new,p_current,p_lease}){
 assert.equal(name,'tm_home_pin');assert.equal(p_owner,session.user.id);
 logs.push(p_action);
 if(offline)return {abortSignal:async()=>({error:true})};
 let data;
 if(p_action==='status'||p_action==='renew'){
  if(p_action==='renew')lastRenewAge=p_new;
  data=current?{enabled:true,unlocked:!!lease&&lease===p_lease}:{enabled:false,cache:code?key:null};
 }else if(p_action==='lock'){
  lease=null;data={enabled:true};
 }else if(p_action==='timeout'&&(!lease||p_lease!==lease)){
  data={error:'locked'};
 }else if((p_action==='recover'?code:current)!==(p_current||undefined)){
  data={error:'incorrect'};
 }else if(p_action==='timeout'){
  assert.equal(typeof p_new,'string');
  assert.ok(Number.isInteger(+p_new)&&+p_new>=1&&+p_new<=120);
  idleMinutes=+p_new;data={enabled:true,unlocked:true};
 }else if(p_action==='remove'){
  current=lease=null;data={enabled:false,cache:key};
 }else{
  lease=random(32);
  data={enabled:true,lease,unlocked:true,cache:key};
  if(p_new){current=p_new;code=data.recovery=random(16)}
 }
 if(data.enabled)data.idle_minutes=idleMinutes;
 return {abortSignal:async()=>({data})};
}
const ui=vm.createContext({
 window:win,document,location:{protocol:'https:'},AbortSignal,Date:{now:()=>now},
 setInterval:f=>{poll=f},$:k=>k==='#pinDialog'?dialog:fields[k],
 cloudClient:{rpc},cloudDialog:null,
 localStorage:{setItem:(k,v)=>assert.deepEqual(JSON.parse(v),{id:'test',at:now})},
 pinCache:{async open(id,k){assert.equal(id,'test');if(current)assert.equal(k,key);logs.push('cache')},close:noop},
 activateCloud:async s=>{read=!!s;logs.push(s?'activate':'guest')},
 cloudUpdate:noop,updateHomeCloud:noop,tickCloud:noop,syncBudget:noop,workspaceSync:noop,
 endDictation:noop,toast:noop
});
vm.runInContext(source,ui);
const controller=win.tmPin;
const tick=()=>new Promise(resolve=>setImmediate(resolve));
const action=pin=>dialog.listeners.click({target:{closest:()=>({dataset:{pin}})}});
const submit=(old,next,confirmation=next)=>{
 if(old)fields['#pinCurrent'].value=old;
 if(next){fields['#pinNew'].value=next;fields['#pinConfirm'].value=confirmation}
 return dialog.listeners.submit({preventDefault:noop,target:{elements:[]}});
};
// This VM submits forms directly, so also check the browser's actual constraints.
function checkPinFields(count){
 const inputs=dialog.markup.match(/<input\b[^>]*inputmode="numeric"[^>]*>/g)||[];
 assert.equal(inputs.length,count);
 for(const input of inputs){
  assert.match(input,/minlength="4"/);
  assert.match(input,/maxlength="12"/);
  const pattern=new RegExp('^(?:'+input.match(/pattern="([^"]+)"/)[1]+')$');
  for(let length=3;length<=13;length++)
   assert.equal(pattern.test('0'.repeat(length)),length>=4&&length<=12);
  assert.ok(!pattern.test('12a4')&&!pattern.test('123 4'));
 }
}
const password=random(14);
let accepted=false;
ui.cloudClient.auth={
 async signInWithPassword(input){
  assert.equal(input.email,'test@example.invalid');
  if(!accepted)return {error:{message:'Rejected'}};
  assert.equal(input.password,password);
  return {data:{session}};
 },
 async signOut(){return {error:null}}
};
ui.pinCache.flush=async()=>{};
async function login(){
 fields['#tmEmail'].value='test@example.invalid';
 fields['#tmPassword'].value=password;
 await submit();
}
const first='00'+randomInt(10,100),legacy=String(randomInt(100000,1000000)),second=legacy+legacy;
assert.ok(mask);
await controller.auth(null);
assert.ok(mask&&controller.locked&&dialog.open&&!controller.enabled);
assert.match(dialog.markup,/Sign in to TM Home/);
assert.doesNotMatch(dialog.markup,/guest|Create account|Cancel/i);
let escaped=true;
dialog.listeners.cancel({preventDefault(){escaped=false}});
assert.ok(!escaped&&mask&&dialog.open);
assert.equal(dialog.closedby,'none');
let suppressed=false;
dialog.listeners.keydown({key:'Escape',stopPropagation:noop,preventDefault(){suppressed=true}});
assert.ok(suppressed);
dialog.close();dialog.listeners.close();assert.ok(mask&&dialog.open);
await controller.auth({user:{id:'guest',is_anonymous:true}});
await login();
assert.equal(fields['#tmPassword'].value,'');
assert.ok(mask&&controller.locked&&!read);
assert.deepEqual(logs,[]);
accepted=true;
await login();
assert.ok(!mask&&read);
assert.deepEqual(logs,['status','cache','activate']);
controller.settings();assert.match(dialog.markup,/Set up your PIN/);
assert.equal(dialog.closedby,'closerequest');
checkPinFields(2);
await submit(null,first,second);
assert.ok(!current);assert.match(fields['#pinMessage'].textContent,/match/);
await submit(null,first);
assert.equal(current,first);
assert.equal(fields.code.textContent.replaceAll(' ','').toLowerCase(),code);
await submit();
assert.ok(!dialog.open&&controller.enabled);
assert.equal(controller.idleMinutes,15);
controller.lock();assert.ok(mask&&dialog.open&&!lease);
checkPinFields(1);
let prevented=false;dialog.listeners.cancel({preventDefault(){prevented=true}});
assert.ok(prevented&&mask);
await controller.auth(session);
assert.ok(mask,'Auth refresh cannot open the workspace');
await submit(second);
assert.ok(mask);assert.match(fields['#pinMessage'].textContent,/match/);
await submit(first);assert.ok(!mask&&lease);
controller.settings();checkPinFields(3);await submit(first,legacy);await submit();
controller.lock();await submit(legacy);assert.ok(!mask&&lease);
controller.settings();await submit(legacy,second);
assert.equal(current,second);await submit();
now+=15*60000;poll();assert.ok(mask);
await submit(second);assert.ok(!mask);
lease=null;now+=31000;poll();await tick();
assert.ok(mask,'Another device revoked access');
await action('recover');checkPinFields(2);
assert.match(dialog.markup,/<input[^>]*id="pinCurrent"[^>]*maxlength="64"/);
await submit(code.toUpperCase(),first);await submit();
assert.equal(current,first);assert.ok(!mask);
await controller.auth(null);logs.length=0;
assert.ok(mask&&controller.locked&&!read);
assert.match(dialog.markup,/Sign in to TM Home/);
await login();
assert.ok(!read&&mask);assert.deepEqual(logs,['status']);
assert.match(dialog.markup,/Unlock TM Home/);
await action('signout');
assert.ok(!read&&mask);
assert.match(dialog.markup,/Sign in to TM Home/);
logs.length=0;
await controller.auth(session);
assert.ok(!read&&mask);assert.deepEqual(logs,['status']);
await submit(first);assert.ok(read&&!mask);

// Only a valid choice, the current PIN and a live unlock can update the setting.
const timeout=async(minutes,pin=first)=>{
 fields['#pinMinutes'].value=String(minutes);
 await submit(pin);
};
controller.autoLock();
const minutesInput=dialog.markup.match(/<input\b[^>]*id="pinMinutes"[^>]*>/)?.[0];
assert.match(minutesInput,/min="1"/);
assert.match(minutesInput,/max="120"/);
const selected=()=>dialog.presets.filter(p=>p['aria-pressed']==='true').map(p=>p.dataset.minutes);
assert.deepEqual(selected(),['15']);
await dialog.listeners.click({target:dialog.presets.find(p=>p.dataset.minutes==='5')});
assert.equal(fields['#pinMinutes'].value,'5');
assert.deepEqual(selected(),['5']);
fields['#pinMinutes'].value='17';
dialog.listeners.input({target:{id:'pinMinutes'}});
assert.deepEqual(selected(),[]);
assert.equal(controller.idleMinutes,15,'Choosing a preset must not save it without confirmation');
const initialLease=lease,initialCode=code,beforeInvalid=logs.length;
for(const invalid of ['',0,-1,1.5,121]){
 await timeout(invalid);
 assert.equal(logs.length,beforeInvalid);
 assert.equal(controller.idleMinutes,15);
}
await timeout(5,second);
assert.equal(logs.at(-1),'timeout');
assert.equal(controller.idleMinutes,15);
assert.ok(dialog.open&&fields['#pinMessage'].textContent);
await timeout(5);
assert.equal(idleMinutes,5);
assert.equal(controller.idleMinutes,5);
assert.ok(!dialog.open&&!mask);
assert.equal(lease,initialLease);
assert.equal(code,initialCode);
assert.equal(current,first);

// Activity resets the clock. Background checks must never count as activity.
now+=4*60000;poll();await tick();assert.ok(!mask);
win.listeners.keydown();
now+=5*60000-1;poll();await tick();assert.ok(!mask);
now++;poll();await tick();assert.ok(mask);
await submit(first);
controller.settings();await submit(first,legacy);await submit();
assert.equal(controller.idleMinutes,5);
await controller.auth(null);await controller.auth(session);
assert.ok(mask);await submit(legacy);
assert.equal(controller.idleMinutes,5);
controller.settings();await submit(legacy,first);await submit();
controller.autoLock();await timeout(120);
assert.equal(controller.idleMinutes,120);
now+=120*60000-1;poll();await tick();assert.ok(!mask);
now++;poll();await tick();assert.ok(mask);
await submit(first);

// A shorter interval saved elsewhere applies to elapsed idle time on this tab.
idleMinutes=1;now+=61000;poll();await tick();
assert.ok(mask,'Apply a remotely shortened interval at the next check');
await submit(first);
assert.equal(controller.idleMinutes,1);
assert.equal(controller.idleLabel,'1 minute');
// A keypress after a pause must reach the server before its one-minute deadline.
now+=30000;poll();await tick();
assert.equal(lastRenewAge,'30000');
const beforeInput=logs.length;
now+=20000;win.listeners.keydown();await tick();
assert.deepEqual(logs.slice(beforeInput),['renew']);
assert.equal(lastRenewAge,'0');
now+=10000;poll();await tick();assert.ok(!mask);
controller.autoLock();lease=null;await timeout(15);
assert.ok(mask,'An expired lease cannot be used to extend the timeout');
assert.equal(idleMinutes,1);
await submit(first);
controller.autoLock();await timeout(15);
assert.equal(controller.idleMinutes,15);
console.log('Auto-lock choices, PIN and lease checks, idle activity, account persistence and remote shortening passed.');

controller.settings();await action('remove');checkPinFields(1);await submit(first);
assert.ok(!controller.enabled&&!mask);
await controller.auth(null);offline=true;
await controller.auth(session);
assert.ok(!read&&mask);assert.match(dialog.markup,/Try again/);
offline=false;await submit();
assert.ok(read&&!mask);
// A missing sign-in client must keep hosted routes closed. File exports stay offline.
const missing={...events()};
vm.runInNewContext(source,{...ui,window:missing});
assert.ok(missing.tmPin.locked&&mask);
assert.match(dialog.markup,/Reload/);
const local={};
vm.runInNewContext(source,{window:local,location:{protocol:'file:'},$:()=>dialog});
assert.equal(local.tmPin,null);
console.log('Signed-out, anonymous, sign-in failure, second browser, sign-out, missing client and offline export tests passed.');
console.log('Account PIN, startup ordering, lock, refresh, recovery, rotation, idle, revocation and network retry passed.');
