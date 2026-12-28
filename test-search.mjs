import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const code = name => readFileSync('src/'+name+'.js','utf8');
const context = vm.createContext({
 document:{querySelector:()=>({}),addEventListener(){}},
 notebook:{topics:[
  {id:'n',title:'Packing',text:'Check the Thiès list on Jan 5, 2031.',styles:[[0,1,{media:{name:'inventory.pdf',data:'binarySecret'}}]]},
  {id:'q',title:'Inventory',text:'Supplies'}
 ]},
 s:{projects:[{name:'Workshop',note:'Paint'}],debts:[{name:'Card',balance:125}]},
 workApps:{reader:['Reader','News',1,'Morning headlines','https://example.com/privateURL']},
 calendarEntries:()=>[{id:'sample',title:'Pick up supplies',date:'2027-04-15',area:'Home',note:'Bring list',files:[],follow:'2027-04-20'}],
 calSort:()=>0,calWaiting:()=>false,calendarLabel:e=>e.area,calFmt:()=> 'Apr 15, 2027'
});
// Exercise the same private helpers used by the dialog without exposing an API in the app.
vm.runInContext(code('ui')+'\n'+code('calendar-model')+'\n'+code('search').replace('launch.onclick=open;',
 'Object.assign(globalThis,{collect,words,rank,fold,snippet,spokenQuery,setupVoice});launch.onclick=open;'),context);
const {collect,words,rank,fold,snippet,spokenQuery,setupVoice}=context;
const before=JSON.stringify([context.notebook,context.s]);
const find=q=>collect().map(row=>[row.title,rank(row,words(q),fold(q))])
 .filter(([,value])=>value>=0).sort((a,b)=>b[1]-a[1]).map(([name])=>name);
assert.equal(find('inventory')[0],'Inventory');
assert.equal(find('THIES January 2031')[0],'Packing');
assert.equal(find('inventory.pdf')[0],'Packing');
assert.equal(find('april 20 supplies')[0],'Pick up supplies');
assert.equal(find('Paint')[0],'Workshop');
assert.equal(find('125')[0],'Card');
assert.equal(find('headlines')[0],'Reader');
assert.equal(find('binarySecret').length+find('privateURL').length,0);
assert.equal(snippet('Thiès <img>',words('thies')),'<mark>Thiès</mark> &lt;img&gt;');
assert.equal(before,JSON.stringify([context.notebook,context.s]));
context.notebook={topics:[]};
assert.equal(find('packing').length,0);
console.log('Search ranking, dates, attachments, account isolation and escaping passed.');

assert.equal(spokenQuery('Find my packing list.'),'packing list');
assert.equal(spokenQuery('Cherche les dates de Thiès !'),'dates de Thiès');
assert.equal(spokenQuery('Search for a project'),'a project');
assert.equal(spokenQuery('x'.repeat(200)).length,120);
let rec,painted=0,allow=false;
const mic={setAttribute(){}},language={},hint={},input={addEventListener(){}};
const dialog={open:true,querySelector:id=>({'#voiceToggle':mic,'#voiceLang':language,'#voiceHint':hint}[id]),addEventListener(){}};
Object.assign(context,{dictationLanguage:'en-US',dictationSession:null,setTimeout,clearTimeout,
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
