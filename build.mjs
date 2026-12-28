import fs from 'node:fs';
import { build } from 'esbuild';
const get=f=>fs.readFileSync('src/'+f,'utf8');
const rich=await build({entryPoints:['src/rich-editor.js'],bundle:true,minify:true,format:'iife',platform:'browser',target:['es2022'],write:false,legalComments:'eof'});
let html=get('page.html')
 .replace('/*style*/',()=>fs.readFileSync('node_modules/quill/dist/quill.core.css','utf8')+'\n'+['style','calendar','calendar-editor','workspace','search','home','account-pin'].map(n=>get(n+'.css')).join('\n'))
 .replace('/*logic*/',()=>rich.outputFiles[0].text+'\n;'+['model','ui','views','edit','calendar-model','roadmap','search-auto','dictation','cloud-engine','pin-cache','cloud-ui','calendar','calendar-editor','budget','workspace-store','workspace','home-art','home-cities','home-weather','home','account-pin','events','search'].map(f=>f==='budget'?get('budget.js').replace('/*budget-source*/',()=>JSON.stringify(get('budget.html')).replaceAll('<','\\u003c')):get(f+'.js')).join('\n'));
fs.mkdirSync('dist',{recursive:true});fs.writeFileSync('dist/index.html',html);

await build({entryPoints:['src/cloud-client.js'],bundle:true,minify:true,format:'iife',platform:'browser',target:['es2022'],outfile:'dist/cloud-client.js',legalComments:'eof'});

for(const file of ['voice-worker.js','voice-capture.js'])fs.copyFileSync('src/'+file,'dist/'+file);

// Preview only. Isolate the smoke test from all real accounts.
if(process.env.VERCEL_ENV==='preview'){
 const fixture=`<script>
 (()=>{
 const id=crypto.randomUUID(), secret=crypto.randomUUID().replaceAll('-','').repeat(2);
 const query=new Proxy({},{get(o,k){
  if(k==='maybeSingle')return async()=>({data:null,error:null});
  return ()=>query
 }});
 const sample=String(crypto.getRandomValues(new Uint32Array(1))[0]).padStart(10,'0').slice(-4);
 window.thiesCloudClient={
  from:()=>query,auth:{onAuthStateChange(f){f('INITIAL_SESSION',{user:{id}})}},
  rpc(name,{p_action,p_current}){return {abortSignal:async()=>{
    if(p_action==='unlock'&&p_current!==sample)return {data:{error:'incorrect'}};
    return {data:{enabled:true,unlocked:p_action!=='status',idle_minutes:15,cache:secret,lease:secret}}
   }}
  }
 };
 addEventListener('DOMContentLoaded',async()=>{
  const find=q=>document.querySelector(q);
  const wait=async q=>{for(let i=0;i<100;i++){if(find(q))return find(q);await new Promise(r=>setTimeout(r,35))}throw Error(q)};
  let stage='unlock';
  try{
   await wait('#pinCurrent');
   if(find('input[type=password]'))throw Error();
   for(const digit of sample)find('[data-key="'+digit+'"]').click();
   if(find('#pinCurrentMask').textContent!=='••••')throw Error();
   find('#pinSubmit').click();
   await wait('html:not([data-tm-locked])');stage='lock';
   (await wait('[data-home-lock]:not([hidden])')).click();
   await wait('[data-tm-locked] #pinCurrent');
   stage='keyboard';
   for(const digit of sample)find('#pinCurrent').dispatchEvent(new KeyboardEvent('keydown',{key:digit,bubbles:true}));
   find('#pinCurrent').dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}));
   await wait('html:not([data-tm-locked])');stage='relock';
   (await wait('[data-home-lock]:not([hidden])')).click();
   await wait('[data-tm-locked] #pinCurrent');
   if(find('#pinCurrentMask').textContent||find('#pinForm input'))throw Error();
   stage='PASS';
  }catch{}
  document.title='Keypad test '+stage;
  const form=find('#pinForm');
  if(form){form.inert=true;form.querySelector('.pinBrand').textContent='TM Home · UI test '+stage}
  else document.body.textContent='Test stopped at '+stage;
  parent.postMessage('Keypad test '+stage,location.origin);
 });
 })();
 </script>`;
 fs.writeFileSync('dist/keypad-check.html',html.replace('<script data-hosted src="cloud-client.js"></script>',()=>fixture));
 fs.writeFileSync('dist/phone-check.html','<!doctype html><meta charset="utf-8"><title>Keypad check</title><h3>Testing</h3><iframe style="pointer-events:none" tabindex="-1" width="360" height="670" src="/keypad-check.html"></iframe><script>addEventListener("message",e=>{if(e.origin===location.origin&&String(e.data).startsWith("Keypad test "))document.querySelector("h3").textContent=e.data})</script>');
}
