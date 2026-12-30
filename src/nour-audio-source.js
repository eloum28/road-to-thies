// QuranHive Word-by-Word Audio Dataset, © QuranHive, CC BY 4.0.
// The index pins this exact ZIP layout. Read only requested byte ranges.
function nourAudioSource(index){
 const root='https://huggingface.co/datasets/quranhive/quran_word_by_word_audio/resolve/'+index.revision+'/';
 const archiveSize=1571986326,limit=8*1024*1024,clipLimit=256*1024;
 const decoder=new TextDecoder(),name=id=>'qh-quran-word-audio-files/'+id+'.mp3';
 const pad=n=>String(n).padStart(3,'0');
 function check(ok){if(!ok)throw Error('integrity')}
 function chapter(s){
  check(Number.isInteger(s)&&s>=1&&s<=114&&index.surahs[s-1]);
  return index.surahs[s-1]
 }
 async function verified(buffer,length,hash){
  check(buffer instanceof ArrayBuffer&&buffer.byteLength===length);
  const bytes=new Uint8Array(await crypto.subtle.digest('SHA-256',buffer));
  check(Array.from(bytes,x=>x.toString(16).padStart(2,'0')).join('')===hash);
  return buffer
 }
 // Cap the read even if the remote server ignores Range or the archive
 // contains a compressed entry that expands past its advertised length.
 async function exact(stream,length){
  const reader=stream.getReader(),out=new Uint8Array(length);
  let n=0;
  try{
   for(;;){
    const {value,done}=await reader.read();
    if(done)break;
    check(n+value.byteLength<=length);
    out.set(value,n);n+=value.byteLength
   }
   check(n===length);
   return out.buffer
  }finally{reader.cancel().catch(()=>{})}
 }
 async function request(path,length,signal,span){
  check(length>0&&length<=limit);
  const ctrl=new AbortController(),abort=()=>ctrl.abort();
  const timer=setTimeout(abort,60000);
  signal?.addEventListener('abort',abort,{once:true});
  try{
   if(signal?.aborted)throw Error('network');
   const r=await fetch(root+path,{headers:span?{Range:'bytes='+span}:{},
    signal:ctrl.signal,credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store'});
   if(!r.ok||!r.body)throw Error('network');
   check(!r.url||r.url.startsWith('https://'));
   if(span)check(r.status===206&&r.headers.get('content-range')==='bytes '+span+'/'+archiveSize);
   else check(r.status===200);
   const size=r.headers.get('content-length');
   check(size===null||Number(size)===length);
   return await exact(r.body,length)
  }catch(e){
   ctrl.abort();
   if(e?.message==='integrity')throw e;
   throw Error('network')
  }finally{clearTimeout(timer);signal?.removeEventListener('abort',abort)}
 }
 async function range(start,end,signal){
  check(Number.isSafeInteger(start)&&Number.isSafeInteger(end)&&start>=0&&end<=archiveSize);
  return request('qh-quran-word-audio-files.zip',end-start,signal,start+'-'+(end-1))
 }
 async function directory(s,signal){
  const [,,,start,end]=chapter(s);
  return range(start,end,signal)
 }
 async function parse(s,buffer){
  const [base,last,counts,from,to,hash]=chapter(s);
  await verified(buffer,to-from,hash);
  const view=new DataView(buffer),records=[];
  let at=0,start=base;
  // The pinned archive has fixed 111-byte central entries, 103-byte local
  // headers (including the filename) and signed 16-byte data descriptors.
  for(let v=1;v<=counts.length;v++){
   if(s===1&&v===1)continue; // The opening four recordings are separate.
   for(let w=1;w<=counts[v-1];w++){
    const id=pad(s)+'_'+pad(v)+'_'+pad(w);
    check(at+111<=to-from&&view.getUint32(at,true)===0x02014b50);
    check(view.getUint16(at+8,true)===8&&view.getUint16(at+10,true)===8);
    check(view.getUint16(at+28,true)===41&&view.getUint16(at+30,true)===24&&view.getUint16(at+32,true)===0);
    check(view.getUint32(at+42,true)===start&&decoder.decode(new Uint8Array(buffer,at+46,41))===name(id));
    const crc=view.getUint32(at+16,true),compressed=view.getUint32(at+20,true),size=view.getUint32(at+24,true);
    const end=start+103+compressed+16;
    check(size>0&&size<=clipLimit&&compressed>0&&compressed<=clipLimit&&end<=last);
    records.push({id,start,end,size,crc});
    start=end;at+=111
   }
  }
  check(at===to-from&&start===last);
  return records
 }
 const table=Uint32Array.from({length:256},(_,n)=>{
  for(let i=0;i<8;i++)n=(n>>>1)^((n&1)?0xedb88320:0);
  return n
 });
 async function unpack({id,start,end,size,crc},buffer){
  check(buffer instanceof ArrayBuffer&&buffer.byteLength===end-start&&end-start>119&&size>0&&size<=clipLimit);
  const h=new DataView(buffer),tail=buffer.byteLength-16;
  check(h.getUint32(0,true)===0x04034b50&&h.getUint16(6,true)===8&&h.getUint16(8,true)===8);
  check(h.getUint16(26,true)===41&&h.getUint16(28,true)===32&&decoder.decode(new Uint8Array(buffer,30,41))===name(id));
  check(h.getUint32(tail,true)===0x08074b50&&h.getUint32(tail+4,true)===crc);
  check(h.getUint32(tail+8,true)===tail-103&&h.getUint32(tail+12,true)===size);
  try{
   const compressed=new Blob([new Uint8Array(buffer,103,tail-103)]);
   const raw=await exact(compressed.stream().pipeThrough(new DecompressionStream('deflate-raw')),size);
   let sum=0xffffffff;
   for(const byte of new Uint8Array(raw))sum=table[(sum^byte)&255]^(sum>>>8);
   check((~sum>>>0)===crc);
   return raw
  }catch{throw Error('integrity')}
 }
 function info(id){
  check(typeof id==='string'&&/^\d{3}_\d{3}_\d{3}$/.test(id)&&Object.hasOwn(index.extra,id));
  return index.extra[id]
 }
 async function verify(id,buffer){return verified(buffer,...info(id))}
 async function extra(id,signal){
  const [length]=info(id);
  const path=(id.startsWith('001_001_')?'':'fixes/')+id+'.mp3';
  return verify(id,await request(path,length,signal))
 }
 return {directory,parse,range,unpack,extra,verify}
}
