// Keep the expanded recording controls and timing data within the download
// size limit enforced by older open readers.
import {readFileSync} from 'node:fs';
import {deflateRawSync} from 'node:zlib';
import {transformSync} from 'esbuild';
const read=name=>readFileSync('src/nour-'+name,'utf8');
const compact=source=>transformSync(source,{charset:'utf8',target:'es2022',minify:true}).code;
const index=JSON.parse(read('audio-index.json'));
const voices=JSON.parse(read('voices.json'));
const files=JSON.parse(read('audio-files.json'));
for(const names of Object.values(files)){
 if(names.length!==114||names.some((name,i)=>Number(name.match(/^\d+/)?.[0])!==i+1||/[<>/\\]/.test(name)||!name.endsWith('.mp3')))throw Error('Invalid audio filenames');
}
const ids=new Set();
for(const [id,name,group,provider,folder] of voices){
 if(ids.has(id)||!/^[a-z][a-z-]+$/.test(id)||!name||group<1||group>5||
    !['every','enc','translation','clip','opus','duo','full','radio','archive'].includes(provider)||
    !/^[a-zA-Z0-9_/-]*$/.test(folder))throw Error('Invalid reciter '+id);
 ids.add(id)
}
if(!['husary','mishary','walk','dual'].every(id=>ids.has(id)))throw Error('Incomplete audio catalogue');
const timings=JSON.parse(read('faqih.json'));
if(timings.length!==114)throw Error('Incomplete timing index');
const times=[];
for(const [i,data] of timings.entries()){
 if(!data){times.push(0,0);continue}
 const [duration,bounds]=data;
 if(bounds.length!==index.surahs[i][2].length||bounds[0]!==0)throw Error('Invalid timing table');
 // Track length in ms, followed by 10 ms deltas between adjacent
 // boundaries. Round absolute times first to avoid cumulative drift.
 times.push(duration&65535,duration>>>16);
 for(let v=1;v<bounds.length;v++){
  const delta=Math.round(bounds[v]/10)-Math.round(bounds[v-1]/10);
  if(!Number.isInteger(delta)||delta<1||delta>65535)throw Error('Invalid interval');
  times.push(delta)
 }
}
const raw=Buffer.alloc(times.length*2);
times.forEach((value,i)=>raw.writeUInt16LE(value,i*2));
const data=deflateRawSync(raw,{level:9}).toString('base64');
const timingCode=read('faqih.js').replace('__TIMING_BYTES__',String(raw.length)).replace('__TIMINGS__',data);
// The recording index has a byte per verse for the number of words.
for(const row of index.surahs){
 if(row[2].some(n=>!Number.isInteger(n)||n<1||n>255))throw Error('Invalid word count');
 row[2]=Buffer.from(row[2]).toString('base64')
}
// The standalone reader already has an inflater for offline study data.
export function packedText(text){
 const bytes=Buffer.from(text);
 const encoded=deflateRawSync(bytes,{level:9}).toString('base64');
 return `new TextDecoder().decode(inflateNour(Uint8Array.from(atob('${encoded}'),c=>c.charCodeAt(0)),new Uint8Array(${bytes.length})))`
}
const catalog=JSON.stringify([voices,files]);
const hostCode=';\nconst nourRecordingIndex='+JSON.stringify(index)+';\n'+
 'for(const row of nourRecordingIndex.surahs)row[2]=Array.from(atob(row[2]),x=>x.charCodeAt(0));\n'+
 compact(['audio-source','reciter-host','verse-host','audio-host'].map(x=>read(x+'.js')).join('\n'));
const prefix='const [nourVoices,nourAudioFiles]=';
export const audioHost=prefix+catalog+hostCode;
export const portableAudioHost=prefix+'JSON.parse('+packedText(catalog)+')'+hostCode;
export const audioUI=compact([read('audio-ui.js'),read('reciter-ui.js'),timingCode,read('range-player.js'),read('picker.js'),read('range.js')].join('\n'));
