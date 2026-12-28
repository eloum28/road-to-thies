// Collect mono PCM in memory only. Finish after a pause or a short hard limit.
class QueryCapture extends AudioWorkletProcessor{
 constructor(){
  super();
  this.samples=new Float32Array(10*sampleRate);
  this.count=0;this.voiced=0;this.last=0;this.done=false;
  this.port.onmessage=()=>this.finish();
 }
 finish(){
  if(this.done)return;
  this.done=true;
  const samples=this.voiced<sampleRate*.10?new Float32Array(0):
   this.samples.slice(0,Math.min(this.count,this.last+.25*sampleRate));
  this.port.postMessage(samples,[samples.buffer]);
 }
 process(inputs){
  if(this.done)return false;
  const block=inputs[0]?.[0];if(!block)return true;
  if(this.count+block.length>this.samples.length){this.finish();return false}
  this.samples.set(block,this.count);this.count+=block.length;
  let energy=0;
  for(const sample of block)energy+=sample*sample;
  if(energy>block.length*.008**2){
   this.voiced+=block.length;this.last=this.count;
  }
  if((this.voiced>=.10*sampleRate&&this.count-this.last>.95*sampleRate)||
    (this.voiced<.10*sampleRate&&this.count>=6*sampleRate)||this.count>=this.samples.length)this.finish();
  return !this.done;
 }
}
registerProcessor('query-capture',QueryCapture);
