import fs from 'node:fs';
import { build } from 'esbuild';
const get=f=>fs.readFileSync('src/'+f,'utf8');
let html=get('page.html')
 .replace('/*style*/',()=>get('style.css'))
 .replace('/*logic*/',()=>['model','ui','views','edit','roadmap','dictation','cloud-engine','cloud-ui','events'].map(f=>get(f+'.js')).join('\n'));
fs.mkdirSync('dist',{recursive:true});fs.writeFileSync('dist/index.html',html);

await build({entryPoints:['src/cloud-client.js'],bundle:true,minify:true,format:'iife',platform:'browser',target:['es2022'],outfile:'dist/cloud-client.js',legalComments:'eof'});
