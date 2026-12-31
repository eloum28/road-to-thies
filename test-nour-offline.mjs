import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash,webcrypto} from 'node:crypto';
import vm from 'node:vm';
import {inflateRawSync} from 'node:zlib';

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

// The standalone code is fetched fresh from the site even in an already
// open reader. Validate the build and exercise the download with sample data.
const spec=JSON.parse(get(base+'standalone.json'));
const source=readFileSync('src/nour-download.js','utf8');
const main=get('/index.html').toString();
assert.ok(main.includes(source)&&html.includes(source));
assert.equal(cold.load(base+'standalone.json?check=12'),undefined);
assert.equal(cold.load(base+'standalone.json'),undefined);
assert.equal(spec.edition,message.edition);
assert.equal(spec.format,1);
assert.match(spec.source,/^[a-f0-9]{64}$/);
const recipe=JSON.stringify(spec);
assert.ok(recipe.length<=350000,'Keep the audio-enabled download recipe inside the supported size limit');
const font=readFileSync('src/nour-madinah.woff2');
assert.equal(createHash('sha256').update(font).digest('hex'),'da4cfbf4a2ce52a9bd64e73ec34cd0a07ba7dca8177f9d912d0384e5ed3e2846');
const asset='data:font/woff2;base64,'+font.toString('base64');
const styles=spec.changes.find(([,,text])=>text.includes('style.textContent=new TextDecoder()'))[2];
const packed=styles.match(/style\.textContent=.*?atob\('([a-zA-Z0-9+/=]+)'\)/);
const css=inflateRawSync(Buffer.from(packed[1],'base64')).toString();
for(const output of [recipe,main,html]){
 assert.ok(output.includes(asset));
 assert.ok(output.includes('DigitalKhatt Madina v1.0.0'));
 assert.match(output,/function nourAudioHub\(\w+\)/);
 assert.ok(output.includes('const player=recordedWord(s,v,i+1,dialog)'));
 assert.ok(output.includes('Offline word audio'));
 assert.match(output,/function nourReciterStore\(\w+\)/);
 assert.match(output,/function nourVerseStore\(\w+\)/);
 for(const feature of ['makeRangePanel','faqihMarks','rangePanel','rangeDock','rangeOnline','rangeSeek','Repeat Ayah','Repeat selection'])
  assert.ok(output.includes(feature),feature);
 assert.ok(output.includes('media-src blob:;'));
 assert.ok(output.includes('reciterFiles')&&output.includes('reciterFolder'));
 assert.ok(output.includes('reciterLibrary')&&output.includes('reciterDefault')&&output.includes('reciterAdd'));
 assert.ok(output.includes('libraryTracks')&&output.includes('libraryAudio'));
 assert.ok(output.includes('reciterButton()')&&output.includes('Play next surah'));
 assert.ok(output.includes('reciterSeek')&&output.includes('readingControls.insertAdjacentHTML'));
 assert.ok(output.includes('mountScrollSpeed();')&&output.includes('setScrollSpeed(pref.speed+'));
 assert.ok(output.includes(packed[1]));
 assert.ok(output.includes('#readingControls, [data-act=auto]')&&css.includes('#readingControls #auto'));
 assert.ok(css.includes('#rangeAdvanced')&&css.includes('#rangeChoices')&&output.includes('mountVoicePicker'));
 assert.ok(!output.includes('media-src https:'));
 assert.ok(output.includes('QuranHive Word-by-Word Audio Dataset'));
 assert.ok(!output.includes('data:audio/'));
}
assert.ok(recipe.includes('const connectRecordings=nourAudioHub'));
for(const host of [main,html])assert.ok(host.includes('closeAudio=nourAudioHub(ports[0])'));
assert.doesNotMatch(recipe.replace(asset,''),/window\.QURAN =|data:font\/|nour_device_enroll|sb_secret_|service_role|tmPin|pinCache/);
const attempts=[];
let delivered;
const agent={onLine:true};
const api=vm.runInNewContext(source+'\n;({nourFileDigest,nourLatestFile,nourCompileFile,nourDownloadFrame})',{
 crypto:webcrypto,TextEncoder,Blob,location:{origin,hash:'#private'},navigator:agent,nourRelease:message.edition,
 async fetch(url,opts){
  assert.match(url,/^\/nour\/standalone\.json\?check=\d+-\d+$/);
  assert.equal(opts.cache,'no-store');
  assert.equal(opts.redirect,'error');
  assert.equal(opts.credentials,'omit');
  assert.equal(opts.referrerPolicy,'no-referrer');
  attempts.push(url);return Response.json(delivered);
 }
});
const {revision,...release}=spec;
assert.equal(await api.nourFileDigest(JSON.stringify(release)),revision);
const sample='<main>sample</main>';
async function example(version){
 const payload={...release,source:await api.nourFileDigest(sample),version,
  changes:[['sample',null,'function pairFile(){} startRoute(); __NOUR_HOME__ __NOUR_REVISION__ __NOUR_TAFSIR__ /*nourFontDefaults*/{} '+version]]};
 return {...payload,revision:await api.nourFileDigest(JSON.stringify(payload))};
}
const attempt=signal=>api.nourLatestFile(sample,signal||new AbortController().signal);
for(const version of ['1.4','1.5']){
 delivered=await example(version);
 const {blob}=await attempt();
 assert.match(blob.type,/^text\/html/);
 const output=await blob.text();
 assert.ok(output.includes(origin)&&output.includes(version)&&output.includes(delivered.revision.slice(0,8)));
 assert.ok(!output.includes('#private'));
}
assert.notEqual(attempts[0],attempts[1]);
const sizes={arabic:100,latin:37,glossSize:26,tafSize:88,script:'amiri'};
const fresh=await api.nourCompileFile(sample,delivered,'kathir',{...sizes,session:'do-not-embed'});
assert.ok(fresh.includes(JSON.stringify(sizes))&&!fresh.includes('do-not-embed'));
const layoutFile=await api.nourCompileFile(sample,delivered,null,
 {layout:'compact',glossSize:11,otherLayout:{arabic:35,glossSize:15,private:'do-not-embed'}});
assert.match(layoutFile,/"layout":"compact"/);
assert.match(layoutFile,/"glossSize":11/);
assert.match(layoutFile,/"otherLayout":\{"arabic":35,"glossSize":15\}/);
assert.doesNotMatch(layoutFile,/do-not-embed/);
const zoomFile=await api.nourCompileFile(sample,delivered,null,
 {layout:'regular',zoom:400,otherLayout:{zoom:325,glossSize:11,private:'do-not-embed'}});
assert.match(zoomFile,/"zoom":400/);
assert.match(zoomFile,/"otherLayout":\{"glossSize":11,"zoom":325\}/);
assert.doesNotMatch(zoomFile,/do-not-embed/);
for(const zoom of [74,401,99.5,'125']){
 assert.doesNotMatch(await api.nourCompileFile(sample,delivered,null,{zoom,otherLayout:{zoom}}),/"zoom"/);
}
const malformed=await api.nourCompileFile(sample,delivered,null,{arabic:101,latin:14,glossSize:'</script>',tafSize:47.5,script:'</script>'});
assert.doesNotMatch(malformed,/arabic|latin|glossSize|tafSize|<\/script>/);
for(const key of ['maarif','kathir','mukhtasar',null,'<script>bad</script>']){
 const file=await api.nourCompileFile(sample,delivered,key);
 assert.ok(file.includes(['maarif','kathir'].includes(key)?key:'mukhtasar'));
 assert.doesNotMatch(file,/__NOUR_|<script>bad/);
}
await assert.rejects(api.nourCompileFile(sample+'change',delivered),/edition/);
await assert.rejects(api.nourCompileFile(sample,{...delivered,edition:'earlier'}),/edition/);
delivered.changes[0][2]+='unexpected';
await assert.rejects(attempt(),/edition/);
await assert.rejects(attempt(AbortSignal.abort()));
agent.onLine=false;
const count=attempts.length;
await assert.rejects(attempt(),/offline/);
assert.equal(attempts.length,count);
console.log('Nour download uses current site software, skips cached entries, and refuses stale or incomplete builds.');
