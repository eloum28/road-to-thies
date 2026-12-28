// In-memory mono capture. Search stops on its first pause. Dictation streams
// phrases while the previous one is still being transcribed.
class QueryCapture extends AudioWorkletProcessor{
 constructor(options){
  super();
  this.continuous=!!options?.processorOptions?.continuous;
  this.samples=new Float32Array((this.continuous?18:10)*sampleRate);
  this.count=0;this.voiced=0;this.last=0;this.done=false;this.cut=0;
  this.port.onmessage=()=>this.finish(true);
 }
 finish(final,split=false){
  if(this.done)return;
  this.done=final;
  const end=split?(this.cut||this.count):Math.min(this.count,this.last+.25*sampleRate);
  const samples=this.voiced<sampleRate*.10?new Float32Array(0):this.samples.slice(0,end);
  if(samples.length||final){
   this.port.postMessage(this.continuous?{samples,final}:samples,[samples.buffer]);
  }
  // Carry the tail after a forced split into the next phrase exactly once.
  const keep=split?this.count-end:0;
  if(keep)this.samples.copyWithin(0,end,this.count);
  this.last=this.voiced=this.count=keep;this.cut=0;
 }
 process(inputs){
  if(this.done)return false;
  const block=inputs[0]?.[0];if(!block)return true;
  if(this.count+block.length>this.samples.length){
   this.finish(!this.continuous,true);
   if(this.done)return false;
  }
  this.samples.set(block,this.count);this.count+=block.length;
  let energy=0;
  for(const sample of block)energy+=sample*sample;
  if(energy>block.length*.008**2){
   this.voiced+=block.length;this.last=this.count;
  }
  const silence=this.count-this.last;
  if(!this.continuous){
   if((this.voiced>=.10*sampleRate&&silence>.95*sampleRate)||
     (this.voiced<.10*sampleRate&&this.count>=6*sampleRate)||this.count>=this.samples.length)this.finish(true);
   return !this.done;
  }
  if(this.count>sampleRate*13&&silence>.06*sampleRate)this.cut=this.count;
  if(this.voiced>=sampleRate*.10&&silence>sampleRate*(this.count>12*sampleRate ? .22 : .85))this.finish(false);
  else if(this.voiced<sampleRate*.10&&silence>sampleRate*.65){
   // Retain a short lead-in without buffering long stretches of silence.
   const keep=Math.floor(sampleRate*.2);
   this.samples.copyWithin(0,this.count-keep,this.count);
   this.count=keep;this.voiced=this.last=this.cut=0;
  }
  return true;
 }
}
registerProcessor('query-capture',QueryCapture);
