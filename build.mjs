import fs from 'node:fs';
const get=f=>fs.readFileSync('src/'+f,'utf8');
let html=get('page.html')
 .replace('/*style*/',()=>get('style.css'))
 .replace('/*logic*/',()=>['model','ui','views','edit','roadmap','dictation','events'].map(f=>get(f+'.js')).join('\n'));
fs.mkdirSync('dist',{recursive:true});fs.writeFileSync('dist/index.html',html);
