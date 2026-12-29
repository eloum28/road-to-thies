// Slots follow the verified calculator release. Null means use that slot's
// original amount. Only the private frame knows what the defaults are.
const whatIfCount=14;
const whatIfAmount=n=>n===null||Number.isSafeInteger(n)&&n>=0&&n<=100000000;
function whatIfVector(values){
 if(!Array.isArray(values)||values.length!==whatIfCount||!Array.from(values).every(whatIfAmount))
  throw Error('Invalid calculator amounts');
 return values.slice();
}
class WhatIfSync{
 constructor(api,hooks,cache){
  this.api=api;this.hooks=hooks;
  this.rev=0;this.base=Array(whatIfCount).fill(null);this.pending=new Map();
  this.ready=false;this.busy=false;this.offline=false;this.local=false;
  if(cache){
   const {version,rev,base,edits}=JSON.parse(cache);
   if(version!==1||!Number.isSafeInteger(rev)||rev<0||!Array.isArray(edits)||edits.length>whatIfCount)
    throw Error('Invalid calculator cache');
   this.rev=rev;this.base=whatIfVector(base);
   for(const {index,from,value} of edits){
    if(!this.valid(index,value)||!whatIfAmount(from))throw Error('Invalid saved edit');
    this.pending.set(index,{index,from,value});
   }
   this.ready=true;this.local=true;
  }
 }
 valid(i,v){return Number.isInteger(i)&&i>=0&&i<whatIfCount&&whatIfAmount(v)}
 get values(){
  const next=this.base.slice();
  for(const {index,value} of this.pending.values())next[index]=value;
  return next;
 }
 get collisions(){
  return [...this.pending.values()].filter(e=>this.base[e.index]!==e.from&&this.base[e.index]!==e.value);
 }
 get status(){
  if(this.collisions.length)return 'Review changes';
  if(this.offline)return !this.ready?'Waiting to reconnect':this.local?'Offline · Saved on device':'Offline · Keep this tab open';
  if(!this.ready)return 'Loading…';
  return this.pending.size?'Saving…':'Synced';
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
   const saved=this.hooks.cache(JSON.stringify({version:1,rev:this.rev,base:this.base,edits:[...this.pending.values()]}));
   Promise.resolve(saved).then(()=>done(true),()=>done(false));
  }catch{done(false)}
  this.changed();
 }
 edit(index,value){
  if(!this.ready||!this.valid(index,value)||!this.hooks.enabled())return;
  this.pending.set(index,{index,from:this.base[index],value});
  this.save();this.schedule(360);
 }
 reset(){
  if(!this.ready||!this.hooks.enabled())return;
  this.base.forEach((from,index)=>this.pending.set(index,{index,from,value:null}));
  this.save();this.schedule(0);
 }
 resolve(index,useLocal){
  const edit=this.collisions.find(item=>item.index===index);
  if(!edit)return;
  if(useLocal)edit.from=this.base[index];
  else this.pending.delete(index);
  this.save();this.schedule(0);
 }
 schedule(ms){
  clearTimeout(this.timer);
  this.timer=setTimeout(()=>void this.sync(),ms);
 }
 observe(row){
  if(!row&&this.rev)throw Error('Saved amounts unavailable');
  if(row){
   if(!Number.isSafeInteger(row.revision)||row.revision<1||row.revision<this.rev||row.payload?.version!==1)
    throw Error('Invalid calculator revision');
   const next=whatIfVector(row.payload.values);
   if(row.revision===this.rev&&next.some((n,i)=>n!==this.base[i]))throw Error('Inconsistent revision');
   this.base=next;this.rev=row.revision;
  }
  this.ready=true;
  for(const [i,edit] of this.pending)if(this.base[i]===edit.value)this.pending.delete(i);
 }
 async sync(){
  if(!this.hooks.enabled())return;
  if(this.busy){this.again=true;return}
  clearTimeout(this.timer);
  this.busy=true;this.again=false;
  try{
   const row=await this.api.read();
   if(!this.hooks.enabled())return;
   const before=this.rev,first=!this.ready,count=this.pending.size;
   this.observe(row);
   this.offline=false;
   if(first||before!==this.rev||count!==this.pending.size)this.save();
   if(!this.pending.size||this.collisions.length)return;
   const values=this.values;
   const written=await this.api.write({version:1,values},this.rev);
   if(!this.hooks.enabled())return;
   if(!written){this.again=true;return}
   if(written.revision!==this.rev+1)throw Error('Unexpected revision');
   this.base=values;this.rev=written.revision;
   // Edits made while the request was in flight follow our acknowledged write.
   for(const [i,edit] of this.pending){
    if(values[i]===edit.value)this.pending.delete(i);
    else edit.from=values[i];
   }
   this.save();
   if(this.pending.size)this.again=true;
  }catch{this.offline=true}
  finally{
   this.busy=false;
   if(this.hooks.enabled()){
    this.changed();
    if(this.again)this.schedule(180);
    else if(this.offline&&this.pending.size)this.schedule(8000);
   }
  }
 }
}
