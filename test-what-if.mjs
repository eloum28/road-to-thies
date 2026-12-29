import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {webcrypto as crypto} from 'node:crypto';

const src=readFileSync('src/what-if.js','utf8');
const url='https://tm-what-if-notes.example.chatgpt.site/';
const link={group:'Quick',url};
const ctx={
 sym:{},window:{tmPin:{locked:false}},cloudUser:{id:'one'},homeState:{id:'one'},
 homeLinks:()=>[link],crypto,TextEncoder,view:'roadmap',
 document:{documentElement:{hasAttribute:()=>false}},$:()=>null
};
vm.runInNewContext(src,ctx);
assert.equal(ctx.whatIfLink(),url);
for(const bad of [url+'path',url+'?code=123',url.replace('https:', 'http:'),url.slice(0,-1)+'.example.org/']){
 ctx.homeLinks=()=>[{...link,url:bad}];
 assert.equal(ctx.whatIfLink(),'');
}
ctx.homeLinks=()=>[{...link,group:'News'}];
assert.equal(ctx.whatIfLink(),'');
ctx.homeLinks=()=>[link];
ctx.homeState.id='another';
assert.equal(ctx.whatIfLink(),'');
ctx.homeState.id='one';
ctx.window.tmPin.locked=true;
await ctx.openWhatIf(); // Must return before touching the editor or making a request.
ctx.window.tmPin=null;
assert.equal(ctx.whatIfLink(),'');
ctx.cloudUser=null;
assert.equal(ctx.whatIfLink(),'');
await assert.rejects(ctx.whatIfDocument('<script>unverified</script>'),/Unknown calculator/);
await assert.rejects(ctx.whatIfDocument(null),/Invalid calculator/);
assert.doesNotMatch(src,/allow-same-origin|access_token|localStorage|sessionStorage|\.write\(/);
assert.match(src,/setAttribute\('sandbox','allow-scripts'\)/);
console.log('Notebook calculator account, bookmark, release and frame checks passed.');
