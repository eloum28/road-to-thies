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
let workspaceState=null;
function workspaceAccount(){
 const id=cloudUser?.id||'';
 if(workspaceState?.id===id)return;
 if(workspaceState?.id&&!Object.keys(workspaceState.pending).length){
  try{localStorage.removeItem(workspaceState.key)}catch{}
 }
 if($('#workForm'))delete $('#workForm').dataset.dirty;
 const key=storeKey+'.workspace.'+(id||'guest');
 let cache;
 try{cache=JSON.parse(localStorage.getItem(key)||'null')}catch{}
 workspaceState={id,key,config:workspaceClean(cache?.config),revision:cache?.revision||0,
  pending:cache?.pending||{},api:id?workspaceTransport(cloudClient,id,'workspace'):null};
 workspacePaint();void workspaceSync();
}
function workspaceCache(w){
 try{
  localStorage.setItem(w.key,JSON.stringify({config:w.config,pending:w.pending,revision:w.revision}));
  w.noCache=false;
 }catch{w.noCache=true}
}
function changeShortcut(key,patch){
 const w=workspaceState;
 if(Object.hasOwn(patch,'url'))patch={...patch,url:workspaceURL(patch.url,key)};
 w.config[key]={...w.config[key],...patch};
 if(w.id)w.pending[key]={...w.pending[key],...patch};
 workspaceCache(w);workspacePaint();void workspaceSync();
}
async function workspaceSync(){
 const w=workspaceState;
 if(!w?.api||w.busy)return;
 w.busy=true;w.error=false;
 try{
  for(let attempt=0;attempt<4;attempt++){
   const row=await w.api.read(w.revision);
   if(workspaceState!==w)return;
   if(row){
    // Only repeat explicit local changes, preserving other apps and fields.
    w.config=workspaceClean(row.payload);
    for(const [k,v] of Object.entries(w.pending))w.config[k]={...w.config[k],...v};
    w.config=workspaceClean(w.config);w.revision=row.revision;
    workspaceCache(w);workspacePaint();
   }
   if(!Object.keys(w.pending).length)break;
   const sent={...w.pending};
   const saved=await w.api.write(workspaceClean(w.config),w.revision);
   if(workspaceState!==w)return;
   if(!saved)continue;
   w.revision=saved.revision;
   for(const k of Object.keys(sent))if(sent[k]===w.pending[k])delete w.pending[k];
   workspaceCache(w);
   if(!Object.keys(w.pending).length)break;
  }
  w.error=!!Object.keys(w.pending).length;
 }catch{w.error=true}
 finally{w.busy=false;if(workspaceState===w)workspaceStatus()}
}
