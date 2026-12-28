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

// Temporary browser smoke check with an isolated preview account and no cloud connection.
if(process.env.VERCEL_ENV==='preview'){
 const fixture=`<script>
 (()=>{
 const id=crypto.randomUUID(), secret=crypto.randomUUID().replaceAll('-','').repeat(2);
 let minutes=15;
 const query=new Proxy({},{get(o,k){
  if(k==='maybeSingle')return async()=>({data:null,error:null});
  return ()=>query
 }});
 window.thiesCloudClient={
  from:()=>query,auth:{onAuthStateChange(f){f('INITIAL_SESSION',{user:{id}})}},
  rpc(name,{p_action,p_new,p_lease}){
   return {abortSignal:async()=>{
    if(p_action==='timeout'&&p_lease===secret)minutes=Number(p_new);
    return {data:{enabled:true,unlocked:p_action!=='status',idle_minutes:minutes,cache:secret,lease:secret}}
   }}
  }
 };
 addEventListener('DOMContentLoaded',async()=>{
  const find=q=>document.querySelector(q);
  const wait=async q=>{
   for(let i=0;i<100;i++){if(find(q))return find(q);await new Promise(r=>setTimeout(r,35))}
   throw Error(q)
  };
  const click=async q=>(await wait(q)).click();
  const testSubmit=async()=>{
   const el=await wait('#pinCurrent');
   el.value=String(crypto.getRandomValues(new Uint32Array(1))[0]).padStart(10,'0');
   find('#pinForm').requestSubmit();
  };
  let stage='unlock';
  try{
   await testSubmit();
   await wait('html:not([data-tm-locked])');
   stage='customize';
   await click('[data-home-manage]');await click('[data-home-timeout]');
   stage='preset';
   await click('[data-minutes="30"]');
   if(find('#pinMinutes').value!=='30')throw Error();
   stage='save';
   await testSubmit();
   await wait('#pinDialog:not([open])');
   await click('[data-home-manage]');
   if(find('#tmIdleLabel').textContent!=='30 minutes')throw Error();
   await click('[data-home-timeout]');
   if(find('#pinMinutes').value!=='30')throw Error();
   stage='PASS';
  }catch{}
  document.title='Auto-lock UI test '+stage;
  const form=find('#pinForm');
  if(form){form.inert=true;form.querySelector('.pinBrand').textContent='TM Home · UI test '+stage}
  else document.body.textContent='Test stopped at '+stage;
 });
 })();
 </script>`;
 fs.writeFileSync('dist/idle-check.html',html.replace('<script data-hosted src="cloud-client.js"></script>',()=>fixture));
}
