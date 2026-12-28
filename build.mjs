import fs from 'node:fs';
import { build } from 'esbuild';
const get=f=>fs.readFileSync('src/'+f,'utf8');
const rich=await build({entryPoints:['src/rich-editor.js'],bundle:true,minify:true,format:'iife',platform:'browser',target:['es2022'],write:false,legalComments:'eof'});
let html=get('page.html')
 .replace('/*style*/',()=>fs.readFileSync('node_modules/quill/dist/quill.core.css','utf8')+'\n'+['style','calendar','calendar-editor','workspace','search','home','account-pin'].map(n=>get(n+'.css')).join('\n'))
 .replace('/*logic*/',()=>rich.outputFiles[0].text+'\n;'+['model','ui','views','edit','calendar-model','roadmap','search-auto','dictation','cloud-engine','pin-cache','cloud-ui','calendar','calendar-editor','budget','workspace-store','workspace','home-art','home-weather','home','account-pin','events','search'].map(f=>f==='budget'?get('budget.js').replace('/*budget-source*/',()=>JSON.stringify(get('budget.html')).replaceAll('<','\\u003c')):get(f+'.js')).join('\n'));
fs.mkdirSync('dist',{recursive:true});fs.writeFileSync('dist/index.html',html);

await build({entryPoints:['src/cloud-client.js'],bundle:true,minify:true,format:'iife',platform:'browser',target:['es2022'],outfile:'dist/cloud-client.js',legalComments:'eof'});

for(const file of ['voice-worker.js','voice-capture.js'])fs.copyFileSync('src/'+file,'dist/'+file);

// Temporary isolated browser smoke test for this change's Vercel preview.
if(process.env.VERCEL_ENV==='preview'){
 const fixture=`<script>
 (()=>{
 const id=crypto.randomUUID(), secret=crypto.randomUUID().replaceAll('-','').repeat(2);
 let enabled=false,reads=0,lease=false;
 const query=new Proxy({},{get(o,key){
  if(key==='maybeSingle')return async()=>{reads++;return {data:null,error:null}};
  return ()=>query
 }});
 window.thiesCloudClient={
  from:()=>query,
  auth:{onAuthStateChange(f){f('INITIAL_SESSION',{user:{id}})}},
  rpc(name,{p_action,p_new,p_current}){
   return {abortSignal:async()=>{
    let recovery;
    if(p_action==='lock')lease=false;
    if(p_action==='enable'||p_action==='change'){
     enabled=true;lease=true;recovery=secret.slice(0,32)
    }
    if(p_action==='unlock')lease=true;
    return {data:{enabled,unlocked:lease,cache:enabled?secret:null,lease:lease?secret:null,recovery}}
   }}
  }
 };
 addEventListener('DOMContentLoaded',async()=>{
  const find=q=>document.querySelector(q);
  const wait=async q=>{
   for(let i=0;i<120;i++){if(find(q))return find(q);await new Promise(r=>setTimeout(r,35))}
   throw Error(q)
  };
  const sample=String(crypto.getRandomValues(new Uint32Array(1))[0]).padStart(10,'0');
  const click=async q=>(await wait(q)).click();
  function inputs(text){for(const x of document.querySelectorAll('#pinForm input'))x.value=text}
  let stage='startup';
  try{
   await wait('html:not([data-tm-locked])');
   stage='settings';
   await click('[data-home-manage]');await click('[data-home-pin]');
   await wait('#pinNew');inputs(sample);
   stage='setup';
   await click('#pinForm [type=submit]');await wait('.pinCode');
   await click('#pinForm [type=submit]');await click('[data-home-lock]:not([hidden])');
   stage='lock';
   await wait('[data-tm-locked] #pinCurrent');
   if(getComputedStyle(find('#tmHeader')).visibility!=='hidden')throw Error();
   stage='unlock';
   inputs(sample);await click('#pinForm [type=submit]');await wait('html:not([data-tm-locked])');
   stage='change';
   await click('[data-home-manage]');await click('[data-home-pin]');await wait('#pinNew');
   inputs('0'+sample);find('#pinCurrent').value=sample;
   await click('#pinForm [type=submit]');await wait('.pinCode');await click('#pinForm [type=submit]');
   await click('[data-home-lock]:not([hidden])');await wait('#pinCurrent');
   stage='PASS';
  }catch{}
  document.title='UI test '+stage;
  const form=find('#pinForm');
  if(form){form.inert=true;form.querySelectorAll('input').forEach(i=>i.value='');form.querySelector('.pinBrand').textContent='TM Home · Test '+stage}
  else document.body.textContent='Test stopped at '+stage;
 });
 })();
 </script>`;
 fs.writeFileSync('dist/account-check.html',html.replace('<script data-hosted src="cloud-client.js"></script>',()=>fixture));
}
