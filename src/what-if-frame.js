// Executed inside the verified, isolated release. Exchange field labels and
// amounts with the TM Home host through its private channel.
;(()=>{
 const fields=entries.map(([,id])=>get(id));
 let port,seq=0;
 function connect(e){
  if(port||e.source!==parent||e.data!=='what-if-connect'||e.ports.length!==1)return;
  removeEventListener('message',connect);
  port=e.ports[0];
  port.onmessage=({data:msg})=>{
   if(msg.seq!==seq||!Array.isArray(msg.values)||msg.values.length!==entries.length)return;
   entries.forEach(([,id,,initial],i)=>{
    const n=msg.values[i]??initial;
    if(n!==data[id])controls[i](n);
   });
   update();
   port.postMessage({op:'painted'});
  };
  port.postMessage({op:'ready',fields:entries.map(([, ,label,initial])=>({label,initial}))});
 }
 addEventListener('message',connect);
 function change(e){
  const field=e.target.closest('.item')?.querySelector('input[type=text]');
  const index=fields.indexOf(field);
  if(index<0||!port)return;
  const [,id,,initial]=entries[index];
  port.postMessage({op:'edit',index,value:data[id]===initial?null:data[id],seq:++seq});
 }
 document.addEventListener('input',change);
 document.addEventListener('keydown',e=>{
  if(e.target.type==='range'&&e.key.startsWith('Arrow'))change(e);
 });
 get('reset').addEventListener('click',()=>port?.postMessage({op:'reset',seq:++seq}));
 for(const type of ['pointerdown','keydown','wheel','touchstart','input'])
  addEventListener(type,e=>{
   if(e.isTrusted)port?.postMessage({op:e.key==='Escape'?'close':'activity'});
  },{passive:true,capture:true});
})();
