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
  assert.ok(html.includes('<h3>TM Perspectives</h3>'));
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


const thies={name:'Thiès',admin1:'Thiès',country:'Senegal',code:'SN',lat:14.79,lon:-16.93,zone:'Africa/Dakar'};
const casa={name:'Casablanca',country:'Morocco',code:'MA',lat:33.59,lon:-7.62,zone:'Africa/Casablanca'};
const ny={name:'New York',admin1:'New York',country:'United States',code:'US',lat:40.71,lon:-74.01,zone:'America/New_York'};
for(const patch of [{name:' '},{name:'<b>City</b>'},{admin1:123},{country:'X\u202eY'},{code:'USA'},
 {lat:null},{lat:'10'},{lat:-91},{lon:181},{lon:NaN},{zone:'-04:00'},{zone:'Africa/Nowhere'}]){
 assert.equal(ctx.cleanHomeCity({...thies,...patch}),null);
}
assert.throws(()=>ctx.setHomeCity('__proto__',thies),/valid city/);
assert.throws(()=>ctx.setHomeCity(2,thies),/valid city/);
assert.throws(()=>ctx.setHomeCity(0,null),/valid city/);
ctx.setHomeCity(1,{...thies,name:' Thiès ',query:'discard'});
assert.deepEqual(JSON.parse(storage.get('demo.home-links.guest')).config['city-1'],thies);
assert.equal(ctx.homeLinks().length,1);
assert.equal(ctx.homeLinks()[0].id,guestId);
assert.equal(ctx.state().config['city-1'],undefined);

// Offline edits on one side survive a reload and a concurrent change on the other side.
ctx.cloudUser={id:'traveler'};
ctx.workspaceAccount();
await settle();
const key='demo.home-links.traveler';
assert.equal(home().key,key);
assert.equal(home().config['city-1'],undefined);
home().api.read=async()=>{throw Error('offline')};
ctx.setHomeCity(1,casa);
await settle();
const cached=JSON.parse(storage.get(key));
assert.equal(cached.pending['city-1'].admin1,'');
assert.equal(cached.pending['city-1'].name,'Casablanca');
cached.pending['city-0']={...ny,zone:'not-a-zone'};
cached.config['city-2']=cached.pending['city-2']=thies;
storage.set(key,JSON.stringify(cached));
ctx.cloudUser=null;
ctx.workspaceAccount();
assert.equal(home().config['city-1'].name,'Thiès');
ctx.cloudUser={id:'traveler'};
ctx.workspaceAccount();
await settle();
assert.deepEqual(Object.keys(home().pending),['city-1']);
assert.deepEqual(Object.keys(home().config),['city-1']);
let cityRemote=null;
home().api={
 async read(rev){return cityRemote?.revision>rev?cityRemote:null},
 async write(payload,rev){
  if(!cityRemote){
   cityRemote={revision:1,payload:{'city-0':ny,'city-1':thies,'hidden-papers':{hidden:true}}};
   return null;
  }
  assert.equal(rev,cityRemote.revision);
  return cityRemote={revision:rev+1,payload};
 }
};
await ctx.workspaceSync();
assert.equal(cityRemote.revision,2);
assert.deepEqual(JSON.parse(JSON.stringify(cityRemote.payload)),{'city-0':ny,'city-1':{...casa,admin1:''},'hidden-papers':{hidden:true}});
assert.equal(Object.keys(home().pending).length,0);
ctx.cloudUser=null;
ctx.workspaceAccount();
assert.equal(storage.has(key),false);
assert.equal(home().config['city-1'].name,'Thiès');
console.log('City validation, guest separation, offline restore and independent city sync passed');

// Pen preferences belong to the workspace, independently of topics and stored strokes.
const pen=()=>structuredClone(ctx.penPreferences());
const defaults={color:'#1757b5',width:4,smoothing:'balanced'};
assert.deepEqual(pen(),defaults);
const invalidPen={'pen-color':{value:'#123abc00'},'pen-width':{value:18},
 'pen-smoothing':{value:['strong']},'pen-extra':{value:'light'},'pen-':null};
assert.deepEqual(Object.keys(ctx.homeClean(invalidPen)),[]);
const beforePen=storage.get(home().key);
for(const [field,value] of [['color','red'],['width','2'],['smoothing','max'],['__proto__',2]]){
 ctx.setPenPreference(field,value);
}
assert.equal(storage.get(home().key),beforePen);
ctx.setPenPreference('color','#0088AA');
ctx.setPenPreference('width',2);
ctx.setPenPreference('smoothing','light');
const guestPen={color:'#0088aa',width:2,smoothing:'light'};
assert.deepEqual(pen(),guestPen);
assert.deepEqual(Object.keys(home().pending),[]);
ctx.cloudUser={id:'writer'};
ctx.setPenPreference('color','#ffffff'); // Old controls during an account transition.
assert.deepEqual(pen(),defaults);
ctx.workspaceAccount();
await settle();
assert.deepEqual(pen(),defaults);
ctx.window={tmPin:{locked:true}};
ctx.setPenPreference('width',7);
assert.deepEqual(Object.keys(home().config),[]);
delete ctx.window;
home().api.read=async()=>{throw Error('offline')};
ctx.setPenPreference('width',7);
ctx.setPenPreference('smoothing','strong');
await settle();
const pendingPen=JSON.parse(storage.get(home().key));
assert.deepEqual(pendingPen.pending,{'pen-width':{value:7},'pen-smoothing':{value:'strong'}});
pendingPen.pending['pen-color']=pendingPen.config['pen-color']={value:'broken'};
storage.set(home().key,JSON.stringify(pendingPen));
ctx.cloudUser=null;
ctx.workspaceAccount();
assert.deepEqual(pen(),guestPen);
ctx.cloudUser={id:'writer'};
ctx.workspaceAccount();
await settle();
assert.deepEqual(pen(),{...defaults,width:7,smoothing:'strong'});
assert.deepEqual(Object.keys(home().pending),['pen-width','pen-smoothing']);
let penRemote={revision:2,payload:{'city-0':ny,'pen-color':{value:'#ff0088'},'pen-width':{value:2}}};
home().api={
 async read(rev){return penRemote.revision>rev?penRemote:null},
 async write(payload,rev){
  assert.equal(rev,penRemote.revision);
  return penRemote={revision:rev+1,payload};
 }
};
await ctx.workspaceSync();
assert.equal(penRemote.revision,3);
assert.deepEqual(pen(),{color:'#ff0088',width:7,smoothing:'strong'});
assert.deepEqual(structuredClone(penRemote.payload),{'city-0':ny,'pen-color':{value:'#ff0088'},
 'pen-width':{value:7},'pen-smoothing':{value:'strong'}});
assert.deepEqual(Object.keys(home().pending),[]);
ctx.setPenPreference('width',7);
await settle();
assert.equal(penRemote.revision,3);
ctx.cloudUser={id:'reader'};
ctx.workspaceAccount();
assert.deepEqual(pen(),defaults);
console.log('Pen settings validation, account isolation, offline restore and independent sync passed');
