import {clientSettings,buildNour,studyReader,audioHost} from './build-nour.mjs';
import fs from 'node:fs';
import { build } from 'esbuild';
const get=f=>fs.readFileSync('src/'+f,'utf8');
const rich=await build({entryPoints:['src/rich-editor.js'],bundle:true,minify:true,format:'iife',platform:'browser',target:['es2022'],write:false,legalComments:'eof'});
const move=await build({entryPoints:['src/move-planner.tsx'],bundle:true,jsx:'automatic',minify:true,format:'iife',platform:'browser',target:['es2022'],write:false,legalComments:'eof',loader:{'.css':'text','.webp':'dataurl'}});
const calculator=get('what-if-scenarios.js').replace('/*scenario-style*/',()=>JSON.stringify(get('what-if-scenarios.css')))+'\n'+get('what-if-frame.js');
let html=get('page.html')
 .replace('/*style*/',()=>fs.readFileSync('node_modules/quill/dist/quill.core.css','utf8')+'\n'+['style','nour-offline','investment','calendar','calendar-editor','workspace','search','home','account-pin','solar','freeform','table-editor'].map(n=>get(n+'.css')).join('\n'))
 .replace('/*logic*/',()=>move.outputFiles[0].text+'\n;'+rich.outputFiles[0].text+'\n;'+clientSettings+'\n'+audioHost+'\n'+studyReader+'\n'+['model','ui','investment','investment-view','views','edit','calendar-model','move-store','free-ink','free-model','roadmap','freeform','search-auto','dictation','cloud-engine','pin-cache','cloud-ui','calendar','calendar-editor','budget','workspace-store','workspace','home-art','home-cities','home-weather','home','solar','what-if-sync','what-if','tm-budget','nour-sync','nour-device','nour-common','nour-fullscreen','nour-download','nour-offline','nour','royal','account-pin','events','search'].map(f=>f==='what-if'?get('what-if.js').replace('/*what-if-frame*/',()=>JSON.stringify(calculator).replaceAll('<','\\u003c')):f==='solar'?get('solar.js').replace('/*solar-frame*/',()=>JSON.stringify(get('solar-frame.js')).replaceAll('<','\\u003c')):f==='budget'?get('budget.js').replace('/*budget-source*/',()=>JSON.stringify(get('budget.html')).replaceAll('<','\\u003c')):get(f+'.js')).join('\n'));
fs.mkdirSync('dist',{recursive:true});fs.writeFileSync('dist/index.html',html);

await build({entryPoints:['src/cloud-client.js'],bundle:true,minify:true,format:'iife',platform:'browser',target:['es2022'],outfile:'dist/cloud-client.js',legalComments:'eof'});

for(const file of ['voice-worker.js','voice-capture.js'])fs.copyFileSync('src/'+file,'dist/'+file);

buildNour();
