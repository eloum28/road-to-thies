// Auto is separate from browser dictation. No browser speech service fallback
// without explicitly choosing a language and granting the existing consent.
const bilingualSearch=(()=>{
 const supported=()=>!!(window.isSecureContext&&location.protocol!=='file:'&&navigator.mediaDevices?.getUserMedia&&
  window.AudioContext&&window.AudioWorkletNode&&window.Worker&&window.WebAssembly&&window.crypto?.subtle);
 let warm=null,expiry;
 function dispose(worker){
  worker?.terminate();
  if(warm===worker)warm=null;
 }
 function keep(worker){
  warm=worker;worker.onmessage=null;worker.onerror=null;
  clearTimeout(expiry);expiry=setTimeout(()=>{if(warm===worker)dispose(worker)},90000);
 }
 function run(status,done,current){
  const started=Date.now();
  let worker=warm,stream,ctx,node,timer,stopped=false,phase='loading';
  warm=null;clearTimeout(expiry);
  function mute(){
   if(node){node.port.onmessage=null;node.disconnect();node=null}
   stream?.getTracks().forEach(t=>t.stop());stream=null;
   if(ctx){ctx.close().catch(()=>{});ctx=null}
  }
  function abort(){
   stopped=true;clearTimeout(timer);mute();
   dispose(worker);worker=null;
  }
  function finish(message,result){
   if(stopped)return;
   const deliver=current();
   abort();
   if(deliver)done(message,result);
  }
  function deadline(ms,message){
   clearTimeout(timer);timer=setTimeout(()=>finish(message),ms);
  }
  function fail(){
   finish('Auto unavailable. Check your connection or choose English or Français.');
  }
  function recognize(samples){
   if(!current()||stopped)return abort();
   phase='processing';mute();
   if(!samples.length){keep(worker);worker=null;return finish('No speech detected. Tap Speak to retry.')}
   status('Recognizing English or French on this device…');
   deadline(45000,'Recognition timed out. Try a manual language.');
   worker.postMessage({type:'audio',samples},[samples.buffer]);
  }
  async function listen(){
   if(!current()||stopped)return abort();
   // Avoid starting the mic unexpectedly after a slow first download.
   if(Date.now()-started>8000){
    keep(worker);worker=null;return finish('Auto is ready. Tap Speak to start.');
   }
   phase='permission';
   status('Waiting for microphone…');
   deadline(30000,'Microphone request expired. Tap Speak to try again.');
   try{
    ctx=new AudioContext({sampleRate:16000});
    await ctx.resume();
    if(stopped||!current())return abort();
    await ctx.audioWorklet.addModule('voice-capture.js');
    if(stopped||!current())return abort();
    const live=await navigator.mediaDevices.getUserMedia({audio:{channelCount:1,noiseSuppression:true},video:false});
    if(stopped||!current()){live.getTracks().forEach(t=>t.stop());return abort()}
    stream=live;
    node=new AudioWorkletNode(ctx,'query-capture',{channelCount:1,channelCountMode:'explicit'});
    node.port.onmessage=ev=>recognize(ev.data);
    node.onprocessorerror=fail;
    ctx.createMediaStreamSource(stream).connect(node);
    node.connect(ctx.destination); // The worklet writes silence to the output.
    phase='listening';status('Listening… English or Français');
    deadline(12500,'Listening stopped. Tap Speak to retry.');
   }catch(err){
    finish(err.name==='NotAllowedError'?'Allow microphone access for this site or type your search.':'Microphone unavailable. Try a manual language or type.');
   }
  }
  const session={abort,stop(){
   if(phase!=='listening')return false;
   node.port.postMessage('finish');return true;
  }};
  // Start after the caller has installed the session as the active request.
  queueMicrotask(()=>{
   if(stopped||!current())return abort();
   try{
    const ready=!!worker;
    worker??=new Worker('voice-worker.js',{type:'module'});
    worker.onerror=fail;
    worker.onmessage=({data})=>{
     if(!current()||stopped)return abort();
     if(data.type==='loading')status(data.percent<100?'Preparing Auto · '+data.percent+'%':'Starting speech model…');
     else if(data.type==='ready')listen();
     else if(data.type==='result'){
      keep(worker);worker=null;
      finish(data.language==='fr'?'Français':'English',data.text);
     }else fail();
    };
    if(ready)listen();
    else{
     status('Preparing Auto…');
     deadline(180000,'Download timed out. Retry on Wi-Fi or choose a language.');
     worker.postMessage({type:'init'});
    }
   }catch{fail()}
  });
  return session;
 }
 return {supported,run};
})();
