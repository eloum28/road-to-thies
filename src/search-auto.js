// Shared on-device speech engine. Only explicit manual modes use the browser
// speech service. The idle worker holds model weights, never a live microphone.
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
 function run(status,done,current,onPhrase=null){
  const dictating=!!onPhrase;
  const action=dictating?'the microphone':'Speak';
  const started=Date.now(),pending=[];
  let worker=warm,stream,ctx,node,timer,idle,stopped=false,phase='loading';
  let busy=false,drained=false,detected='',limit=false;
  warm=null;clearTimeout(expiry);
  function mute(){
   clearTimeout(idle);
   if(node){node.port.onmessage=null;node.onprocessorerror=null;node.disconnect();node=null}
   stream?.getTracks().forEach(t=>{t.onended=null;t.stop()});stream=null;
   if(ctx){ctx.close().catch(()=>{});ctx=null}
  }
  function abort(){
   stopped=true;clearTimeout(timer);mute();
   pending.length=0;dispose(worker);worker=null;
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
  function listening(){
   const count=pending.length+Number(busy);
   const progress=count?' · '+count+' processing':'';
   if(phase==='stopping')status('Finishing dictation…'+progress,'stopping');
   else status('Listening… '+(detected||'English or Français')+progress,'listening');
  }
  function stop(){
   if(phase!=='listening')return false;
   phase='stopping';clearTimeout(idle);
   node.port.postMessage('finish');
   if(dictating){
    listening();
    idle=setTimeout(()=>finish('Microphone stopped. Check the last phrase.'),5000);
   }
   return true;
  }
  function idleLimit(){
   clearTimeout(idle);
   if(dictating)idle=setTimeout(stop,120000);
  }
  // Only one inference runs at a time. Stop drains queued phrases in speech
  // order, while closing the editor or changing accounts discards them.
  function pump(){
   if(stopped||!current())return abort();
   if(!busy&&pending.length){
    busy=true;
    const samples=pending.shift();
    deadline(dictating?90000:45000,'Recognition timed out. Try a manual language.');
    worker.postMessage({type:'audio',samples,dictating},[samples.buffer]);
   }
   if(!dictating)return;
   if(drained&&!busy){
    keep(worker);worker=null;
    finish(limit?'Device catching up. Tap the microphone to continue.':detected?'Dictation stopped · '+detected:'No speech detected.');
   }else listening();
  }
  function recognize(data){
   if(stopped||!current())return abort();
   const {samples,final}=dictating?data:{samples:data,final:true};
   if(final){
    drained=true;phase='stopping';mute();
    if(!dictating){
     if(!samples.length){keep(worker);worker=null;return finish('No speech detected. Tap Speak to retry.')}
     status('Recognizing English or French on this device…');
    }
   }else if(phase==='listening')idleLimit();
   if(samples.length)pending.push(samples);
   if(dictating&&pending.length>=20&&phase==='listening'){limit=true;stop()}
   pump();
  }
  async function listen(){
   if(stopped||!current())return abort();
   if(Date.now()-started>8000){
    keep(worker);worker=null;return finish('Auto is ready. Tap '+action+' to start.');
   }
   phase='permission';
   status('Waiting for microphone…');
   deadline(30000,'Microphone request expired. Tap '+action+' to try again.');
   try{
    ctx=new AudioContext({sampleRate:16000});
    await ctx.resume();
    if(stopped||!current())return abort();
    await ctx.audioWorklet.addModule('voice-capture.js?v=2');
    if(stopped||!current())return abort();
    const live=await navigator.mediaDevices.getUserMedia({audio:{channelCount:1,noiseSuppression:true},video:false});
    if(stopped||!current()){live.getTracks().forEach(t=>t.stop());return abort()}
    stream=live;
    node=new AudioWorkletNode(ctx,'query-capture',{channelCount:1,channelCountMode:'explicit',processorOptions:{continuous:dictating}});
    node.port.onmessage=ev=>recognize(ev.data);
    node.onprocessorerror=fail;
    ctx.createMediaStreamSource(stream).connect(node);
    node.connect(ctx.destination); // The worklet outputs silence.
    for(const track of stream.getTracks())track.onended=()=>stop();
    phase='listening';clearTimeout(timer);listening();
    if(dictating)idleLimit();
    else deadline(12500,'Listening stopped. Tap Speak to retry.');
   }catch(err){
    finish(err.name==='NotAllowedError'?'Allow microphone access for this site or type instead.':'Microphone unavailable. Choose a manual language or type.');
   }
  }
  queueMicrotask(()=>{
   if(stopped||!current())return abort();
   try{
    const ready=!!worker;
    worker??=new Worker('voice-worker.js?v=2',{type:'module'});
    worker.onerror=fail;
    worker.onmessage=({data})=>{
     if(stopped||!current())return abort();
     if(data.type==='loading')status(data.percent<100?'Preparing Auto · '+data.percent+'%':'Starting speech model…');
     else if(data.type==='ready')listen();
     else if(data.type==='result'&&busy){
      busy=false;clearTimeout(timer);
      detected=data.language==='fr'?'Français':'English';
      if(dictating){
       if(data.text)onPhrase(data.text);
       pump();
      }else{
       keep(worker);worker=null;
       finish(detected,data.text);
      }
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
  return {abort,stop};
 }
 return {supported,run};
})();
