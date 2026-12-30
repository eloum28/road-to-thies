import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const code=readFileSync('src/tm-budget.js','utf8');
const ctx=vm.createContext({crypto,TextEncoder,window:{tmPin:{}},document:{documentElement:{hasAttribute:()=>false}},
 cloudUser:{id:'owner'},tmBudgetLink:()=>'/private'});
vm.runInContext(code,ctx);
const {tmBudgetJournal,tmBudgetUnlocked,tmBudgetDocument}=ctx;
assert.equal(tmBudgetUnlocked('owner'),true);
assert.equal(tmBudgetUnlocked('someone-else'),false);
ctx.document.documentElement.hasAttribute=()=>true;
assert.equal(tmBudgetUnlocked('owner'),false);
await assert.rejects(tmBudgetDocument('tampered'),/Unknown budget release/);
await assert.rejects(tmBudgetDocument(null),/Missing budget app/);
assert.doesNotMatch(code,/localStorage|sessionStorage|window\.open|allow-same-origin|allow-popups/);

const read={op:'read',after:0},change={type:'sample',value:{key:'demo',items:[2,3]}};
const entry={op:'append',nonce:'example-1',base:0,change};
let unlocked=true,db={revision:1,payload:{format:1,entries:[]}},drop=false;
const transport={
 async read(rev){return db.revision>rev?structuredClone(db):null},
 async write(payload,revision){
  if(revision!==db.revision)return null;
  db={revision:revision+1,payload:structuredClone(payload)};
  if(drop)throw Error('lost reply');
  return {revision:db.revision};
 }
};
const a=tmBudgetJournal(transport,()=>unlocked),b=tmBudgetJournal(transport,()=>unlocked);
assert.equal((await a(read)).data.entries.length,0);
const race=await Promise.all([a(entry),b({...entry,nonce:'another'})]);
assert.deepEqual(race.map(r=>r.status).sort(),[200,409]);
assert.equal(db.payload.entries.length,1);
const winner=db.payload.entries[0].nonce;
assert.equal((await b({...entry,nonce:winner,change:{value:{items:[2,3],key:'demo'},type:'sample'}})).status,200);
assert.equal((await a({...entry,nonce:winner,change:{type:'different'}})).status,409);
assert.equal((await a({...entry,nonce:winner,base:1})).status,200);
assert.equal(db.payload.entries.length,1);
drop=true;
const second={...entry,nonce:'second',base:1};
await assert.rejects(a(second),/lost reply/);
drop=false;
assert.equal((await a(second)).data.seq,2);
assert.equal(db.payload.entries.length,2);
assert.equal((await b({...read,after:1})).data.entries[0].nonce,'second');
await assert.rejects(a({...entry,base:2,nonce:'bad nonce'}));
await assert.rejects(a({...entry,base:2,nonce:'large',change:{type:'sample',data:'x'.repeat(90000)}}));
await assert.rejects(a({...read,after:3}));
await assert.rejects(tmBudgetJournal({read:async()=>null},()=>true)(entry),/Missing journal/);
await assert.rejects(tmBudgetJournal({read:async()=>({revision:1,payload:{format:1,entries:[{}]}})},()=>true)(read),/Invalid journal/);
const large=Array.from({length:251},(_,i)=>({...db.payload.entries[0],nonce:String(i),seq:i+1}));
const paged=tmBudgetJournal({read:async()=>({revision:2,payload:{format:1,entries:large}})},()=>true);
assert.equal((await paged(read)).data.more,true);
assert.equal((await paged({...read,after:250})).data.entries.length,1);
const interrupted=tmBudgetJournal({...transport,async read(){unlocked=false;return db}},()=>unlocked);
await assert.rejects(interrupted({...entry,nonce:'last',base:2}),/closed/);
await assert.rejects(a(read),/closed/);
assert.equal(db.payload.entries.length,2);
console.log('Notebook budget isolation, release pinning, pagination, retries and concurrent saves passed.');
