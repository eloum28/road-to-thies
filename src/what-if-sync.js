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
class WhatIfSync{
 constructor(api,hooks,cache){
  this.api=api;this.hooks=hooks;
  this.rev=0;this.remote={version:1,values:Array(whatIfCount).fill(null)};
  this.draft=whatIfData(this.remote);this.conflicts=new Set();
  this.ready=false;this.busy=false;this.offline=false;this.local=false;
  if(cache){
   const {version,rev,base,edits,remote,draft,conflicts}=JSON.parse(cache);
   if(![1,2].includes(version)||!Number.isSafeInteger(rev)||rev<0)throw Error('Invalid calculator cache');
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
    this.remote=whatIfData(remote);this.draft=whatIfData(draft);
    const pending=this.pending;
    if(!Array.isArray(conflicts)||conflicts.length>81||!conflicts.every(i=>pending.has(i)))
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
 get pending(){
  const pending=new Set();
  if(!whatIfSame(this.layout,this.remoteLayout))pending.add('layout');
  for(const i of whatIfIds(this.draft))if(whatIfRead(this.draft,i)!==this.remoteValue(i))pending.add(i);
  return pending;
 }
 get collisions(){
  return [...this.conflicts].map(index=>index==='layout'?{index}:{index,value:whatIfRead(this.draft,index)});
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
   const saved=this.hooks.cache(JSON.stringify({version:2,rev:this.rev,remote:this.remote,
    draft:this.draft,conflicts:[...this.conflicts]}));
   Promise.resolve(saved).then(()=>done(true),()=>done(false));
  }catch{done(false)}
  this.changed();
 }
 queue(ms){
  const pending=this.pending;
  for(const id of this.conflicts)if(!pending.has(id))this.conflicts.delete(id);
  this.save();this.schedule(ms);
 }
 edit(index,value){
  if(!this.ready||!this.valid(index,value)||!this.hooks.enabled())return;
  whatIfWrite(this.draft,index,value);
  this.queue(360);
 }
 setLayout(layout){
  if(!this.ready||!this.hooks.enabled())return false;
  try{this.draft=whatIfReshape(this.draft,whatIfLayout(layout))}
  catch{return false}
  this.queue(0);return true;
 }
 reset(){
  if(!this.ready||!this.hooks.enabled())return;
  if(this.layout)for(const {id,initial} of this.layout)whatIfWrite(this.draft,id,initial);
  else this.draft.values.fill(null);
  this.queue(0);
 }
 resolve(index,useLocal){
  if(!this.hooks.enabled()||!this.conflicts.delete(index))return;
  if(!useLocal){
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
 merge(next){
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
 observe(row){
  if(!row&&this.rev)throw Error('Saved amounts unavailable');
  if(row){
   if(!Number.isSafeInteger(row.revision)||row.revision<1||row.revision<this.rev)
    throw Error('Invalid calculator revision');
   const next=whatIfData(row.payload);
   if(row.revision===this.rev&&!whatIfSame(next,this.remote))throw Error('Inconsistent revision');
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
   const sent=whatIfData(this.draft);
   this.writing=true;
   const written=await this.api.write(sent,this.rev);
   if(!this.hooks.enabled())return;
   if(!written){this.again=true;return}
   if(written.revision!==this.rev+1)throw Error('Unexpected revision');
   this.remote=sent;this.rev=written.revision;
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
