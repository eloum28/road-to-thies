import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const code = name => readFileSync('src/'+name+'.js','utf8');
const context = vm.createContext({
 document:{querySelector:()=>({}),addEventListener(){}},
 notebook:{topics:[
  {id:'n',title:'Packing',text:'Check the Thiès list on Jan 5, 2031.',styles:[[0,1,{media:{name:'inventory.pdf',data:'binarySecret'}}]]},
  {id:'q',title:'Inventory',text:'Supplies',board:{boxes:[{text:'Réunion'},{name:'plan.png',data:'privateImage'}]}}
 ]},
 s:{projects:[{name:'Workshop',note:'Paint'}],debts:[{name:'Card',balance:125}]},
 workApps:{reader:['Reader','News',1,'Morning headlines','https://example.com/privateURL']},
 homeGroups:{Banking:['Banking','bank']},homeEntries:()=>[{label:'Example credit union',id:'link-test',url:'https://example.com/hiddenDestination',group:'Banking'}],
 calendarEntries:()=>[{id:'sample',title:'Pick up supplies',date:'2027-04-15',area:'Home',note:'Bring list',files:[],follow:'2027-04-20'}],
 calSort:()=>0,calWaiting:()=>false,calendarLabel:e=>e.area,calFmt:()=> 'Apr 15, 2027'
});
// Exercise the same private helpers used by the dialog without exposing an API in the app.
vm.runInContext(code('ui')+'\n'+code('calendar-model')+'\n'+code('search').replace('launch.onclick=open;',
 'Object.assign(globalThis,{collect,words,rank,fold,snippet,spokenQuery,setupVoice,go});launch.onclick=open;'),context);
const {collect,words,rank,fold,snippet,spokenQuery,setupVoice}=context;
const before=JSON.stringify([context.notebook,context.s]);
const find=q=>collect().map(row=>[row.title,rank(row,words(q),fold(q))])
 .filter(([,value])=>value>=0).sort((a,b)=>b[1]-a[1]).map(([name])=>name);
assert.equal(find('inventory')[0],'Inventory');
assert.equal(find('reunion')[0],'Inventory');
assert.equal(find('plan.png')[0],'Inventory');
assert.equal(find('privateImage').length,0);
assert.equal(find('THIES January 2031')[0],'Packing');
assert.equal(find('inventory.pdf')[0],'Packing');
assert.equal(find('april 20 supplies')[0],'Pick up supplies');
assert.equal(find('Zackat')[0],'Investment plan');
assert.equal(find('Paint')[0],'Workshop');
assert.equal(find('125')[0],'Card');
assert.equal(find('headlines')[0],'Reader');
assert.equal(find('banking')[0],'Example credit union');
assert.equal(find('hiddenDestination').length,0);
assert.equal(find('binarySecret').length+find('privateURL').length,0);
assert.equal(snippet('Thiès <img>',words('thies')),'<mark>Thiès</mark> &lt;img&gt;');
assert.equal(before,JSON.stringify([context.notebook,context.s]));
context.notebook={topics:[]};
assert.equal(find('packing').length,0);
console.log('Search ranking, dates, attachments, account isolation and escaping passed.');

let changed=false;
Object.assign(context,{location:{hash:''},setNav(){},toast(){changed=true},
 homeEntries:()=>[{id:'calc',url:'#what-if',label:'My estimates',group:'Quick'}]});
const calc=collect().find(row=>row.key==='what-if');
assert.equal(calc.kind,'Apps');
assert.equal(find('what if calculator')[0],'My estimates');
context.go(calc,[]);
assert.equal(context.location.hash,'#what-if');
context.location.hash='';
context.homeEntries=()=>[];
context.go(calc,[]);
assert.equal(context.location.hash,'');
assert.equal(changed,true);
console.log('Search opens the linked calculator in TM Home and rejects stale shortcuts.');

changed=false;
context.homeEntries=()=>[{id:'journal',url:'#tm-budget',label:'Project funds',group:'Quick'}];
const journal=collect().find(row=>row.key==='tm-budget');
assert.equal(journal.kind,'Apps');
assert.equal(find('tm budget')[0],'Project funds');
context.go(journal,[]);
assert.equal(context.location.hash,'#tm-budget');
context.location.hash='';
context.homeEntries=()=>[{id:'journal',url:'#what-if',label:'Project funds',group:'Quick'}];
context.go(journal,[]);
assert.equal(context.location.hash,'');
assert.equal(changed,true);
console.log('Search opens TM Budget in Notebook and rejects a replaced shortcut.');

let inline=0;
context.view='home';
context.openNour=()=>{inline++};
context.homeEntries=()=>[{id:'reader',url:'#nour',label:'My reading',group:'Quick'}];
const nour=collect().find(row=>row.key==='nour');
assert.equal(nour.kind,'Apps');
for(const query of ['Nour Quran','Coran','Tajweed','Tafsir'])assert.equal(find(query)[0],'My reading');
context.go(nour,[]);
assert.equal(context.location.hash,'#nour');
context.location.hash='#roadmap';
context.view='roadmap';
context.go(nour,[]);
assert.equal(inline,1);
assert.equal(context.location.hash,'#roadmap');
changed=false;
context.homeEntries=()=>[];
context.go(nour,[]);
assert.equal(inline,1);
assert.ok(changed);
console.log('Search opens Nour inside Notebook, keeps the editor and rejects stale shortcuts.');

assert.equal(spokenQuery('Find my packing list.'),'packing list');
assert.equal(spokenQuery('Cherche les dates de Thiès !'),'dates de Thiès');
assert.equal(spokenQuery('Search for a project'),'a project');
assert.equal(spokenQuery('x'.repeat(200)).length,120);
let rec,painted=0,allow=false;
const mic={setAttribute(){}},language={},hint={},input={addEventListener(){}};
const dialog={open:true,querySelector:id=>({'#voiceToggle':mic,'#voiceLang':language,'#voiceHint':hint}[id]),addEventListener(){}};
Object.assign(context,{bilingualSearch:{supported:()=>false},dictationLanguage:'en-US',dictationSession:null,setTimeout,clearTimeout,
 window:{confirm:()=>allow,webkitSpeechRecognition:class {
  start(){rec=this;this.onstart()}
  abort(){this.stopped=true}
 }}});
const speak=setupVoice(dialog,input,()=>painted++,()=>false);
speak();
assert.equal(rec,undefined);
allow=true;
language.value='fr-FR';
speak();
assert.equal(rec.lang,'fr-FR');
const result=Object.assign([{transcript:'Trouve Thiès'}],{isFinal:true});
rec.onresult({results:[result]});
assert.equal(input.value,'Thiès');
assert.equal(rec.stopped,true);
rec.onresult({results:[result]});
assert.equal(painted,1);
speak();
rec.onerror({error:'not-allowed'});
assert.match(hint.textContent,/Allow microphone/);
assert(rec.stopped);
console.log('Voice consent, language, results, late callbacks and denied access passed.');

// Automatic recognition must choose from the spoken audio for every utterance,
// never from the UI locale or the previous query.
const worker=vm.createContext({self:{},console});
vm.runInContext(code('voice-worker')+'\nthis.install=mock=>{engine=mock}',worker);
let scores;
worker.install({
 model:{
  generation_config:{decoder_start_token_id:0,lang_to_id:{'<|en|>':1,'<|fr|>':2},task_to_id:{transcribe:3},no_timestamps_token_id:4},
  async generate({decoder_input_ids,logits_processor}){
   const ids=[...decoder_input_ids];
   for(let step=1;step<=3;step++){
    const logits={data:[...scores]};
    logits_processor[0]([ids],logits);
    ids.push(logits.data.indexOf(0));
   }
   assert.deepEqual(ids.slice(2),[3,4]);
   return ids;
  }
 },
 processor:async()=>({input_features:{}}),tokenizer:{batch_decode:ids=>[ids[1]===1?'Search for flights':'Cherchez les vols']},
 LogitsProcessorList:Array
});
for(const [en,fr,lang,query] of [[3,9,'fr','vols'],[7,2,'en','flights']]){
 scores=[0,en,fr,50,100];
 const result=await worker.recognize(new Float32Array(100));
 assert.equal(result.language,lang);
 assert.equal(spokenQuery(result.text),query);
}
let Capture,clip;
vm.runInNewContext(code('voice-capture'),{
 sampleRate:16000,registerProcessor:(name,processor)=>{Capture=processor},
 AudioWorkletProcessor:class{constructor(){this.port={postMessage:samples=>clip=samples}}}
});
const silence=new Float32Array(128);
const quiet=new Capture();
for(let i=0;i<800;i++)quiet.process([[silence]]);
assert.equal(clip.length,0);
const voiced=new Capture();
for(let i=0;i<30;i++)voiced.process([[new Float32Array(128).fill(.08)]]);
for(let i=0;i<130;i++)voiced.process([[silence]]);
assert.equal(clip.length,30*128+4000);
console.log('Automatic language choice, silent input and pause detection passed.');
