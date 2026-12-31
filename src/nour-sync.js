// Shared with the standalone reader. Keep the same verse boundaries and conflict rules.
const NourSync=(()=>{
 const COUNTS=[7,286,200,176,120,165,206,75,129,109,123,111,43,52,99,128,111,110,98,135,112,78,118,64,77,227,93,88,69,60,34,30,73,54,45,83,182,88,75,85,54,53,89,59,37,35,38,29,18,45,60,49,62,55,78,96,29,22,24,13,14,11,11,18,12,12,30,52,52,44,28,28,20,56,40,31,50,40,46,42,29,19,36,25,22,17,19,26,30,20,15,21,11,8,8,19,5,8,8,11,11,8,3,9,5,4,7,3,6,3,5,4,5,6];
 // Progress is a timestamped register per surah. A negative bookmark time represents removal.
 function mergeState(a,b,counts=COUNTS) {
   const h={}, marks={};
   const valid=(s,v)=>Number.isInteger(+s)&&Number.isInteger(+v)&&s>=1&&s<=114&&v>0&&v<=counts[s-1];
   for(const state of [a,b]) {
     for(const [s,v] of Object.entries(state?.h||{})) {
       if(!/^\d{1,3}$/.test(s)||!Array.isArray(v)||!valid(s,v[0])||!Number.isSafeInteger(v[1])||v[1]<=0)continue;
       const [ayah,t]=v, old=h[+s];
       if(!old||old[1]<t||(old[1]===t&&old[0]<+ayah)) h[+s]=[+ayah,t];
     }
     for(const [k,t] of Object.entries(state?.b||{})){
       if(!/^\d{1,3}:\d{1,3}$/.test(k)||!valid(...k.split(':'))||!Number.isSafeInteger(t)||!t)continue;
       const prev=marks[k]||0;
       if(Math.abs(t)>Math.abs(prev)||(Math.abs(t)===Math.abs(prev)&&t<prev))marks[k]=t;
     }
   }
   return {h,b:Object.fromEntries(Object.keys(marks).sort().map(k=>[k,marks[k]]))};
 }
 function same(a,b){return JSON.stringify(a)===JSON.stringify(b)}
 // Reject malformed or unfamiliar stored records instead of overwriting them.
 function checked(data){
  const map=x=>x&&typeof x==='object'&&!Array.isArray(x);
  if(!map(data)||!map(data.h)||!map(data.b)||Object.keys(data).length!==2)
   throw Error('Invalid reading record');
  const clean=mergeState({},data);
  for(const key of ['h','b']){
   if(Object.keys(clean[key]).length!==Object.keys(data[key]).length||
     Object.entries(clean[key]).some(([id,v])=>!same(v,data[key][id])))
    throw Error('Invalid reading position');
  }
  return clean;
 }
 function layoutFields(p,compact){
  const out={};
  if(p?.mode==='flow'||p?.mode==='verses')out.mode=p.mode;
  if(typeof p?.interlinear==='boolean')out.interlinear=p.interlinear;
  for(const [k,min] of [['arabic',23],['latin',15],['glossSize',compact?11:13]]){
   if(Number.isInteger(p?.[k])&&p[k]>=min&&p[k]<=100)out[k]=p[k];
  }
  if(Number.isInteger(p?.zoom)&&p.zoom>=75&&p.zoom<=400)out.zoom=p.zoom;
  return out;
 }
 function preferences(p){
  const out={};
  const options={lang:['fr','en'],translation:['none','en','fr','both'],layout:['regular','compact'],
   tone:['light','sepia','night'],gloss:['auto','fr','en'],commentary:['auto','fr','en','ar'],
   tafsir:['mukhtasar','maarif','kathir'],script:['madinah','amiri'],
   tajweed:[true,false]};
  for(const [k,choices] of Object.entries(options))if(choices.includes(p?.[k]))out[k]=p[k];
  Object.assign(out,layoutFields(p,out.layout==='compact'));
  if(out.layout&&p.otherLayout){
   const other=layoutFields(p.otherLayout,out.layout==='regular');
   if(['mode','interlinear','arabic','latin','glossSize'].every(key=>key in other))out.otherLayout=other;
  }
  for(const [k,min,max] of [['tafSize',15,100],['speed',6,102]]){
   const value=p?.[k];
   if(Number.isInteger(value)&&min<=value&&value<=max)out[k]=value;
  }
  return out;
 }
 return class NourSync{
  static merge(a,b){return mergeState(a,b)}
  static checked(value){return checked(value)}
  static preferences(value){return preferences(value)}
  constructor(api,hooks,raw){
   this.api=api;this.hooks=hooks;
   this.reading={h:{},b:{}};this.prefs={};this.pending=false;
   this.rev=0;this.ready=false;this.busy=false;this.offline=false;this.local=false;
   if(raw){
    const saved=JSON.parse(raw);
    if(saved.version!==1||typeof saved.pending!=='boolean')throw Error('Invalid Nour cache');
    this.reading=checked(saved.reading);this.pending=saved.pending;
    this.prefs=preferences(saved.prefs);this.local=true;
   }
  }
  get status(){
   if(this.offline)return this.pending&&!this.local?'Offline · Keep this tab open':
    this.local?'Offline · Saved on device':'Offline';
   if(this.pending)return 'Saving…';
   return this.ready?'Synced':'Checking…';
  }
  changed(){
   if(!this.hooks.enabled())return;
   if(this.lastStatus===this.status&&this.lastReading===this.reading&&this.lastPrefs===this.prefs)return;
   this.lastStatus=this.status;this.lastReading=this.reading;this.lastPrefs=this.prefs;
   this.hooks.paint(this);
  }
  save(){
   if(!this.hooks.enabled())return;
   this.local=false;
   const token=this.cacheToken={};
   const finish=ok=>{if(token===this.cacheToken){this.local=ok;this.changed()}};
   try{
    const {reading,prefs,pending}=this;
    const write=this.hooks.cache(JSON.stringify({version:1,reading,prefs,pending}));
    Promise.resolve(write).then(()=>finish(true),()=>finish(false));
   }catch{finish(false)}
   this.changed();
  }
  setPrefs(prefs){
   if(!this.hooks.enabled())return;
   const next=preferences({...this.prefs,...preferences(prefs)});
   if(!same(this.prefs,next)){this.prefs=next;this.save()}
  }
  schedule(ms){
   clearTimeout(this.timer);
   this.timer=setTimeout(()=>void this.sync(),ms);
  }
  edit(reading){
   if(!this.hooks.enabled())return;
   let next;
   try{next=mergeState(this.reading,reading)}catch{return}
   const limit=Date.now()+86400000;
   if(Object.values(next.h).some(a=>a[1]>limit)||Object.values(next.b).some(n=>Math.abs(n)>limit))return;
   if(same(next,this.reading))return;
   this.reading=next;this.pending=true;this.save();this.schedule(650);
  }
  async sync(){
   if(!this.hooks.enabled()||this.busy)return;
   clearTimeout(this.timer);
   this.busy=true;
   try{
    for(let i=0;i<4;i++){
     const row=await this.api.read(this.rev);
     if(!this.hooks.enabled())return;
     if(row!==null){
      if(!Number.isSafeInteger(row?.revision)||row.revision<=this.rev)throw Error('Invalid revision');
      const remote=checked(row.payload),merged=mergeState(remote,this.reading);
      const pending=!same(merged,remote);
      this.rev=row.revision;
      if(!same(merged,this.reading)||this.pending!==pending){
       this.reading=merged;this.pending=pending;this.save();
      }
     }
     this.ready=true;
     if(!this.pending){this.offline=false;return}
     // Each edit replaces the whole object. An edit arriving during a write
     // remains pending until that newer snapshot has also been acknowledged.
     const sent=this.reading;
     const written=await this.api.write(sent,this.rev);
     if(!this.hooks.enabled())return;
     if(written===null)continue;
     if(written?.revision!==this.rev+1)throw Error('Unexpected revision');
     this.rev=written.revision;this.offline=false;
     if(sent===this.reading){this.pending=false;this.save()}
     return;
    }
    this.offline=true;
   }catch{this.offline=true}
   finally{
    this.busy=false;
    if(this.hooks.enabled()){
     this.changed();
     if(this.pending)this.schedule(this.offline?8000:300);
    }
   }
  }
 };
})();
