// Logical page coordinates, independent of the device and zoom level.
const freeInk=(()=>{
 const limit=24000;
 function valid(a){
  if(!Array.isArray(a)||!a.length||a.length%3||a.length>limit)return false;
  for(let i=0;i<a.length;i+=3){
   if(!Number.isInteger(a[i])||a[i]<0||a[i]>1024||
      !Number.isInteger(a[i+1])||a[i+1]<0||a[i+1]>65535||
      !Number.isInteger(a[i+2])||a[i+2]<1||a[i+2]>10)return false;
  }
  return true;
 }
 function add(a,x,y,pressure=.5){
  if(a.length>=limit||!Number.isFinite(x)||!Number.isFinite(y))return false;
  x=Math.max(0,Math.min(1024,Math.round(x)));
  y=Math.max(0,Math.min(65535,Math.round(y)));
  if(x===a.at(-3)&&y===a.at(-2))return false;
  const p=Number.isFinite(pressure)?Math.max(1,Math.min(10,Math.round(10*pressure))):5;
  a.push(x,y,p);return true;
 }

 // Squared distance to the finite segment. For simplification, also measure
 // the difference from the pressure interpolated along that segment.
 function error(a,i,j,x,y,p){
  const dx=a[j]-a[i],dy=a[j+1]-a[i+1];
  x-=a[i];y-=a[i+1];
  const t=Math.max(0,Math.min(1,(x*dx+y*dy)/(dx*dx+dy*dy||1)));
  const dp=p===undefined?0:(p-a[i+2]-t*(a[j+2]-a[i+2]))*.5;
  return (x-t*dx)**2+(y-t*dy)**2+dp*dp;
 }
 function hit(a,x,y,radius){
  for(let j=0;j<a.length;j+=3){
   if(error(a,Math.max(0,j-3),j,x,y)<=radius*radius)return true;
  }
  return false;
 }
 function simplify(a,tolerance=.8){
  if(a.length<=6)return a.slice();
  // Iterative Douglas-Peucker. Bound the scan on long zigzags and preserve
  // sharp turns, pen lifts and pressure changes on straight lines.
  const out=a.slice(0,3),stack=[0,a.length-3];
  while(stack.length){
   const j=stack.pop(),i=stack.pop();
   let cut=0,worst=tolerance*tolerance;
   if(j-i>1536)cut=3*Math.floor((i+j)/6);
   else for(let k=i+3;k<j;k+=3){
    const d=error(a,i,j,a[k],a[k+1],a[k+2]);
    if(d>worst){worst=d;cut=k}
   }
   if(cut)stack.push(cut,j,i,cut);
   else out.push(a[j],a[j+1],a[j+2]);
  }
  return out;
 }

 // Filter on both sides of each sample instead of pulling the tip behind
 // the stylus. Limit the correction at turns and across missing samples.
 function smooth(raw,passes){
  let a=raw;
  for(let pass=0;pass<passes;pass++){
   const b=a.slice();
   for(let i=3;i<a.length-3;i+=3){
    const dx=(a[i-3]+a[i+3])/2-a[i],dy=(a[i-2]+a[i+4])/2-a[i+1];
    const span=Math.hypot(a[i+3]-a[i-3],a[i+4]-a[i-2]);
    const t=Math.min(.48,2/Math.max(1,span),.65/Math.max(1,Math.hypot(dx,dy)));
    b[i]+=t*dx;b[i+1]+=t*dy;
   }
   a=b;
  }
  return a;
 }

 // Only the open end needs redrawing. Keep subpixel input until after
 // smoothing, then store the same integer triples as older notebooks.
 function pen(setting='balanced'){
  const raw=[],points=[];
  const passes=setting==='light'?0:setting==='strong'?4:2;
  const compact=a=>simplify(a,passes===0 ? .35 : passes===2 ? .5 : .65);
  let pressure;
  function sample(x,y,p){
   if(!Number.isFinite(x)||!Number.isFinite(y)||points.length>=limit)return false;
   x=Math.max(0,Math.min(1024,x));y=Math.max(0,Math.min(65535,y));
   if(raw.length&&Math.hypot(x-raw.at(-3),y-raw.at(-2))<.25)return false;
   // A pointer-up often reports zero pressure. Carry the last real
   // reading through the lift instead of creating a thick final dot.
   if(Number.isFinite(p)&&p>0){
    p=Math.min(1,p);
    pressure=pressure===undefined?p:pressure+.36*(p-pressure);
   }
   raw.push(x,y,Math.max(1,(pressure??.5)*10));
   return true;
  }
  function seal(final=false){
   // Keep enough lookahead that a noisy sample on a segment boundary
   // receives the same filtering as the middle of a stroke.
   const end=final?raw.length:raw.length-passes*3;
   const part=compact(smooth(raw,passes).slice(0,end));
   for(let i=0;i<part.length;i+=3)add(points,part[i],part[i+1],part[i+2]/10);
   if(!final)raw.splice(0,end,...part.slice(-3));
   return part;
  }
  return {sample,full:()=>raw.length>=65*3,preview:()=>compact(smooth(raw,passes)),seal,
   finish(){seal(true);return points}};
 }

 const round=n=>Math.round(n*100)/100;
 const xy=(x,y)=>round(x)+' '+round(y);
 const arc=(r,x,y)=>'A'+xy(r,r)+' 0 0 1 '+xy(x,y);
 function side(points,bend){
  let d='';
  for(let i=1;i<points.length-1;i++){
   // Smooth sparse pen curves, but bound the rounding on long straight lines.
   const [x,y]=points[i],[px,py]=points[i-1],[nx,ny]=points[i+1];
   const before=Math.min(.5,bend/Math.hypot(px-x,py-y));
   const after=Math.min(.5,bend/Math.hypot(nx-x,ny-y));
   if(i===1||before<.5)d+='L'+xy(x+before*(px-x),y+before*(py-y));
   d+='Q'+xy(x,y)+' '+xy(x+after*(nx-x),y+after*(ny-y));
  }
  return d+'L'+xy(...points.at(-1));
 }
 // Trace both edges of the pen with quadratic curves and round caps.
 // Restart at tight turns so a quick reversal cannot invert the outline.
 function path(a,width){
  if(!a.length)return '';
  const pen=width<18,bend=pen?6:3;
  const radius=i=>width*(.2+.06*a[i+2]);
  let x=a[0],y=a[1],r=radius(0),nx=0,ny=0,d='';
  let top=[],bottom=[],startRadius=r;
  function edges(u,v){
   top.push([x+r*u,y+r*v]);bottom.push([x-r*u,y-r*v]);
  }
  function finish(){
   edges(nx,ny);
   d+='M'+xy(...top[0])+side(top,bend)+arc(r,...bottom.at(-1))+side(bottom.reverse(),bend)+arc(startRadius,...top[0])+'Z';
   top=[];bottom=[];startRadius=r;
  }
  for(let i=3;i<a.length;i+=3){
   const dx=a[i]-x,dy=a[i+1]-y,len=Math.hypot(dx,dy);
   if(!len)continue;
   const u=dy/len,v=-dx/len,dot=nx*u+ny*v;
   if(top.length&&dot<(pen ? .1 : .5))finish();
   if(!top.length)edges(u,v);
   else edges((nx+u)/(1+dot),(ny+v)/(1+dot));
   nx=u;ny=v;x=a[i];y=a[i+1];r=radius(i);
  }
  if(!top.length)return 'M'+xy(x-r,y)+arc(r,x+r,y)+arc(r,x-r,y)+'Z';
  finish();return d;
 }
 return {add,valid,hit,simplify,path,pen};
})();
