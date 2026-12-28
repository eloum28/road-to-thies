import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import {webcrypto} from 'node:crypto';

const storage=new Map();
const ctx=vm.createContext({URL,crypto:webcrypto,workApps:{atlas:[],wealth:[]},storeKey:'demo',
 localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)},
 cloudUser:null,cloudClient:{},$:()=>null,workspacePaint(){},workspaceStatus(){}});
ctx.pinCache=ctx.localStorage;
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

const settle=()=>new Promise(resolve=>setImmediate(resolve));
const home=()=>vm.runInContext('homeState',ctx);
const bookmark={label:'  Daily brief ',group:'News',url:legacy};
assert.equal(ctx.workspaceURL('https://hybrid.gestionimo.com/#calendar'),'https://tm.gestionimo.com/#calendar');
assert.equal(ctx.homeLinkURL('https://mail.google.com/mail/u/0/#search/is%3Aunread'),
 'https://mail.google.com/mail/u/0/#search/is%3Aunread');
for(const url of ['javascript:alert(1)','http://example.org','https://user:pass@example.org',
 'https://example.org/#access_token=secret','https://example.org/oauth/confirm',
 'https://example.org/?token_hash=secret','https://example.org/?next=https%3A%2F%2Fu%3Ap%40example.org',
 'https://example.org/sign-in','https://login.example.org','https://example.org/?%63ode=secret',
 'https://example.org/?url=%2Fwelcome%3Fapi_key%3Dsecret','https://example.org/'+'a'.repeat(2048)]){
 assert.throws(()=>ctx.saveHomeLink({...bookmark,url}),/HTTPS/);
}
assert.throws(()=>ctx.saveHomeLink({...bookmark,label:' '}),/name/);
assert.throws(()=>ctx.saveHomeLink({...bookmark,label:'a'.repeat(65)}),/name/);
assert.throws(()=>ctx.saveHomeLink({...bookmark,group:'invalid'}),/category/);
assert.throws(()=>ctx.saveHomeLink({...bookmark,id:'atlas'}),/available/);
assert.throws(()=>ctx.setHomeLinkHidden('__proto__',true),/Invalid/);
assert.equal(ctx.homeLinks().length,0);
const guestId=ctx.saveHomeLink(bookmark);
ctx.setHomeLinkHidden('news-brief',true);
assert.equal(ctx.homeLinks()[0].url,current);
assert.equal(ctx.homeLinks()[0].label,'Daily brief');
assert.equal(ctx.homeLinkHidden('news-brief'),true);
assert.equal(ctx.state().config[guestId],undefined);
assert.equal(ctx.homeLinks({[guestId]:{...bookmark,url:'https://bad.invalid/?token=bad'}}).length,0);

// A fresh signed-in home row is isolated from guest links and app shortcuts.
ctx.cloudUser={id:'links'};
ctx.workspaceAccount();
await settle();
assert.equal(ctx.homeLinks().length,0);
assert.equal(ctx.homeLinkHidden('news-brief'),false);
const h=home();
assert.equal(h.key,'demo.home-links.links');
for(const service of ['gmail','drive']){
 assert.equal(ctx.homeClean({[service]:{address:'user@example.com&x=bad'}})[service],undefined);
 assert.equal(ctx.homeClean({[service]:{address:'  test@example.com '}})[service].address,'test@example.com');
 assert.equal(ctx.homeClean({[service]:{address:''}})[service].address,'');
}
assert.equal(ctx.state().key,'demo.workspace.links');
let homeRemote=null;
const readHome=async revision=>homeRemote?.revision>revision?homeRemote:null;
h.api={read:readHome,async write(payload,revision){
 if(!homeRemote){
  homeRemote={revision:1,payload:{'hidden-papers':{hidden:true}}};
  return null;
 }
 assert.equal(revision,homeRemote.revision);
 return homeRemote={revision:revision+1,payload};
}};
const bank={label:'My bank',url:'https://example.org/',group:'Banking'};
const bankId=ctx.saveHomeLink(bank);
await settle();
assert.equal(homeRemote.revision,2);
assert.equal(homeRemote.payload[bankId].label,bank.label);
ctx.changeHomeRecord('gmail',{address:'demo@example.com'});
await settle();
assert.equal(homeRemote.payload.gmail.address,'demo@example.com');
const driveAddress='files+work@example.com';
ctx.changeHomeRecord('drive',{address:driveAddress});
await settle();
assert.equal(homeRemote.payload.drive.address,driveAddress);
assert.equal(homeRemote.payload.gmail.address,'demo@example.com');
assert.equal(ctx.state().config.drive,undefined);
assert.equal(JSON.parse(storage.get(h.key)).config.drive.address,driveAddress);
ctx.changeHomeRecord('drive',{address:''});
await settle();
assert.equal(homeRemote.payload.drive.address,'');
assert.equal(homeRemote.payload.gmail.address,'demo@example.com');
ctx.changeHomeRecord('drive',{address:driveAddress});
ctx.changeHomeRecord('gmail',{address:''});
await settle();
assert.equal(homeRemote.payload.drive.address,driveAddress);
assert.equal(homeRemote.payload.gmail.address,'');
ctx.changeHomeRecord('gmail',{address:'demo@example.com'});
await settle();
assert.equal(ctx.homeLinks().length,1);
assert.equal(ctx.homeLinkHidden('papers'),true);
assert.equal(ctx.state().config[bankId],undefined);
ctx.setHomeLinkHidden('papers',false);
assert.equal(ctx.saveHomeLink({...bank,id:bankId,label:'Banking'}),bankId);
await settle();
assert.equal(homeRemote.payload[bankId].label,'Banking');
assert.equal(homeRemote.payload['hidden-papers'].hidden,false);

// A remote delete wins over an earlier offline edit. The new entry survives.
h.api.read=async()=>{throw Error('offline')};
ctx.saveHomeLink({...bank,id:bankId,label:'Offline change'});
const secondId=ctx.saveHomeLink(bookmark);
await settle();
assert.equal(JSON.parse(storage.get(h.key)).pending[bankId].label,'Offline change');
homeRemote={revision:homeRemote.revision+1,payload:{...homeRemote.payload,[bankId]:{deleted:true}}};
h.api.read=readHome;
await ctx.workspaceSync();
assert.equal(ctx.homeLinks().length,1);
assert.equal(ctx.homeLinks()[0].id,secondId);
assert.equal(homeRemote.payload[bankId].deleted,true);
assert.equal(homeRemote.payload[secondId].url,current);
ctx.removeHomeLink(secondId);
await settle();
assert.equal(ctx.homeLinks().length,0);
assert.equal(JSON.stringify(homeRemote.payload[secondId]),'{"deleted":true}');
assert.equal(Object.keys(h.pending).length,0);
assert.throws(()=>ctx.saveHomeLink({...bank,id:secondId}),/available/);
assert.equal(homeRemote.payload.drive.address,driveAddress);
assert.equal(homeRemote.payload.gmail.address,'demo@example.com');
ctx.cloudUser={id:'different'};
ctx.workspaceAccount();
await settle();
assert.equal(home().config.drive,undefined);
assert.equal(home().config.gmail,undefined);
ctx.cloudUser=null;
ctx.workspaceAccount();
assert.equal(ctx.homeLinks()[0].id,guestId);
assert.equal(home().config.gmail,undefined);
assert.equal(home().config.drive,undefined);
assert.equal(ctx.homeLinkHidden('news-brief'),true);
assert.equal(ctx.state().config.atlas.pin,true);
console.log('Home link validation, domain updates, isolation, offline conflicts and deletion passed');
