// Public Muhammad Al-Faqih timing data from MP3Quran.net, packed at build time.
// Time marks stay on this device. No MP3s are transmitted for identification.
let faqihIndex;
function faqihMarks(name,s,duration){
 if(!/^(?:m[uo]h+am+[ae]d\s+(?:al[ -]?)?fa(?:hi[qk]|q[ië]h)|محمد الفقيه)$/iu.test(name?.trim()||''))return;
 if(!faqihIndex){
  const compressed=Uint8Array.from(atob('__TIMINGS__'),c=>c.charCodeAt(0));
  const bytes=inflateNour(compressed,new Uint8Array(__TIMING_BYTES__));
  const input=new DataView(bytes.buffer,bytes.byteOffset,bytes.length);
  let pos=0;
  faqihIndex=COUNTS.map(count=>{
   const ms=input.getUint32(pos,true);pos+=4;
   if(!ms)return null;
   const boundaries={1:0};
   let sum=0;
   for(let i=2;i<=count;i++){
    sum+=input.getUint16(pos,true);pos+=2;
    boundaries[i]=sum/100
   }
   return {duration:ms/1000,boundaries}
  })
 }
 const row=faqihIndex[s-1];
 if(row&&Math.abs(duration-row.duration)<.25)return row.boundaries
}
