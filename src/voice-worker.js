// Dedicated worker. Fetch fixed public assets before recording. No audio or
// search text is sent to the model hosts. Verify both downloads and cache hits.
const runtime='https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1/dist/';
const weights='https://huggingface.co/onnx-community/whisper-tiny/resolve/ff4177021cc41f7db950912b73ea4fdf7d01d8e7/';
const files={
 "transformers.min.js": [
  888173,
  "qlACtw54l5jaJj9fmcYr0+j80MEZJYpJPEDBgGSDZfo="
 ],
 "ort-wasm-simd-threaded.jsep.mjs": [
  44484,
  "CPuG7EM8eL+wMsXYSmi46OWo2BJo+jniQxQXmldnpbk="
 ],
 "ort-wasm-simd-threaded.jsep.wasm": [
  21596019,
  "xGZV6KlK/EUzjUyyuEBHX4jlAS1SRQmRblBQecAL+jk="
 ],
 "config.json": [
  2243,
  "Rq7qCkBq++tWP8jlnKEGCSA99Cma9qg/c3Uv7zae/S0="
 ],
 "generation_config.json": [
  3772,
  "9cZ+Wk9xAvjLTQWLyV2idrvBnu7JlyZ8O7DyXvaPrNE="
 ],
 "preprocessor_config.json": [
  339,
  "pqdtKMk+2yc2aeueCwY2or3bsScsMmHke3ym39usG40="
 ],
 "tokenizer.json": [
  2480466,
  "J/xHa/5/FymUgL4ic/wGCOTVqZq6KrXexTdLRILRpWY="
 ],
 "tokenizer_config.json": [
  282683,
  "KkxCgc+fUaxszEBv3HEaCHr+ZTD2cfp7gJU+3EmCdc4="
 ],
 "onnx/decoder_model_merged_quantized.onnx": [
  30719241,
  "JegHqWK2NJNW0OpdDf5TC35b8OKkhK7KA1nQMUP63dM="
 ],
 "onnx/encoder_model_quantized.onnx": [
  10124990,
  "KvSkFMpHqjD2EkYBfl/oKwqNIpKB0SVbpmaip/a4TRk="
 ]
};
let cache,loaded=0,engine;
const total=Object.values(files).reduce((n,[size])=>n+size,0);
async function asset(name){
 const [size,digest]=files[name];
 const url=(name.endsWith('.json')||name.endsWith('.onnx')?weights:runtime)+name;
 const hit=await cache?.match(url);
 const res=hit||await fetch(url,{credentials:'omit',referrerPolicy:'no-referrer'});
 if(!res.ok)throw Error('Speech file unavailable');
 const data=await res.arrayBuffer();
 const hash=await crypto.subtle.digest('SHA-256',data);
 if(data.byteLength!==size||btoa(String.fromCharCode(...new Uint8Array(hash)))!==digest){
  if(hit)await cache.delete(url);
  throw Error('Invalid speech file');
 }
 if(!hit&&cache)try{await cache.put(url,new Response(data))}catch{}
 loaded+=size;
 postMessage({type:'loading',percent:Math.floor(100*loaded/total)});
 return data;
}
async function prepare(){
 try{cache=await caches.open('workspace-voice-v1')}catch{}
 const data=new Map();
 await Promise.all(Object.keys(files).map(async name=>data.set(name,await asset(name))));
 const blob=(key,type)=>URL.createObjectURL(new Blob([data.get(key)],{type}));
 const urls=[blob('transformers.min.js','text/javascript'),blob('ort-wasm-simd-threaded.jsep.mjs','text/javascript'),blob('ort-wasm-simd-threaded.jsep.wasm','application/wasm')];
 try{
  const {env,WhisperForConditionalGeneration,AutoProcessor,AutoTokenizer,LogitsProcessorList}=await import(urls[0]);
  env.backends.onnx.wasm.numThreads=1;
  env.backends.onnx.wasm.wasmPaths={mjs:urls[1],wasm:urls[2]};
  env.allowRemoteModels=false;
  env.allowLocalModels=true;
  env.localModelPath='/voice/';
  env.useCustomCache=true;
  env.customCache={match:path=>{
   const file=data.get(path.replace(/^\/voice\/tiny\//,''));
   return file?new Response(file):new Response(null,{status:404});
  },put:()=>{}};
  const [model,processor,tokenizer]=await Promise.all([
   WhisperForConditionalGeneration.from_pretrained('tiny',{dtype:'q8',device:'wasm'}),
   AutoProcessor.from_pretrained('tiny'),AutoTokenizer.from_pretrained('tiny')
  ]);
  return {model,processor,tokenizer,LogitsProcessorList};
 }finally{
  data.clear();
  urls.forEach(url=>URL.revokeObjectURL(url));
 }
}
async function recognize(samples,dictating=false){
 const {model,processor,tokenizer,LogitsProcessorList}=engine;
 const {input_features}=await processor(samples);
 // Whisper normally defaults to English in Transformers.js. Start with the
 // beginning token alone and compare the two language scores on the audio.
 const cfg=model.generation_config;
 const en=cfg.lang_to_id['<|en|>'],fr=cfg.lang_to_id['<|fr|>'];
 let language;
 const rule=new LogitsProcessorList();
 rule.push((ids,logits)=>{
  const step=ids[0].length;
  if(step>3)return logits;
  if(step===1)language=logits.data[fr]>logits.data[en]?'fr':'en';
  const token=step===1?(language==='fr'?fr:en):step===2?cfg.task_to_id.transcribe:cfg.no_timestamps_token_id;
  logits.data.fill(-Infinity);logits.data[token]=0;
  return logits;
 });
 const tokens=await model.generate({inputs:input_features,decoder_input_ids:[cfg.decoder_start_token_id],
  logits_processor:rule,forced_decoder_ids:null,max_new_tokens:dictating?128:40,do_sample:false});
 const text=tokenizer.batch_decode(tokens,{skip_special_tokens:true})[0].trim();
 return {type:'result',text,language};
}
self.onmessage=async({data})=>{
 try{
  if(data.type==='init'){engine=await prepare();postMessage({type:'ready'})}
  else if(data.type==='audio')postMessage(await recognize(data.samples,data.dictating));
 }catch(error){console.warn('Voice engine unavailable',error.message);postMessage({type:'error'})}
};
