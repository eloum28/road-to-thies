import {audioHost,buildNourFile,studyReader} from './build-nour-file.mjs';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
const get=f=>fs.readFileSync('src/'+f,'utf8');
const hash=s=>createHash('sha256').update(s).digest('hex');
const config=JSON.parse(get('cloud-config.json'));
export {studyReader,audioHost};
export const clientSettings='const nourConfig='+JSON.stringify({url:config.url,publishableKey:config.publishableKey})+';';
export function buildNour(){
 const src=get('nour.js');
 const edition=src.match(/const nourRelease='[a-f0-9]{64}';/)[0];
 const unpack=src.slice(src.indexOf('async function nourUnpack('),src.indexOf('async function nourBook('));
 if(!unpack.startsWith('async function nourUnpack('))throw Error('Missing verifier');
 const shared=[clientSettings,edition,get('nour-sync.js'),get('nour-device.js')].join('\n');
 const scripts=[shared,studyReader,audioHost,unpack,get('nour-common.js'),get('nour-fullscreen.js'),get('nour-download.js'),get('nour-shell.js')].join('\n');
 if(/<\/script/i.test(scripts))throw Error('Unsafe script terminator');
 const css=get('workspace.css').split('/* The reader fits')[1]?.split('*/').slice(1).join('*/');
 if(!css?.includes('#nourFull'))throw Error('Missing toolbar');
 const page=get('nour-shell.html').replace('/*toolbar*/',()=>css+'\n'+get('nour-offline.css')).replace('/*reader-code*/',()=>scripts);
 const icons=JSON.parse(get('nour-icons.json'));
 const manifest=JSON.stringify({name:'Nour Quran',short_name:'Nour',id:'/nour/',scope:'/nour/',start_url:'/nour/',display:'standalone',
  theme_color:'#6746bf',background_color:'#f6f6fa',icons:[192,512].map(size=>({src:'/nour/icon-'+size+'.png',type:'image/png',sizes:size+'x'+size,purpose:'any maskable'}))});
 const worker=shared+'\n'+get('nour-sw.js').replace('__SHELL_SHA__',hash(page));
 const version=hash(page+manifest+JSON.stringify(icons)+worker).slice(0,20);
 fs.mkdirSync('dist/nour',{recursive:true});
 buildNourFile(edition.split("'")[1],config);
 fs.writeFileSync('dist/nour/index.html',page);
 fs.writeFileSync('dist/nour/manifest.webmanifest',manifest);
 fs.writeFileSync('dist/nour/sw.js',worker.replace('__VERSION__',version));
 for(const n of [192,512])fs.writeFileSync('dist/nour/icon-'+n+'.png',Buffer.from(icons[n],'base64'));
}
