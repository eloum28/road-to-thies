import fs from 'node:fs';
const get=f=>fs.readFileSync('src/'+f,'utf8');
let html=get('page.html')
 .replace('/*fonts*/',()=>get('fonts.css'))
 .replace('/*style*/',()=>get('style.css'))
 .replace('<!--licenses-->',()=>get('licenses.html'))
 .replace('/*logic*/',()=>['model','ui','views','edit','roadmap','events'].map(f=>get(f+'.js')).join('\n'))
 .replace('THIES_ART',()=> 'data:image/webp;base64,'+fs.readFileSync('src/thies.webp').toString('base64'));
fs.mkdirSync('dist',{recursive:true});fs.writeFileSync('dist/index.html',html);
