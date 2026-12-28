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
function control(dataset={}){
 return {dataset,textContent:'',hidden:false,disabled:false,
  setAttribute(k,v){this[k]=v},
  closest(selector){return Object.keys(this.dataset).some(k=>selector==='[data-'+k+']')?this:null},
  focus(){
   if(document.activeElement===this)return;
   document.activeElement=this;
   dialog.listeners.focusin?.({target:this});
  }
 };
}
const fields={},dialog={
 ...events(),open:false,showModal(){this.open=true},close(){this.open=false},
 setAttribute(k,v){this[k]=v},
 replaceChildren(){this.innerHTML=''},
 querySelector(selector){
  if(selector==='.pinCode')return fields.code;
  if(selector==='input,button')return fields['#tmEmail']||fields['#pinMinutes']||this.secrets[0]||fields['#pinSubmit'];
  return fields[selector]||null;
 },
 querySelectorAll(selector){
  return selector==='[data-minutes]'?this.presets:selector==='[data-secret]'?this.secrets:[];
 },
 set innerHTML(html){
  this.markup=html;
  this.presets=Array.from(html.matchAll(/data-minutes="(\d+)" aria-pressed="(true|false)"/g),([,minutes,pressed])=>({
   dataset:{minutes},'aria-pressed':pressed,setAttribute:this.setAttribute,
   closest(selector){return selector==='[data-minutes]'?this:null}
  }));
  for(const k of Object.keys(fields))delete fields[k];
  this.secrets=[];
  for(const [,tag,attrs,id] of html.matchAll(/<(\w+)\b([^>]*?\bid="([^"]+)"[^>]*)>/g)){
   const el=fields['#'+id]=control();
   el.id=id;el.tagName=tag.toUpperCase();
   if(tag==='input')el.value='';
   if(tag==='form'){
    el.elements=[];
    el.requestSubmit=()=>this.listeners.submit({target:el,preventDefault:noop});
   }
   if(attrs.includes('data-secret')){
    el.dataset.secret=id;
    this.secrets.push(el);
   }
  }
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
  if(p_new){current=p_new;code=data.recovery='abcdef'+random(13)}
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
const click=target=>dialog.listeners.click({target,preventDefault:noop});
const action=pin=>click(control({pin}));
const press=key=>{
 assert.ok(fields['#pinPad'].innerHTML.includes('data-key="'+key+'"'),'Missing key '+key);
 return click(control({key}));
};
const keydown=(key,target=document.activeElement)=>dialog.listeners.keydown({key,target,stopPropagation:noop,preventDefault:noop});
const paste=text=>dialog.listeners.paste({target:fields['#pinCurrent'],clipboardData:{getData:()=>text},preventDefault:noop});
async function typeSecret(id,value){
 const field=fields['#'+id];
 field.focus();
 await click(field);
 await press('clear');
 for(const digit of value.toUpperCase())await press(digit);
}
const submit=async(old,next,confirmation=next)=>{
 if(old)await typeSecret('pinCurrent',old);
 if(next){await typeSecret('pinNew',next);await typeSecret('pinConfirm',confirmation)}
 return (fields['#pinForm']||fields['#tmLoginForm']).requestSubmit();
};
// Only the actual account sign-in should present password fields to a browser.
function checkPinFields(count){
 assert.equal(dialog.secrets.length,count);
 assert.doesNotMatch(dialog.markup,/type="password"|autocomplete="(?:current|new)-password"/);
 assert.doesNotMatch(fields['#pinPad'].innerHTML,/<input\b/);
 for(const el of dialog.secrets)assert.equal(el.tagName,'BUTTON');
 for(const input of dialog.markup.match(/<input\b[^>]*>/g)||[])assert.match(input,/id="pinMinutes"/);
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
assert.match(dialog.markup,/type="email"[^>]*autocomplete="username"/);
assert.match(dialog.markup,/type="password"[^>]*autocomplete="current-password"/);
assert.equal(dialog.secrets.length,0);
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
await typeSecret('pinNew',first);
assert.equal(fields['#pinSubmit'].textContent,'Next');
keydown('Enter');
assert.equal(document.activeElement.id,'pinConfirm');
assert.ok(dialog.open&&!current,'Next must not submit an unconfirmed PIN');
await submit(null,first,second);
assert.ok(!current);assert.match(fields['#pinMessage'].textContent,/match/);
assert.equal(fields['#pinConfirmMask'].textContent,'');
await submit(null,first);
assert.equal(current,first);
assert.equal(fields.code.textContent.replaceAll(' ','').toLowerCase(),code);
await submit();
assert.ok(!dialog.open&&controller.enabled);
assert.equal(controller.idleMinutes,15);
controller.lock();assert.ok(mask&&dialog.open&&!lease);
checkPinFields(1);
const maskText=()=>fields['#pinCurrentMask'].textContent;
const beforeShort=logs.length;
for(const n of first.slice(0,3))keydown(n);
assert.match(maskText(),/^[•●]{3}$/);
keydown('x');
assert.match(maskText(),/^[•●]{3}$/);
await submit();
assert.equal(logs.length,beforeShort,'A short PIN should never reach the server');
await typeSecret('pinCurrent',second);
await press('8');
assert.match(maskText(),/^[•●]{12}$/);
await press('back');
assert.match(maskText(),/^[•●]{11}$/);
keydown('Backspace');
assert.match(maskText(),/^[•●]{10}$/);
await press('clear');
assert.doesNotMatch(maskText(),/[•●]/);
for(const invalid of ['12a4','123 4','000','0'.repeat(13)]){
 await paste(invalid);
 assert.equal(maskText(),'');
}
for(let length=4;length<=12;length++){
 await paste('0'.repeat(length));
 assert.equal(maskText(),'•'.repeat(length));
}
await paste(first);
assert.match(maskText(),/^[•●]{4}$/);
assert.equal(fields['#pinCurrent'].value,undefined);
assert.ok(!fields['#pinCurrent']['aria-label']?.includes(first));
keydown('Enter');await tick();
assert.ok(!mask&&lease,'Enter must submit the pasted PIN with leading zeroes');
controller.lock();
assert.equal(maskText(),'');
let prevented=false;dialog.listeners.cancel({preventDefault(){prevented=true}});
assert.ok(prevented&&mask);
await controller.auth(session);
assert.ok(mask,'Auth refresh cannot open the workspace');
await submit(second);
assert.ok(mask);assert.match(fields['#pinMessage'].textContent,/match/);
assert.equal(maskText(),'');
await submit(first);assert.ok(!mask&&lease);
controller.settings();checkPinFields(3);await submit(first,legacy);await submit();
controller.lock();await submit(legacy);assert.ok(!mask&&lease);
controller.settings();await submit(legacy,second);
assert.equal(current,second);await submit();
now+=15*60000;poll();assert.ok(mask);
await submit(second);assert.ok(!mask);
lease=null;now+=31000;poll();await tick();
assert.ok(mask,'Another device revoked access');
await action('recover');checkPinFields(3);
await typeSecret('pinCurrent',code.toUpperCase());
assert.equal(maskText(),'32 / 32');
assert.ok(!fields['#pinCurrent']['aria-label'].toLowerCase().includes(code));
keydown('Delete');
await paste(code.slice(0,-1));
assert.equal(maskText(),'0 / 32');
ui.navigator={clipboard:{readText:async()=>code.toUpperCase().match(/.{8}/g).join('-')}};
await press('paste');
assert.equal(maskText(),'32 / 32');
keydown('Enter');
assert.equal(document.activeElement.id,'pinNew');
assert.doesNotMatch(fields['#pinPad'].innerHTML,/data-key="(?:[A-F]|paste)"/);
await submit(null,first);await submit();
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
checkPinFields(1);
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
