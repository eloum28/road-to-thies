import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const c=vm.createContext({structuredClone,window:{},document:{querySelector:()=>({})}});
for(const file of ['model','ui','investment','edit','calendar-model','free-ink','free-model','roadmap','cloud-engine','cloud-ui'])
 vm.runInContext(readFileSync('src/'+file+'.js','utf8'),c,{filename:file});
const {cleanBoard,emptyBoard,migrateNotebook,getSyncPayload,cleanSyncPayload,blankSyncPayload,noteExcerpt,importNotebook}=c;
const blank=blankSyncPayload(),plan=blank.plan;
const text={x:100,y:132,w:300,text:'Détails <script>',size:24,color:'#1246a7'};
const picture={x:123,y:70,w:90,name:'Photo.png',data:'data:image/png;base64,QQ=='};
const ink={color:'#112233',width:4,points:[2,0,1,12,60,5,70,20,9]};
const board={version:1,boxes:[text,picture],strokes:[ink]};
const copy=structuredClone(cleanBoard(board));
assert.deepEqual(copy,board);
assert.notEqual(cleanBoard(board).strokes[0].points,ink.points);
const book=migrateNotebook();
book.topics[0].board=cleanBoard(board);
book.topics[0].text='Original';
book.topics[0].styles=[[0,4,{bold:true}]];
book.topics.push({id:'custom',title:'New topic',text:'',board:cleanBoard(board)});
book.calendar=[];
const payload=getSyncPayload(plan,book);
assert.equal(JSON.stringify(payload),JSON.stringify(cleanSyncPayload(structuredClone(payload))));
assert.deepEqual(structuredClone(importNotebook(null,book,blank.notebook)),structuredClone(book));
assert.deepEqual(structuredClone(importNotebook(null,blank.notebook,book).topics[0].board),board);
assert.equal(noteExcerpt(book.topics.at(-1)),'Détails <script> Photo.png');
assert.equal(noteExcerpt({text:'',board:{boxes:[],strokes:[ink]}}),'Handwritten note');
book.topics[0].board=emptyBoard();
assert.deepEqual(structuredClone(payload.notebook.topics[0].board),board);
assert.deepEqual(structuredClone(importNotebook(null,book,payload.notebook).topics[0].board),structuredClone(emptyBoard()));
for(const bad of [null,{...board,version:2},{...board,boxes:null},{...board,strokes:[null]},
 ...[{x:-1},{w:1000},{y:1.5},{text:42},{size:21},{color:'url(https://example.org)'},
 {data:'data:image/svg+xml;base64,QQ=='},{data:'https://example.org'}].map(props=>({...board,boxes:[{...text,...props}]})),
 ...[{width:5},{points:[9,0,4,10]},{color:'red'}].map(props=>({...board,strokes:[{...ink,...props}]}))
])assert.throws(()=>cleanBoard(bad),/Freeform/);
assert.equal(JSON.stringify(blank),JSON.stringify(blankSyncPayload()));
console.log('Freeform validation, previews, built-in and custom topics, backups and cloud round trips passed.');

// Appearance is optional metadata. Changing it must leave note content and IDs intact.
const {cleanTopicAppearance,topicLabel,topicTint}=c;
for(const emoji of [...vm.runInContext('topicEmojiChoices.map(([glyph])=>glyph)',c),'🇸🇳','👩🏿‍💻','1️⃣']){
 assert.deepEqual(structuredClone(cleanTopicAppearance({emoji})),{emoji});
}
for(const emoji of ['<img>','abc','🙂🙂','⭐ with text',42,{}]){
 assert.deepEqual(structuredClone(cleanTopicAppearance({color:'red" onclick="bad',emoji})),{});
}
assert.equal(topicTint({color:'constructor'}),'');
assert(!topicLabel('<img>',{emoji:'💡'}).includes('<img>'));
const styled=migrateNotebook(null,payload.notebook);
const first=styled.topics[0],custom=styled.topics.at(-1);
first.appearance={color:'teal',emoji:'🎯'};
custom.appearance={color:'purple'};
custom.text='Sample';
custom.styles=[[0,3,{bold:true}]];
const snapshot=getSyncPayload(plan,styled);
assert.equal(JSON.stringify(cleanSyncPayload(snapshot)),JSON.stringify(snapshot));
const oldBackup=importNotebook(null,payload.notebook,styled);
assert.deepEqual(oldBackup.topics[0].appearance,first.appearance);
assert.deepEqual(oldBackup.topics.at(-1).appearance,custom.appearance);
first.appearance={};
const reset=importNotebook(null,styled,snapshot.notebook);
assert.deepEqual(structuredClone(reset.topics[0].appearance),{});
assert.deepEqual(structuredClone(reset.topics[0].board),board);
assert.equal(snapshot.notebook.topics[0].appearance.emoji,'🎯');
assert.equal(noteExcerpt(reset.topics[0]),noteExcerpt(payload.notebook.topics[0]));
console.log('Topic color and emoji validation, snapshots, old backup import and reset passed.');
