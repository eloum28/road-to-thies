// Revision-checked, local-first synchronization. No unconditional remote overwrite.
const cloudEqual=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
class PlanSync {
 constructor(api, hooks){
  this.api=api;this.hooks=hooks;this.ready=false;this.closed=false;this.busy=false;
  this.revision=0;this.payload=null;this.dirty=false;this.conflict=null;this.error='';this.localSaved=true;
 }
 notify(){if(!this.closed)this.hooks.changed(this)}
 cache(){if(!this.closed&&this.ready)this.localSaved=this.hooks.cache({payload:this.payload,revision:this.revision,dirty:this.dirty})!==false}
 stop(){this.closed=true}
 accept(row){
  if(this.closed)return;
  this.payload=row.payload;this.revision=row.revision;this.dirty=false;this.conflict=null;this.error='';
  this.cache();this.hooks.apply(this.payload);this.notify();
 }
 protectPlan(row){
  if(!row||!this.hooks.blankPlan?.(this.payload.plan)||this.hooks.blankPlan(row.payload.plan))return false;
  const keepNotes=!this.hooks.blankNotes(this.payload.notebook)&&!cloudEqual(this.payload.notebook,row.payload.notebook);
  if(!keepNotes){this.accept(row);return true}
  this.payload={...this.payload,plan:row.payload.plan};
  this.revision=row.revision;this.dirty=true;
  this.conflict=this.hooks.blankNotes(row.payload.notebook)?null:row;
  this.cache();this.hooks.apply(this.payload);this.notify();return true;
 }
 async start(cached,guest,empty){
  if(this.closed||this.busy)return;
  this.busy=true;this.error='';this.notify();
  try{
   if(cached&&!this.ready){
    this.payload=cached.payload;this.revision=cached.revision;this.dirty=cached.dirty;
    this.ready=true;this.hooks.apply(this.payload);this.notify();
   }
   const row=await this.api.read();if(this.closed)return;
   if(!this.ready){
    // Preserve an existing guest plan separately. Choose explicitly if both versions contain data.
    const local=guest();this.ready=true;this.payload=local;this.revision=0;this.dirty=true;
    if(this.protectPlan(row)){}
    else if(row&&(!empty(local)&&!cloudEqual(local,row.payload))){
     this.conflict=row;this.cache();this.hooks.apply(local);this.notify();
    }else if(row)this.accept(row);
    else{this.cache();this.hooks.apply(local);this.notify();}
   }else this.observe(row);
  }catch(e){if(!this.closed)this.error='Cloud unavailable. Your device copy is safe if local storage is available.'}
  finally{this.busy=false;this.notify()}
  if(this.ready&&this.dirty&&!this.conflict&&!this.error)await this.cycle();
 }
 edit(payload){
  if(this.closed||!this.ready)return false;
  if(!cloudEqual(this.payload,payload)){this.payload=payload;this.dirty=true;}
  this.cache();this.notify();
  return this.localSaved;
 }
 observe(row){
  if(!row){
   if(this.revision!==0){
    // A missing previously-synced row is unusual. Never silently recreate or clear it.
    this.error='Cloud copy is missing. Export a backup and contact support.';
   }
   return;
  }
  if(this.protectPlan(row))return;
  if(cloudEqual(row.payload,this.payload)){
   this.revision=row.revision;this.dirty=false;this.conflict=null;this.cache();return;
  }
  if(row.revision===this.revision)return;
  if(this.dirty){this.conflict=row;this.cache();return}
  if(this.hooks.canApply())this.accept(row);
 }
 async cycle(){
  if(this.closed||!this.ready||this.busy||this.conflict)return;
  this.busy=true;this.error='';this.notify();
  try{
   if(this.dirty){
    const sent=this.payload,expected=this.revision;
    if(this.hooks.blankPlan?.(sent.plan)){
     const current=await this.api.read();if(this.closed||this.payload!==sent)return;
     if(this.protectPlan(current))return;
    }
    const row=await this.api.write(sent,expected);if(this.closed)return;
    if(row){
     this.revision=row.revision;
     this.dirty=!cloudEqual(this.payload,sent);this.cache();
    }else{
     const remote=await this.api.read();if(this.closed)return;
     if(remote)this.observe(remote);
     else this.error='Could not save to cloud. Your device copy has not been replaced.';
    }
   }else{
    const row=await this.api.read();if(this.closed)return;this.observe(row);
   }
  }catch(e){if(!this.closed)this.error='Cloud unavailable. Changes remain on this device.'}
  finally{this.busy=false;this.notify()}
 }
 async resolve(useCloud){
  if(!this.conflict||this.closed||this.busy)return;
  const row=this.conflict;this.conflict=null;this.error='';
  if(useCloud){this.accept(row);return}
  if(this.protectPlan(row))return;
  this.revision=row.revision;this.dirty=true;this.cache();await this.cycle();
 }
}
