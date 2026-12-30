// Obtain the public annotation at build time only. The reader never contacts
// these hosts. Keep every source byte (including the notices and CRLFs).
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {deflateRawSync,inflateRawSync} from 'node:zlib';
const digest=value=>createHash('sha256').update(value).digest('hex');
const expected='a1d12923815341face765083805d2148ed2d9f5cc3f7d6665219d887675d8c46';
const mirrors=[
 'taziksh/quran-frequencies/079cdc74cd494ec1b35011363288d80cae047c51/data',
 'bnjasim/quranic-corpus/74416e4881d79e09713c170c7234226cb1785555',
 'q-ran/quran/bb97fe4b03e5a923aab0491f3d917c3c5f94f1fc/sources/1.0'
];
async function source(){
 if(process.env.NOUR_QAC_FILE)return readFile(process.env.NOUR_QAC_FILE);
 for(const path of mirrors){
  try{
   const url='https://raw.githubusercontent.com/'+path+'/quranic-corpus-morphology-0.4.txt';
   const response=await fetch(url,{signal:AbortSignal.timeout(15000),redirect:'error'});
   if(!response.ok)continue;
   const bytes=Buffer.from(await response.arrayBuffer());
   if(digest(bytes)===expected)return bytes;
  }catch{/* Retry the same pinned content from another mirror. */}
 }
 throw Error('Cannot verify Quranic Arabic Corpus 0.4. Supply an original copy using NOUR_QAC_FILE.');
}
const bytes=await source();
if(digest(bytes)!==expected)throw Error('Incorrect QAC edition');
const raw=bytes.toString('utf8');
const starts=Array.from({length:114},(_,i)=>raw.indexOf('\n('+(i+1)+':1:1:1)')+1);
const header=raw.slice(0,starts[0]);
const chapters=starts.map((start,i)=>{
 if(!start||start<=(starts[i-1]||0))throw Error('Missing chapter');
 const part=Buffer.from(raw.slice(start,starts[i+1]));
 const packed=deflateRawSync(part,{level:9});
 return [part.length,packed.toString('base64')];
});
const restored=Buffer.concat([Buffer.from(header),...chapters.map(([,text])=>inflateRawSync(Buffer.from(text,'base64')))]);
if(!restored.equals(bytes))throw Error('Incomplete morphology pack');
export const wordPack='const nourMorphData='+JSON.stringify([header,chapters]).replaceAll('<','\\u003c')+';\n';
export const wordPackHash=digest(wordPack);

