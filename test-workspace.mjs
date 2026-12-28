import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const storage=new Map();
const ctx=vm.createContext({URL,workApps:{atlas:[],wealth:[]},storeKey:'demo',
 localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)},
 cloudUser:null,cloudClient:{},$:()=>null,workspacePaint(){},workspaceStatus(){}});
vm.runInContext(readFileSync('src/workspace-store.js','utf8')+'\nthis.state=()=>workspaceState',ctx);
assert.equal(ctx.workspaceURL('javascript:alert(1)'),'');
assert.equal(ctx.workspaceURL('https://u:p@example.org'),'');
ctx.workspaceAccount();
ctx.changeShortcut('atlas',{pin:true});
ctx.cloudUser={id:'one'};
ctx.workspaceAccount();
await new Promise(resolve=>setImmediate(resolve));
const w=ctx.state();
assert.equal(w.config.atlas,undefined);
let remote=null,attempts=0;
w.api={
 async read(rev){return remote?.revision>rev?remote:null},
 async write(payload,revision){
  if(++attempts===1){
   remote={revision:1,payload:{atlas:{url:'https://example.org/'},wealth:{pin:true}}};
   return null;
  }
  assert.equal(revision,remote.revision);
  return remote={payload,revision:revision+1};
 }
};
ctx.changeShortcut('atlas',{pin:true});
await new Promise(resolve=>setImmediate(resolve));
assert.equal(remote.revision,2);
assert.equal(remote.payload.atlas.url,'https://example.org/');
assert.equal(remote.payload.atlas.pin,true);
assert.equal(remote.payload.wealth.pin,true);
assert.equal(Object.keys(w.pending).length,0);
w.api.read=async()=>{throw Error('offline')};
ctx.changeShortcut('wealth',{pin:false});
await new Promise(resolve=>setImmediate(resolve));
assert.equal(JSON.parse(storage.get(w.key)).pending.wealth.pin,false);
ctx.cloudUser={id:'two'};
ctx.workspaceAccount();
assert.equal(ctx.state().config.wealth,undefined);
ctx.cloudUser=null;
ctx.workspaceAccount();
assert.equal(ctx.state().config.atlas.pin,true);

// Both launch surfaces use the live edition. An old override must not reappear after sync.
const legacy='https://morningatlas.vercel.app/';
const current='https://tmnews.gestionimo.com/';
const custom='https://tmnews.gestionimo.com/#edition-senegal';
ctx.changeShortcut('atlas',{url:legacy});
assert.equal(ctx.state().config.atlas.url,'');
assert.equal(ctx.state().config.atlas.pin,true);
const cleaned=ctx.workspaceClean({atlas:{url:legacy+'?from=bookmark',pin:true},wealth:{url:legacy}});
assert.equal(cleaned.atlas.url,'');
assert.equal(cleaned.atlas.pin,true);
assert.equal(cleaned.wealth.url,legacy);
const ui=vm.createContext({URL,document:{addEventListener(){}},window:{addEventListener(){}},
 setInterval(){},$:()=>({}),escapeHTML:String,workspaceSync(){},workspaceURL:ctx.workspaceURL,
 workspaceState:{config:{}}});
vm.runInContext(readFileSync('src/workspace.js','utf8'),ui);
for(const page of ['apps','atlas']){
 ui.view=page;
 for(const [url,expected] of [['',current],[legacy,current],[custom,custom]]){
  ui.workspaceState.config.atlas={url};
  const html=ui.workspaceView();
  assert.ok(html.includes('href="'+expected+'"'));
  assert.ok(html.includes('tmnews.gestionimo.com · Opens separately'));
  assert.ok(!html.includes('href="'+legacy+'"'));
 }
}
console.log('Workspace preference tests passed');
