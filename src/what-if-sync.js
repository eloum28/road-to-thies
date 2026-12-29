// The first release has 14 stable amount slots. Null always means the private
// release amount, independent of the editable default used by Reset.
const whatIfCount=14;
const whatIfAmount=n=>n===null||Number.isSafeInteger(n)&&n>=0&&n<=100000000;
const whatIfSlot=i=>Number.isInteger(i)&&i>=0&&i<whatIfCount;
const whatIfCustom=i=>typeof i==='string'&&/^x[0-9a-f]{16}$/.test(i);
const whatIfSame=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function whatIfLayout(rows){
 if(!Array.isArray(rows)||rows.length>80)throw Error('Invalid calculator rows');
 const ids=new Set();
 return Array.from(rows,({id,group,label,initial})=>{
  if((!whatIfSlot(id)&&!whatIfCustom(id))||ids.has(id)||
   !['mainPlan','otherPlan','sources','uses','funds'].includes(group)||
   typeof label!=='string'||!label.trim()||label.length>80||/[\x00-\x1f\x7f-\x9f\u2028-\u202e]/.test(label)||
   initial===null||!whatIfAmount(initial))throw Error('Invalid calculator row');
  ids.add(id);
  return {id,group,label:label.trim(),initial};
 });
}
function whatIfData(payload){
 const {version,values,extra}=payload;
 if(![1,2].includes(version)||!Array.isArray(values)||values.length!==whatIfCount||
  !Array.from(values).every(whatIfAmount))throw Error('Invalid calculator amounts');
 if(version===1)return {version,values:values.slice()};
 const layout=whatIfLayout(payload.layout),custom={};
 if(!extra||typeof extra!=='object'||Array.isArray(extra))throw Error('Missing calculator amounts');
 for(const {id} of layout)if(whatIfCustom(id)){
  if(!Object.hasOwn(extra,id)||!whatIfAmount(extra[id]))throw Error('Invalid custom amount');
  custom[id]=extra[id]??0;
 }
 if(Object.keys(extra).length!==Object.keys(custom).length)throw Error('Unknown calculator amounts');
 return {version,values:values.slice(),layout,extra:custom};
}
const whatIfIds=state=>state.layout?.map(r=>r.id)??state.values.map((_,i)=>i);
const whatIfRead=(state,id)=>whatIfSlot(id)?state.values[id]:state.extra?.[id];
function whatIfWrite(state,id,value){
 if(whatIfSlot(id))state.values[id]=value;
 else state.extra[id]=value??0;
}
// Preserve amounts by ID when reordering or renaming rows or saving new defaults.
// Removed release slots stay in the vector for compatibility, outside the totals.
function whatIfReshape(state,layout){
 const values=state.values.slice();
 if(!layout)return {version:1,values};
 const extra={};
 for(const {id,initial} of layout)if(whatIfCustom(id))extra[id]=state.extra?.[id]??initial;
 return {version:2,values,layout,extra};
}
const whatIfScenarioId=id=>typeof id==='string'&&/^s[0-9a-f]{16}$/.test(id);
function whatIfScenarios(items){
 if(!Array.isArray(items)||items.length>20)throw Error('You can keep up to 20 saved scenarios.');
 const ids=new Set(),names=new Set(['original','working copy']);
 return Array.from(items,({id,name,plan})=>{
  if(!whatIfScenarioId(id)||ids.has(id))throw Error('Choose a new scenario.');
  if(typeof name!=='string'||!name.trim()||name.trim().length>48||/[\x00-\x1f\x7f-\x9f\u2028-\u202e]/.test(name))
   throw Error('Enter a scenario name of 1 to 48 characters on one line.');
  name=name.trim();
  const key=name.normalize('NFKC').replace(/\s+/g,' ').toLowerCase();
  if(names.has(key))throw Error('That name is already in use. Choose another name.');
  names.add(key);ids.add(id);
  return {id,name,plan:whatIfData(plan)};
 });
}
// Older records have no frozen Original. Do not create one from a placeholder
// while waiting for the first read, or write a migration merely by opening.
function whatIfRecord(payload){
 if(payload.version!==3)return {working:whatIfData(payload),original:null,scenarios:[]};
 return {working:whatIfData(payload.working),original:whatIfData(payload.original),
  scenarios:whatIfScenarios(payload.scenarios)};
}
function whatIfPayload(working,original,scenarios){
 return original?{version:3,working,original,scenarios}:working;
}
function whatIfMergeScenarios(before,mine,theirs,alternative){
 if(whatIfSame(mine,theirs))return [mine,null];
 if(whatIfSame(before,theirs))return [mine,alternative];
 if(alternative)return [mine,theirs];
 // Keep independent edits in both choices when one scenario is contested.
 const here=[],there=[];
 for(const id of new Set([...theirs,...mine].map(s=>s.id))){
  const find=list=>list.find(s=>s.id===id);
  const base=find(before),a=find(mine),b=find(theirs);
  const local=whatIfSame(base,a)?b:a,remote=whatIfSame(base,b)?a:b;
  if(local)here.push(local);
  if(remote)there.push(remote);
 }
 try{
  const merged=whatIfScenarios(here);
  return [merged,whatIfSame(here,there)?null:whatIfScenarios(there)];
 }catch{
  // Independent additions can exceed the limit or use the same name.
  return [mine,theirs];
 }
}
class WhatIfSync{
 constructor(api,hooks,cache){
  this.api=api;this.hooks=hooks;
  this.rev=0;this.remote={version:1,values:Array(whatIfCount).fill(null)};
  this.draft=whatIfData(this.remote);this.conflicts=new Set();
  this.baseline=this.serverBaseline=null;
  this.snapshots=[];this.serverSnapshots=[];this.alternative=null;this.loadToken=null;
  this.ready=false;this.busy=false;this.offline=false;this.local=false;
  if(cache){
   const {version,rev,base,edits,remote,draft,conflicts,alternative,loading}=JSON.parse(cache);
   if(![1,2,3].includes(version)||!Number.isSafeInteger(rev)||rev<0)throw Error('Invalid calculator cache');
   this.rev=rev;
   if(version===1){
    this.remote=whatIfData({version,values:base});this.draft=whatIfData(this.remote);
    if(!Array.isArray(edits)||edits.length>whatIfCount)throw Error('Invalid calculator edits');
    for(const {index,from,value} of edits){
     if(!this.valid(index,value)||!whatIfAmount(from))throw Error('Invalid saved edit');
     this.draft.values[index]=value;
     if(base[index]!==from&&base[index]!==value)this.conflicts.add(index);
    }
   }else{
    const server=whatIfRecord(remote),local=whatIfRecord(draft);
    if(server.original&&!whatIfSame(server.original,local.original))throw Error('Invalid saved Original');
    this.remote=server.working;this.draft=local.working;
    this.serverBaseline=server.original;this.baseline=local.original;
    this.serverSnapshots=server.scenarios;this.snapshots=local.scenarios;
    if(loading)this.loadToken={};
    if(alternative)this.alternative=whatIfScenarios(alternative);
    const pending=this.pending;
    if(!Array.isArray(conflicts)||conflicts.length>83||!conflicts.every(i=>pending.has(i)&&i!=='original')||
     conflicts.includes('scenarios')!==!!this.alternative)
     throw Error('Invalid calculator conflicts');
    this.conflicts=new Set(conflicts);
   }
   this.ready=true;this.local=true;
  }
 }
 valid(i,v){return whatIfAmount(v)&&whatIfIds(this.draft).includes(i)}
 get values(){return this.draft.values.slice()}
 get layout(){return this.draft.layout??null}
 get extra(){return {...this.draft.extra}}
 get remoteLayout(){return this.remote.layout??null}
 remoteValue(index){return whatIfRead(this.remote,index)}
 get working(){return whatIfData(this.draft)}
 get remoteWorking(){return whatIfData(this.remote)}
 get original(){return this.ready?whatIfData(this.baseline??this.draft):null}
 get scenarios(){return whatIfScenarios(this.snapshots)}
 get remoteScenarios(){return whatIfScenarios(this.alternative??this.serverSnapshots)}
 freezeOriginal(){this.baseline??=this.working}
 get pending(){
  const pending=new Set();
  if(this.baseline&&!this.serverBaseline)pending.add('original');
  if(!whatIfSame(this.snapshots,this.serverSnapshots))pending.add('scenarios');
  if(this.loadToken&&!whatIfSame(this.draft,this.remote))pending.add('working');
  if(!whatIfSame(this.layout,this.remoteLayout))pending.add('layout');
  for(const i of whatIfIds(this.draft))if(whatIfRead(this.draft,i)!==this.remoteValue(i))pending.add(i);
  return pending;
 }
 get collisions(){
  return [...this.conflicts].map(index=>['layout','working','scenarios'].includes(index)?
   {index}:{index,value:whatIfRead(this.draft,index)});
 }
 get status(){
  if(this.conflicts.size)return 'Review changes';
  if(this.offline)return !this.ready?'Waiting to reconnect':this.local?'Offline · Saved on device':'Offline · Keep this tab open';
  if(!this.ready)return 'Loading…';
  return this.pending.size||this.writing?'Saving…':'Synced';
 }
 changed(){
  if(!this.hooks.enabled())return;
  this.hooks.paint(this);
 }
 save(){
  if(!this.hooks.enabled())return;
  const token=this.cacheToken={};
  this.local=false;
  const done=ok=>{if(this.cacheToken===token){this.local=ok;this.changed()}};
  try{
   const saved=this.hooks.cache(JSON.stringify({version:3,rev:this.rev,
    remote:whatIfPayload(this.remote,this.serverBaseline,this.serverSnapshots),
    draft:whatIfPayload(this.draft,this.baseline,this.snapshots),alternative:this.alternative,
    loading:!!this.loadToken,conflicts:[...this.conflicts]}));
   Promise.resolve(saved).then(()=>done(true),()=>done(false));
  }catch{done(false)}
  this.changed();
 }
 queue(ms){
  const pending=this.pending;
  if(!this.writing&&!pending.has('working'))this.loadToken=null;
  for(const id of this.conflicts)if(!pending.has(id))this.conflicts.delete(id);
  this.save();this.schedule(ms);
 }
 edit(index,value){
  if(!this.ready||!this.valid(index,value)||!this.hooks.enabled())return;
  this.freezeOriginal();
  whatIfWrite(this.draft,index,value);
  this.queue(360);
 }
 setLayout(layout){
  if(!this.ready||!this.hooks.enabled())return false;
  try{layout=whatIfLayout(layout)}
  catch{return false}
  this.freezeOriginal();
  this.draft=whatIfReshape(this.draft,layout);
  this.queue(0);return true;
 }
 reset(){
  if(!this.ready||!this.hooks.enabled())return;
  this.freezeOriginal();
  if(this.layout)for(const {id,initial} of this.layout)whatIfWrite(this.draft,id,initial);
  else this.draft.values.fill(null);
  this.queue(0);
 }
 scenarioError(){
  if(!this.ready||!this.hooks.enabled())return 'Wait for the calculator to finish loading.';
  if(this.conflicts.size)return 'Review the changes from your other device first.';
  return '';
 }
 setScenarios(items){
  const error=this.scenarioError();
  if(error)return error;
  try{items=whatIfScenarios(items)}catch(e){return e.message}
  this.freezeOriginal();
  this.snapshots=items;
  this.queue(0);
  return '';
 }
 saveScenario(id,name){
  return this.setScenarios([...this.snapshots,{id,name,plan:this.working}]);
 }
 renameScenario(id,name){
  if(!this.snapshots.some(s=>s.id===id))return 'Choose a saved scenario to rename.';
  return this.setScenarios(this.snapshots.map(s=>s.id===id?{...s,name}:s));
 }
 deleteScenario(id){
  if(!this.snapshots.some(s=>s.id===id))return 'Choose a saved scenario to delete.';
  return this.setScenarios(this.snapshots.filter(s=>s.id!==id));
 }
 loadScenario(id){
  const error=this.scenarioError();
  if(error)return error;
  const plan=id==='original'?this.original:this.snapshots.find(s=>s.id===id)?.plan;
  if(!plan)return 'Choose an available scenario to load.';
  if(whatIfSame(plan,this.draft))return '';
  this.freezeOriginal();
  this.draft=whatIfData(plan);this.loadToken={};
  this.queue(0);
  return '';
 }
 resolve(index,useLocal){
  if(!this.hooks.enabled()||!this.conflicts.delete(index))return;
  if(index==='scenarios'){
   if(!useLocal)this.snapshots=this.alternative;
   this.alternative=null;
  }else if(index==='working'){
   if(!useLocal){this.draft=this.remoteWorking;this.loadToken=null}
  }else if(!useLocal){
   if(index==='layout'){
    // Adopting the other layout keeps our edits to rows that still exist.
    const ids=new Set(whatIfIds(this.draft)),next=whatIfData(this.remote);
    for(const id of whatIfIds(next))if(ids.has(id))whatIfWrite(next,id,whatIfRead(this.draft,id));
    this.draft=next;
   }else whatIfWrite(this.draft,index,this.remoteValue(index));
  }
  this.queue(0);
 }
 schedule(ms){
  clearTimeout(this.timer);
  this.timer=setTimeout(()=>void this.sync(),ms);
 }
 mergeWorking(next){
  // Compare the two edits against the last remote snapshot. Structural changes
  // are atomic. A deletion against a pending amount requires an explicit choice.
  const before=this.remote,mine=this.draft;
  const here=new Set(whatIfIds(mine)),there=new Set(whatIfIds(next));
  const shared=new Set(whatIfIds(before));
  const changed=(state,id)=>whatIfRead(state,id)!==whatIfRead(before,id);
  const edited=!whatIfSame(mine.layout,before.layout);
  const conflict=!whatIfSame(mine.layout,next.layout)&&(
   this.conflicts.has('layout')||edited&&!whatIfSame(next.layout,before.layout)||
   [...shared].some(i=>!here.has(i)&&there.has(i)&&changed(next,i)||
    !there.has(i)&&here.has(i)&&changed(mine,i)));
  const merged=whatIfReshape(next,edited||conflict?mine.layout:next.layout);
  const conflicts=new Set();
  if(conflict)conflicts.add('layout');
  for(const id of whatIfIds(merged)){
   if(!here.has(id))continue;
   const value=whatIfRead(mine,id);
   if(!there.has(id)){whatIfWrite(merged,id,value);continue}
   if(value===whatIfRead(next,id))continue;
   if(this.conflicts.has(id)||!shared.has(id)||changed(mine,id)&&changed(next,id))conflicts.add(id);
   if(conflicts.has(id)||changed(mine,id))whatIfWrite(merged,id,value);
  }
  this.remote=next;this.draft=merged;this.conflicts=conflicts;
 }
 merge({working,original,scenarios}){
  const [snapshots,alternative]=whatIfMergeScenarios(
   this.serverSnapshots,this.snapshots,scenarios,this.alternative);
  // Loading replaces a whole plan. Never silently blend an unrelated remote
  // amount into the chosen snapshot, even if the amounts changed in different rows.
  const changed=!whatIfSame(working,this.remote),local=!whatIfSame(this.draft,this.remote);
  const loaded=this.loadToken||this.serverBaseline&&(
   whatIfSame(working,this.serverBaseline)||this.serverSnapshots.some(s=>whatIfSame(working,s.plan)));
  if(!whatIfSame(working,this.draft)&&(this.conflicts.has('working')||changed&&local&&loaded)){
   this.remote=working;this.loadToken={};this.conflicts=new Set(['working']);
  }else if(changed||!this.loadToken){
   if(whatIfSame(working,this.draft))this.loadToken=null;
   this.mergeWorking(working);
  }else this.conflicts.clear();
  this.serverSnapshots=scenarios;this.snapshots=snapshots;this.alternative=alternative;
  if(alternative)this.conflicts.add('scenarios');
  this.serverBaseline=original;
  if(original)this.baseline=original;
 }
 observe(row){
  if(!row&&this.rev)throw Error('Saved amounts unavailable');
  if(row){
   if(!Number.isSafeInteger(row.revision)||row.revision<1||row.revision<this.rev)
    throw Error('Invalid calculator revision');
   const next=whatIfRecord(row.payload);
   if(this.serverBaseline&&!whatIfSame(next.original,this.serverBaseline))throw Error('Original changed');
   if(row.revision===this.rev&&(!whatIfSame(next.working,this.remote)||
    !whatIfSame(next.original,this.serverBaseline)||!whatIfSame(next.scenarios,this.serverSnapshots)))
    throw Error('Inconsistent revision');
   if(row.revision>this.rev)this.merge(next);
   this.rev=row.revision;
  }
  this.ready=true;
 }
 async sync(){
  if(!this.hooks.enabled())return;
  if(this.busy){this.again=true;return}
  clearTimeout(this.timer);
  this.busy=true;this.again=false;
  try{
   const row=await this.api.read();
   if(!this.hooks.enabled())return;
   const before=this.rev,first=!this.ready;
   this.observe(row);
   this.offline=false;
   if(first||before!==this.rev)this.save();
   if(!this.pending.size||this.conflicts.size)return;
   // Keep the live draft separate from our snapshot. New edits while writing
   // stay pending against the acknowledged snapshot, even after a reorder.
   const loading=this.loadToken;
   const sent={version:3,working:this.working,original:this.original,scenarios:this.scenarios};
   this.writing=true;
   const written=await this.api.write(sent,this.rev);
   if(!this.hooks.enabled())return;
   if(!written){this.again=true;return}
   if(written.revision!==this.rev+1)throw Error('Unexpected revision');
   this.remote=sent.working;this.rev=written.revision;
   this.serverBaseline=this.baseline=sent.original;
   this.serverSnapshots=sent.scenarios;
   if(this.loadToken===loading)this.loadToken=null;
   this.save();
   if(this.pending.size)this.again=true;
  }catch{this.offline=true}
  finally{
   this.writing=false;this.busy=false;
   if(this.hooks.enabled()){
    this.changed();
    if(this.again)this.schedule(180);
    else if(this.offline&&this.pending.size)this.schedule(8000);
   }
  }
 }
}
