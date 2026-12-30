import {strict as assert} from 'node:assert';
import {readFileSync} from 'node:fs';
import {webcrypto,createHash} from 'node:crypto';
import {MessageChannel} from 'node:worker_threads';
import vm from 'node:vm';
import {setTimeout as delay} from 'node:timers/promises';

const code=['nour-common','nour-offline'].map(f=>readFileSync('src/'+f+'.js','utf8')).join('\n');
const edition='sample',nourRelease=edition;
let state=null,verify=false,hash,installs=0,enrollments=0,removed=false,revoked=false;
let dialogs=[],workerMessages=0,registrations=0;
const make=()=>({hidden:true,children:[],classList:{toggle(){}},setAttribute(){},
 append(child){child.isConnected=true;this.children.push(child)},
 showModal(){this.open=true},close(){this.open=false},remove(){this.isConnected=false}});
const document={body:make(),createElement(tag){
 const node=make();
 if(tag==='dialog')dialogs.push(node);
 return node;
}};
const session={id:'user1',active:()=>true,bytes:new Uint8Array([42]),
 store:{reading:{h:{18:[2,42]},b:{}},prefs:{lang:'fr'},edit(r){this.reading=r}}};
const cloudClient={rpc(name,body){return {async abortSignal(){
 if(name==='nour_device_enroll'){
  enrollments++;
  assert.deepEqual(Object.keys(body),['p_hash']);
  hash=body.p_hash;
 }else{
  assert.equal(name,'nour_device_revoke_all');
  revoked=true;
 }
 return {data:true};
}}}};
const NourDevice={
 get:async()=>state,book:async()=>session.bytes,
 async install({token,owner,reading,edition,bytes}){
  assert.ok(hash);
  assert.equal(createHash('sha256').update(token).digest('hex'),hash);
  assert.notEqual(owner,session.id);
  assert.equal(bytes,session.bytes);
  installs++;
  return state={owner,reading,edition,pending:true};
 },
 async edit(){return state},
 async sync(){return state={...state,pending:false,revoked}},
 async forget(config,owner){
  assert.equal(owner,state.owner);
  removed=true;state=null;
 }
};
const registration={scope:'https://example.org/nour/',active:{state:'activated',
 addEventListener(){},removeEventListener(){},
 postMessage(data,ports){
  assert.equal(data,'nour-offline-ready');
  workerMessages++;
  ports[0].postMessage({ready:verify,edition});ports[0].close();
 }
}};
const navigator={onLine:true,serviceWorker:{
 async register(path,options){
  registrations++;assert.equal(path,'/nour/sw.js');assert.equal(options.scope,'/nour/');
  return registration;
 },
 async getRegistration(){return registration}
}};
const context={window:{caches:{},addEventListener(){}},location:{protocol:'https:',href:'https://example.org/#nour'},
 document,crypto:webcrypto,navigator,cloudClient,NourDevice,MessageChannel,setTimeout,clearTimeout,
 nourConfig:{},nourRelease,nourUnpack:async bytes=>assert.equal(bytes,session.bytes),AbortSignal,URL,TextEncoder};
const api=vm.runInNewContext(code+'\n;({nourTools,nourPinLink,nourWorker})',context);
const pin=make();pin.isConnected=true;
await api.nourPinLink(pin);assert.equal(pin.children.length,0);
const launch=make(),host={querySelector:()=>launch};
const tools=api.nourTools(host,session,()=>true);
const sheet=dialogs[0];
const click=key=>sheet.onclick({target:{closest:()=>({dataset:{device:key}})}});
async function expect(text){
 for(let i=0;i<100;i++){if(sheet.open&&sheet.innerHTML.includes(text))return;await delay(5)}
 assert.fail('Missing prompt '+text);
}
launch.onclick();
await expect('Enable offline');
assert.ok(sheet.innerHTML.includes('without a PIN'));
assert.equal(registrations,0);assert.equal(installs,0);
click('enable');await expect('Setup incomplete');
assert.equal(enrollments,0);assert.equal(installs,0);
verify=true;
click('enable');await expect('Available offline');
assert.equal(workerMessages,2);
assert.equal(enrollments,1);assert.equal(installs,1);
assert.ok(sheet.innerHTML.includes('href="/nour/"'));
assert.ok(!sheet.innerHTML.includes(hash));
await api.nourPinLink(pin);
assert.equal(pin.children[0].href,'/nour/');
navigator.onLine=false;
await api.nourWorker();
assert.equal(registrations,2,'offline start reuses the active scoped worker');
navigator.onLine=true;
click('revoke');await expect('Disconnect all offline readers');
assert.equal(revoked,false);
click('confirm-all');await expect('Device sync disconnected');
assert.ok(revoked&&state.revoked);
// A browser copy that missed remote revocation must not replay edits via
// the PIN-unlocked session when Notebook opens again.
state={...state,revoked:false,reading:{h:{2:[10,888]},b:{}}};
const old=session.store.reading;
const reopened=api.nourTools({querySelector:()=>make()},session,()=>true);
for(let i=0;i<100&&!state.revoked;i++)await delay(5);
assert.equal(state.revoked,true);
assert.equal(session.store.reading,old);
reopened.close();
launch.onclick();await expect('Reconnect this device');
click('remove');await expect('Remove this copy?');
assert.equal(removed,false);
click('confirm-remove');await expect('Offline copy removed');
assert.ok(removed&&!state);
tools.close();
assert.ok(!sheet.isConnected);
console.log('Nour device consent, cache verification, PIN shortcut, reconnect, revocation and removal passed.');
