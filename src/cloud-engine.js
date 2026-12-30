// Revision-checked, local-first synchronization. No unconditional remote overwrite.
const cloudEqual=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
// Keep validate()'s key order for the JSON comparison above. An omitted
// investment comes from a legacy client. An explicit {} resets the scenario.
function cloudPlanPatch(plan,changes){
 const {bridgeTotal,bridgeGap,investment,itineraryVersion,...base}={...plan,...changes};
 for(const [k,v] of Object.entries({bridgeTotal,bridgeGap,investment,itineraryVersion}))if(v!==undefined)base[k]=v;
 return base;
}
// Match migrateNotebook's key order even when formatting is added after styling.
function topicSnapshot({appearance,board,...rest}){
 if(appearance)rest.appearance=appearance;
 if(board)rest.board=board;
 return rest;
}
function notebookSnapshot({topics,removedDefaults,calendar,movePlanner}){
 return {topics,...(removedDefaults?.length?{removedDefaults:[...removedDefaults]}:{}),...(calendar?{calendar}:{}),...(movePlanner?{movePlanner}:{})};
}
// An older tab can recreate deleted starters. Only discard pristine placeholders.
// A rename, note, drawing or appearance change makes the topic a real edit.
function restoreDefaultRemovals(book,source){
 if(book.removedDefaults||!source.removedDefaults)return book;
 const removedDefaults=source.removedDefaults.filter(id=>{
  const topic=book.topics.find(t=>t.id===id);
  const title=noteTopics.find(([key])=>key===id)?.[1];
  return !topic||cloudEqual(topic,{id,title,text:''});
 });
 if(!removedDefaults.length)return book;
 const topics=book.topics.filter(t=>!removedDefaults.includes(t.id));
 const calendar=book.calendar?.map(e=>removedDefaults.includes(e.topic)?{...e,topic:''}:e);
 return notebookSnapshot({...book,topics,removedDefaults,calendar});
}
// Older apps omit fields. An empty appearance or board explicitly clears it.
// Keep the receiving copy's order, text and membership. Only copy changed topics.
function restoreTopicFields(topics,source){
 const saved=new Map(source.filter(t=>t.board||t.appearance).map(t=>[t.id,t]));
 if(!saved.size)return topics;
 let result=topics;
 topics.forEach((t,i)=>{
  const old=saved.get(t.id);
  if(!old)return;
  const appearance=t.appearance||old.appearance,board=t.board||old.board;
  if(appearance===t.appearance&&board===t.board)return;
  if(result===topics)result=topics.slice();
  result[i]=topicSnapshot({...t,appearance,board});
 });
 return result;
}
function restoreOptional(payload,source,checkDefaults=false){
 if(!payload.notebook.movePlanner&&source.notebook.movePlanner)
  payload={...payload,notebook:{...payload.notebook,movePlanner:source.notebook.movePlanner}};
 const book=checkDefaults?restoreDefaultRemovals(payload.notebook,source.notebook):payload.notebook;
 const topics=restoreTopicFields(book.topics,source.notebook.topics);
 if(book!==payload.notebook||topics!==book.topics)payload={...payload,notebook:{...book,topics}};
 if(payload.plan.investment!=null||source.plan.investment==null)return payload;
 return {...payload,plan:cloudPlanPatch(payload.plan,{investment:source.plan.investment})};
}
class PlanSync {
 constructor(api, hooks){
  this.api=api;this.hooks=hooks;this.ready=false;this.closed=false;this.busy=false;
  this.revision=0;this.payload=null;this.dirty=false;this.conflict=null;this.error='';this.localSaved=true;
  this.deletedProjects=new Set();
 }
 notify(){if(!this.closed)this.hooks.changed(this)}
 cache(){
  if(this.closed||!this.ready)return;
  if(!this.dirty)this.deletedProjects.clear();
  const cache={payload:this.payload,revision:this.revision,dirty:this.dirty};
  if(this.legacyDates)cache.legacyDates=true;
  if(this.deletedProjects.size)cache.deletedProjects=[...this.deletedProjects];
  this.localSaved=this.hooks.cache(cache)!==false;
 }
 stop(){this.closed=true}
 accept(row){
  if(this.closed)return;
  this.legacyDates=false;this.payload=row.payload;this.revision=row.revision;this.dirty=false;this.conflict=null;this.error='';
  this.cache();this.hooks.apply(this.payload);this.notify();
 }
 protectPlan(row){
  if(!row||!this.hooks.blankPlan?.(this.payload.plan)||this.hooks.blankPlan(row.payload.plan))return false;
  // Removing the last project can be indistinguishable from a blank device.
  // Only trust confirmed removals against the exact plan revision being edited.
  const planBefore=row.payload.plan;
  if(this.dirty&&this.revision>0&&row.revision===this.revision&&planBefore.projects?.length&&
     planBefore.projects.every(p=>this.deletedProjects.has(p.roadId))&&
     cloudEqual({...planBefore,projects:[]},this.payload.plan))return false;
  this.deletedProjects.clear();
  const localTotal=this.payload.plan.bridgeTotal;
  const remoteTotal=row.payload.plan.bridgeTotal;
  const entered=this.dirty&&localTotal!=null&&localTotal!==remoteTotal;
  const investment=this.payload.plan.investment,remoteInvestment=row.payload.plan.investment;
  const keepInvestment=investment!=null&&(this.dirty||remoteInvestment==null)&&!cloudEqual(investment,remoteInvestment);
  // Calendar-only edits on a blank financial plan must never replace populated cloud notes.
  const remote=row.payload.notebook;
  const local=this.revision?restoreDefaultRemovals(this.payload.notebook,remote):this.payload.notebook;
  const topics=restoreTopicFields(local.topics,remote.topics);
  const keepNotes=!this.hooks.blankNotes({topics:local.topics})&&!cloudEqual(topics,remote.topics);
  const keepCalendar=local.calendar&&(local.calendar.length||this.revision&&this.dirty)&&!cloudEqual(local.calendar,remote.calendar);
  const keepMove=local.movePlanner&&this.dirty&&!cloudEqual(local.movePlanner,remote.movePlanner);
  if(!keepMove&&!keepNotes&&!keepCalendar&&!entered&&!keepInvestment){this.accept(row);return true}
  const notebook=keepNotes?notebookSnapshot({...local,topics,calendar:remote.calendar}):{...remote};
  if(keepCalendar)notebook.calendar=local.calendar;
  const move=keepMove?local.movePlanner:remote.movePlanner;
  if(move)notebook.movePlanner=move;
  const plan=cloudPlanPatch(row.payload.plan,{...(entered?{bridgeTotal:localTotal}:{}),...(keepInvestment?{investment}:{})});
  this.payload={plan,notebook};
  this.revision=row.revision;this.dirty=true;
  this.conflict=(keepNotes&&!this.hooks.blankNotes({topics:remote.topics}))||
   (keepMove&&remote.movePlanner)||(keepCalendar&&remote.calendar)||(entered&&remoteTotal!=null)||(keepInvestment&&remoteInvestment!=null)?row:null;
  this.cache();this.hooks.apply(this.payload);this.notify();return true;
 }
 async start(cached,guest,empty){
  if(this.closed||this.busy)return;
  this.busy=true;this.error='';this.notify();
  try{
   if(cached&&!this.ready){
    this.payload=cached.payload;this.revision=cached.revision;this.dirty=cached.dirty;
    if(this.dirty&&this.revision>0&&Array.isArray(cached.deletedProjects))this.deletedProjects=new Set(cached.deletedProjects);
    // If this initial read fails, check for omitted fields before the first upload.
    this.checkOptional=cached.revision>0;
    this.legacyDates=cached.legacyDates&&cached.dirty;this.ready=true;this.hooks.apply(this.payload);this.notify();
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
 edit(payload,deletedProjectId){
  if(this.closed||!this.ready)return false;
  payload=restoreOptional(payload,this.payload);
  if(deletedProjectId&&this.payload.plan.projects?.some(p=>p.roadId===deletedProjectId))this.deletedProjects.add(deletedProjectId);
  if(this.deletedProjects.size)for(const p of payload.plan.projects||[])this.deletedProjects.delete(p.roadId);
  // A changed stroke count proves the snapshots differ. Avoid serializing
  // both copies of a large account on each pen lift just to compare them.
  const inkChanged=payload.notebook.topics.some((t,i)=>
   t.board?.strokes?.length!==this.payload.notebook.topics[i]?.board?.strokes?.length);
  if(inkChanged||!cloudEqual(this.payload,payload)){this.payload=payload;this.dirty=true;}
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
  if(row.revision<this.revision)return;
  this.checkOptional=false;
  // An unsent edit from an older tab may have the current revision but no later dates.
  if(this.legacyDates&&this.dirty&&this.hooks.restoreLater){
   const restored=this.hooks.restoreLater(this.payload,row.payload);
   this.legacyDates=false;
   if(restored!==this.payload){this.payload=restored;this.cache();this.hooks.apply(restored)}
  }
  if(this.protectPlan(row))return;
  if(cloudEqual(row.payload,this.payload)){
   this.revision=row.revision;this.dirty=false;this.conflict=null;this.cache();return;
  }
  // An older client may have filtered optional fields from its account cache.
  if(row.revision===this.revision&&this.dirty){
   const restored=restoreOptional(this.payload,row.payload,true);
   if(restored!==this.payload){this.payload=restored;this.cache();this.hooks.apply(restored)}
   if(!this.payload.notebook.calendar&&row.payload.notebook.calendar){
    this.payload={...this.payload,notebook:{...this.payload.notebook,calendar:row.payload.notebook.calendar}};
    this.cache();this.hooks.apply(this.payload);
   }
   if(!Object.hasOwn(this.payload.plan,'bridgeTotal')&&row.payload.plan.bridgeTotal!=null){
    this.payload={...this.payload,plan:cloudPlanPatch(this.payload.plan,{bridgeTotal:row.payload.plan.bridgeTotal})};
    this.cache();this.hooks.apply(this.payload);
   }
   return;
  }
  if(this.dirty){this.conflict=row;this.cache();return}
  if(!this.hooks.canApply()){
   // A focused form may defer refreshing a legacy cache until after a local edit.
   this.checkOptional=restoreOptional(this.payload,row.payload,true)!==this.payload;
   return;
  }
  // A pre-calendar app may have synced newer notes without the field. Restore it
  // only from this account's cache. An explicit [] from a newer app always wins.
  const calendar=this.payload.notebook.calendar;
  let restored=restoreOptional(row.payload,this.payload,true);
  if(calendar?.length&&!row.payload.notebook.calendar){
   restored={...restored,notebook:{...restored.notebook,calendar}};
  }
  if(restored!==row.payload){
   this.payload=restored;
   this.revision=row.revision;this.dirty=true;this.cache();this.hooks.apply(this.payload);return;
  }
  this.accept(row);
 }
 async cycle(){
  if(this.closed||!this.ready||this.busy||this.conflict)return;
  this.busy=true;this.error='';this.notify();
  try{
   if(this.dirty){
    if(this.checkOptional||(this.legacyDates&&this.hooks.restoreLater)){
     const current=await this.api.read();if(this.closed)return;
     if(current)this.observe(current);
     else if(this.revision)throw Error('Cloud copy is missing.');
     if(this.conflict||!this.dirty||this.error||(this.legacyDates||this.checkOptional)&&current)return;
    }
    const sent=this.payload,expected=this.revision;
    if(this.hooks.blankPlan?.(sent.plan)){
     const current=await this.api.read();if(this.closed||this.payload!==sent)return;
     if(this.protectPlan(current))return;
    }
    const row=await this.api.write(sent,expected);if(this.closed)return;
    if(row){
     this.revision=row.revision;
     // A second deletion may have happened while this write was in flight.
     for(const id of this.deletedProjects)if(!row.payload.plan.projects?.some(p=>p.roadId===id))this.deletedProjects.delete(id);
     let restored=restoreOptional(this.payload,row.payload);
     if(!Object.hasOwn(restored.plan,'bridgeTotal')&&row.payload.plan.bridgeTotal!=null){
      restored={...restored,plan:cloudPlanPatch(restored.plan,{bridgeTotal:row.payload.plan.bridgeTotal})};
     }
     if(restored!==this.payload){
      this.payload=restored;
      if(this.hooks.canApply())this.hooks.apply(this.payload);
     }
     this.dirty=!cloudEqual(this.payload,row.payload);this.cache();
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
  this.deletedProjects.clear();
  const restored=restoreOptional(this.payload,row.payload);
  if(restored!==this.payload){this.payload=restored;this.hooks.apply(restored)}
  if(!this.payload.notebook.calendar&&row.payload.notebook.calendar){
   this.payload={...this.payload,notebook:{...this.payload.notebook,calendar:row.payload.notebook.calendar}};
   this.hooks.apply(this.payload);
  }
  this.revision=row.revision;this.dirty=true;this.cache();await this.cycle();
 }
}
