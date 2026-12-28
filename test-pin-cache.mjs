import assert from 'node:assert/strict';
import {webcrypto} from 'node:crypto';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const script=readFileSync('src/pin-cache.js','utf8')+'\npinCache';
const data=new Map();
let full=false,blocked=false;
const localStorage={
 getItem(name){if(blocked)throw Error('Unavailable');return data.get(name)??null},
 setItem(name,value){if(full||blocked)throw Error('Quota');data.set(name,value)},
 removeItem(name){data.delete(name)}
};
const cache=()=>vm.runInNewContext(script,{
 storeKey:'test',localStorage,crypto:webcrypto,TextEncoder,TextDecoder,atob,btoa
});
const tab=cache(),other=cache();
const names=['account','mybudget','workspace','home-links'].map(scope=>'test.'+scope+'.me');
const [notes,budget,apps,links]=names;
const key=webcrypto.getRandomValues(new Uint8Array(32));
const secret=Buffer.from(key).toString('hex');
const guest='test.mybudget.guest',second='test.account.two';
const value=JSON.stringify({dirty:true,title:'Thiès 🔐 مرحبا',body:'αβγ'.repeat(100000)});
const original=[value,'budget','apps','links'];
names.forEach((name,i)=>data.set(name,original[i]));
data.set(second,'separate account');
tab.setItem(guest,'local');
await tab.open('me',null);
await other.open('me',null);
assert.equal(tab.getItem(notes),value);
await tab.open('me',secret);
assert.throws(()=>other.setItem(notes,'older unprotected tab'));
assert.throws(()=>other.removeItem(notes));
assert.equal(tab.busy,false);
assert.equal(tab.failed,false);
names.forEach((name,i)=>{
 assert.equal(tab.getItem(name),original[i]);
 assert.ok(!data.get(name).includes(original[i]));
 assert.ok(!data.get(name).includes(secret));
});
assert.equal(tab.getItem(guest),'local');
assert.equal(data.get(second),'separate account');
assert.throws(()=>tab.setItem(second,'stale'));
tab.close();
assert.throws(()=>tab.getItem(notes));
assert.throws(()=>tab.setItem(notes,'stale'));
await tab.open('me',secret);
assert.equal(tab.getItem(notes),value);

// A repeated value receives a fresh nonce after an intervening write.
const prior=data.get(budget);
tab.setItem(budget,'edit');
assert.equal(tab.busy,true);
assert.equal(tab.getItem(budget),'edit');
await tab.flush();
tab.setItem(budget,'budget');
await tab.flush();
assert.notEqual(data.get(budget),prior);
tab.setItem(notes,'earlier');
tab.setItem(notes,value);
await tab.flush();
tab.setItem(apps,'pending');
await Promise.resolve(); // start WebCrypto before the removal
tab.removeItem(apps);
tab.close();
await tab.flush();
assert.equal(data.has(apps),false);
await tab.open('me',secret);
assert.equal(tab.getItem(notes),value);

// Neither missing keys nor damaged or misplaced ciphertext overwrite the local copy.
const saved=new Map(data);
await assert.rejects(other.open('me',null));
await assert.rejects(other.open('me','01'.repeat(32)));
assert.deepEqual(data,saved);
data.set(apps,'unconverted');
data.set(links,data.get(notes));
await assert.rejects(other.open('me',secret));
assert.equal(data.get(apps),'unconverted');
data.set(links,saved.get(links).slice(0,-4));
await assert.rejects(other.open('me',secret));
data.set(links,saved.get(links));

// A failed migration leaves the original in place. The next save can recover.
full=true;
await other.open('me',secret);
assert.equal(other.failed,true);
await assert.rejects(other.flush());
assert.equal(data.get(apps),'unconverted');
assert.equal(other.getItem(apps),'unconverted');
full=false;
other.setItem(apps,'unconverted');
await other.flush();
assert.equal(other.failed,false);
assert.notEqual(data.get(apps),'unconverted');

// A stale tab cannot overwrite a more recent save or remove it on sign-out.
other.setItem(links,'newer');
await other.flush();
const newer=data.get(links);
tab.setItem(links,'older');
await assert.rejects(tab.flush());
assert.throws(()=>tab.removeItem(links));
assert.equal(data.get(links),newer);
tab.close();
await tab.open('me',secret);
assert.equal(tab.getItem(links),'newer');
const stale=tab.open('me',secret);
await tab.open('two',null);
await assert.rejects(stale);
assert.equal(tab.getItem(second),'separate account');
assert.throws(()=>tab.getItem(notes));
blocked=true;
await tab.open('two',null);
assert.throws(()=>tab.setItem(second,'cannot save'));
assert.throws(()=>tab.getItem(second));
console.log('Account cache tests passed for migration, encryption, recovery, isolation and concurrent writes.');
