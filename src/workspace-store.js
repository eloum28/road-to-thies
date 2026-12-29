// One revision per account and app. A stale writer must explicitly reconcile.
function workspaceTransport(client,userId,appId){
 if(!userId||!/^[a-z0-9-]{1,50}$/.test(appId))throw Error('Invalid workspace scope');
 const table=()=>client.from('thies_workspace_data');
 const own=q=>q.eq('user_id',userId).eq('app_id',appId);
 return {
  async read(revision=0){
   const {data,error}=await own(table().select('revision,payload')).gt('revision',revision).maybeSingle();
   if(error)throw error;
   return data;
  },
  async write(payload,revision){
   const values={payload,revision:revision+1,updated_at:new Date().toISOString()};
   const q=revision?own(table().update(values)).eq('revision',revision):
    table().insert({...values,user_id:userId,app_id:appId});
   const {data,error}=await q.select('revision').maybeSingle();
   if(error?.code==='23505')return null;
   if(error)throw error;
   return data;
  }
 };
}
function workspaceURL(value,key){
 if(!value)return '';
 try{
  const u=new URL(value);
  if(u.hostname==='hybrid.gestionimo.com')u.hostname='tm.gestionimo.com';
  // Old Atlas shortcuts should follow the current default, including after cloud sync.
  if(key==='atlas'&&u.hostname==='morningatlas.vercel.app')return '';
  return u.protocol==='https:'&&!u.username&&!u.password&&u.href.length<2048?u.href:'';
 }catch{return ''}
}
function workspaceClean(data){
 const out={};
 for(const key of Object.keys(workApps)){
  const item=data?.[key];
  if(item)out[key]={pin:item.pin===true,url:workspaceURL(item.url,key)};
 }
 return out;
}
// Home links use their own account row. Older clients save only known app pins
// and overrides, so their writes must never replace the new bookmarks.
const homeLinkGroups=['Quick','Banking','News','Email','Investing','Faith','Tools','Personal'];
const homeLinkId=/^link-[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const hiddenLinkId=/^hidden-[a-z0-9][a-z0-9-]{0,63}$/;
function homeLinkURL(value){
 if(typeof value!=='string'||!/^\s*https:\/\//i.test(value))return '';
 const safe=workspaceURL(value);
 if(!safe)return '';
 const u=new URL(safe);
 if(u.hostname==='morningatlas.vercel.app')u.hostname='tmnews.gestionimo.com';
 // Reject sign-in flows, including codes embedded in a fragment or return URL.
 let route=u.pathname+u.search+u.hash;
 try{
  for(let i=0;i<2&&/%[a-f0-9]{2}/i.test(route);i++)route=decodeURIComponent(route);
 }catch{return ''}
 if(/^(?:login|signin|auth|oauth)\./i.test(u.hostname)||/https?:\/\/[^/?#\s]+@/i.test(route)||
    /[\/#](?:log[-_]?in|sign[-_]?(?:in|on)|oauth2?|auth|authorize|callback|magic[-_]?link|reset[-_]?password|token)(?:[\/.?#;=]|$)/i.test(route)||
    /[?&#;][^?&#;=]*(?:token|password|secret|signature|session|api[-_]?key)[^?&#;=]*=/i.test(route)||
    /[?&#;](?:code|key|sig|state|auth|otp|ticket|jwt|sso|access|sid|pwd)=/i.test(route))return '';
 // Convert stale synced copies before a later settings edit saves them again.
 return typeof solarAddress==='function'?solarAddress(u.href):u.href;
}
function homeLinkData({label,url,group}){
 label=typeof label==='string'?label.trim():'';
 if(!label||label.length>64||/[\u0000-\u001F\u007F\u202A-\u202E\u2066-\u2069]/.test(label))
  throw Error('Enter a name with 1 to 64 characters.');
 if(!homeLinkGroups.includes(group))throw Error('Choose a link category.');
 url=homeLinkURL(url);
 if(!url)throw Error('Use a public HTTPS address without sign-in details or access codes.');
 return {label,url,group};
}
function googleAccountAddress(value){
 if(typeof value!=='string')return '';
 const address=value.trim();
 return address.length<=254&&/^[a-z0-9._%+-]{1,64}@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i.test(address)?address:'';
}
// Only the two selected city records are saved. Search results and other
// geocoding fields never become part of a workspace payload.
function cleanHomeCity(item){
 if(!item||typeof item!=='object')return null;
 const {name,admin1='',country,code,lat,lon,zone}=item;
 if([name,admin1,country].some(v=>typeof v!=='string'||v.length>160||/[<>\u0000-\u001F\u007F-\u009F\u202A-\u202E\u2066-\u2069]/.test(v)))return null;
 if(!name.trim()||!country.trim()||typeof code!=='string'||!/^[A-Z]{2}$/.test(code))return null;
 if(!Number.isFinite(lat)||Math.abs(lat)>90||!Number.isFinite(lon)||Math.abs(lon)>180)return null;
 if(typeof zone!=='string'||zone.length>64||!/^(?:UTC|GMT|[A-Za-z]+(?:\/[A-Za-z0-9_+.-]+){1,2})$/.test(zone))return null;
 try{new Intl.DateTimeFormat('en-US',{timeZone:zone})}catch{return null}
 return {name:name.trim(),admin1:admin1.trim(),country:country.trim(),code,lat,lon,zone};
}
function setHomeCity(i,item){
 const city=cleanHomeCity(item);
 if(![0,1].includes(i)||!city)throw Error('Choose a valid city.');
 changeHomeRecord('city-'+i,city);
}
// Independent records let an offline width change coexist with a new color on another device.
const penWidths=[2,4,7];
const penDefaults={color:'#1757b5',width:4,smoothing:'balanced'};
function cleanPenValue(field,value){
 if(field==='color'&&typeof value==='string'&&/^#[0-9a-f]{6}$/i.test(value))return value.toLowerCase();
 if(field==='width'&&penWidths.includes(value))return value;
 if(field==='smoothing'&&['light','balanced','strong'].includes(value))return value;
}
function penPreferences(){
 const prefs={...penDefaults};
 if(homeState?.id===(cloudUser?.id||'')&&!globalThis.window?.tmPin?.locked){
  for(const field of Object.keys(prefs))prefs[field]=homeState.config['pen-'+field]?.value??prefs[field];
 }
 return prefs;
}
function setPenPreference(field,value){
 const clean=cleanPenValue(field,value);
 if(clean===undefined||homeState?.id!==(cloudUser?.id||'')||globalThis.window?.tmPin?.locked)return;
 const key='pen-'+field;
 if(homeState.config[key]?.value!==clean)changeHomeRecord(key,{value:clean});
}
function homeClean(data){
 const out={};
 for(const [key,item] of Object.entries(data||{})){
  if(key.startsWith('pen-')){
   const value=cleanPenValue(key.slice(4),item?.value);
   if(value!==undefined)out[key]={value};
   continue;
  }
  if(key==='city-0'||key==='city-1'){
   const city=cleanHomeCity(item);
   if(city)out[key]=city;
   continue;
  }
  if(key==='gmail'||key==='drive'){
   const address=googleAccountAddress(item?.address);
   if(address||item?.address==='')out[key]={address};
   continue;
  }
  if(hiddenLinkId.test(key)&&typeof item?.hidden==='boolean')out[key]={hidden:item.hidden};
  if(!homeLinkId.test(key)||!item)continue;
  if(item.deleted===true)out[key]={deleted:true};
  else try{out[key]=homeLinkData(item)}catch{/* Skip invalid links from storage. */}
 }
 return out;
}
function homeLinks(config=homeState?.config){
 return Object.entries(homeClean(config)).filter(([,item])=>item.url)
  .map(([id,item])=>({id,...item})).sort((a,b)=>a.label.localeCompare(b.label));
}
function homeLinkHidden(id){
 return homeState?.config['hidden-'+id]?.hidden===true;
}
function setHomeLinkHidden(id,hidden){
 const key='hidden-'+id;
 if(!hiddenLinkId.test(key)||typeof hidden!=='boolean')throw Error('Invalid shortcut.');
 changeHomeRecord(key,{hidden});
}
function saveHomeLink({id,...input}){
 const item=homeLinkData(input);
 if(id&&(!homeLinkId.test(id)||!homeState?.config[id]?.url))throw Error('This link is no longer available.');
 id=id||'link-'+crypto.randomUUID();
 changeHomeRecord(id,item);
 return id;
}
function removeHomeLink(id){
 if(!homeLinkId.test(id)||!homeState?.config[id]?.url)return;
 changeHomeRecord(id,{deleted:true});
}
function changeHomeRecord(key,item){
 const w=homeState;
 if(!w)throw Error('Wait for home settings to load.');
 w.config[key]=item;
 if(w.id)w.pending[key]=item;
 workspaceCache(w);workspacePaint();void workspaceSyncRecord(w);
}
let workspaceState=null,homeState=null;
function workspaceRecord(id,scope,clean){
 const key=storeKey+'.'+scope+'.'+(id||'guest');
 let cache;
 try{cache=JSON.parse(pinCache.getItem(key)||'null')}catch{}
 // App patches can contain only a pin or only a URL. Home changes replace one full entry.
 const pending=scope==='home-links'?clean(cache?.pending):cache?.pending||{};
 return {id,key,clean,config:clean(cache?.config),revision:cache?.revision||0,pending,
  api:id?workspaceTransport(cloudClient,id,scope):null};
}
function workspaceAccount(){
 const id=cloudUser?.id||'';
 if(workspaceState?.id===id)return;
 for(const record of [workspaceState,homeState]){
  if(record?.id&&!Object.keys(record.pending).length){
   try{pinCache.removeItem(record.key)}catch{}
  }
 }
 if($('#workForm'))delete $('#workForm').dataset.dirty;
 if(!id&&globalThis.window?.tmPin){workspaceState=homeState=null;return}
 workspaceState=workspaceRecord(id,'workspace',workspaceClean);
 homeState=workspaceRecord(id,'home-links',homeClean);
 workspacePaint();void workspaceSync();
}
function workspaceCache(w){
 try{
  pinCache.setItem(w.key,JSON.stringify({config:w.config,pending:w.pending,revision:w.revision}));
  w.noCache=false;
 }catch{w.noCache=true}
}
function changeShortcut(key,patch){
 const w=workspaceState;
 if(Object.hasOwn(patch,'url'))patch={...patch,url:workspaceURL(patch.url,key)};
 w.config[key]={...w.config[key],...patch};
 if(w.id)w.pending[key]={...w.pending[key],...patch};
 workspaceCache(w);workspacePaint();void workspaceSyncRecord(w);
}
function workspaceSync(){
 // A read may have completed behind the lock screen. Reapply it on resume even
 // when the next poll has no newer revision and won't repaint the workspace.
 $('#freeform')?.restorePen?.();
 return Promise.all([workspaceSyncRecord(workspaceState),workspaceSyncRecord(homeState)]);
}
async function workspaceSyncRecord(w){
 if(!w?.api||w.busy||globalThis.window?.tmPin?.locked)return;
 const current=()=>workspaceState===w||homeState===w;
 w.busy=true;w.error=false;
 try{
  for(let attempt=0;attempt<4;attempt++){
   const row=await w.api.read(w.revision);
   if(!current())return;
   if(row){
    // Only repeat explicit local changes, preserving other apps and fields.
    w.config=w.clean(row.payload);
    for(const [k,v] of Object.entries(w.pending)){
     if(w!==homeState)w.config[k]={...w.config[k],...v};
     // A stale offline edit cannot revive a deleted bookmark.
     else if(w.config[k]?.deleted)delete w.pending[k];
     else w.config[k]=v;
    }
    w.config=w.clean(w.config);w.revision=row.revision;
    workspaceCache(w);workspacePaint();
   }
   if(!Object.keys(w.pending).length)break;
   const sent={...w.pending};
   const saved=await w.api.write(w.clean(w.config),w.revision);
   if(!current())return;
   if(!saved)continue;
   w.revision=saved.revision;
   for(const k of Object.keys(sent))if(sent[k]===w.pending[k])delete w.pending[k];
   workspaceCache(w);
   if(!Object.keys(w.pending).length)break;
  }
  w.error=!!Object.keys(w.pending).length;
 }catch{w.error=true}
 finally{w.busy=false;if(current())workspaceStatus()}
}
