import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {webcrypto} from 'node:crypto';
import vm from 'node:vm';

// Run the actual built worker in fresh JS contexts sharing only a simulated
// disk cache. No account, PIN, reader history or remote service is required.
const get=path=>readFileSync('dist'+(path==='/nour/'?path+'index.html':path));
const base='/nour/',origin='https://example.org';
const manifest=JSON.parse(get(base+'manifest.webmanifest'));
assert.equal(manifest.scope,base);
assert.equal(manifest.start_url,base);
assert.equal(manifest.display,'standalone');
const assets=[base,base+'manifest.webmanifest',...manifest.icons.map(x=>x.src)];
assert.equal(assets.length,4);
const worker=get(base+'sw.js').toString();
const html=get(base).toString();
assert.doesNotMatch(worker+html,/cloudUser|cloudClient|pinCache|tmPin|__VERSION__|__SHELL_SHA__|thies_workspace_data/);
new vm.Script(html.match(/<script>([\s\S]+)<\/script>/)[1]);

const saved=new Map([['tm-private-books-v1',new Map()],['nour-shell-v1-older',new Map()]]);
const caches={
 async open(key){
  if(!saved.has(key))saved.set(key,new Map());
  const current=saved.get(key);
  return {match:async p=>current.get(p)?.clone(),put:async (p,v)=>current.set(p,v.clone())};
 },
 keys:async()=>[...saved.keys()],delete:async key=>saved.delete(key)
};
const requests=[];
let network='corrupt';
async function fetch(path,opts){
 requests.push(path);
 assert.ok(assets.includes(path));
 assert.equal(opts.credentials,'omit');
 assert.equal(opts.redirect,'error');
 if(network==='offline')throw Error('No network');
 return new Response(network==='corrupt'?'Not a reader':get(path));
}
function boot(){
 const handlers={},self={
  location:{origin},skipWaiting:async()=>{},clients:{claim:async()=>{}},
  addEventListener:(k,v)=>{handlers[k]=v}
 };
 const context=vm.createContext({caches,URL,crypto:webcrypto,fetch,self});
 vm.runInContext(worker,context);
 function run(type,params){
  let reply;
  const capture=p=>reply=p;
  handlers[type]({waitUntil:capture,respondWith:capture,...params});
  return reply;
 }
 const load=(path,method='GET')=>run('fetch',{request:{url:new URL(path,origin).href,method}});
 return {context,run,load};
}
await assert.rejects(boot().run('install'),/Incomplete reader/);
assert.equal(saved.has('nour-shell-v1-older'),true);
requests.length=0;
network='online';
const first=boot();
await first.run('install');
await first.run('activate');
assert.ok(saved.has('tm-private-books-v1'));
assert.ok(!saved.has('nour-shell-v1-older'));
assert.deepEqual(requests,assets);
network='offline';
requests.length=0;
const cold=boot();
for(const path of [...assets,base+'index.html',base+'?launch=home']){
 const response=await cold.load(path);
 assert.ok(response.ok);
 assert.deepEqual(Buffer.from(await response.arrayBuffer()),get(assets.includes(path)?path:base));
}
for(const bypass of ['/','/#nour','/cloud-client.js','/rest/v1/rpc/nour_device_sync',
 '/nour/unrelated','https://example.com/nour/'])assert.equal(cold.load(bypass),undefined);
assert.equal(cold.load(base,'POST'),undefined);
let message;
await cold.run('message',{data:'nour-offline-ready',ports:[{postMessage:value=>message=value}]});
assert.equal(message.ready,true);
assert.match(message.edition,/^[a-f0-9]{64}$/);
assert.deepEqual(requests,[]);

let syncs=0;
cold.context.mockSync=async()=>({pending:++syncs===1});
vm.runInContext('NourDevice.sync=mockSync',cold.context);
assert.equal(cold.run('sync',{tag:'unrelated'}),undefined);
await assert.rejects(cold.run('sync',{tag:'nour-reading'}),/edits pending/);
await cold.run('sync',{tag:'nour-reading'});
assert.equal(syncs,2);
console.log('Nour passed offline cold launch, manifest, cache integrity, isolation and background retry checks.');
