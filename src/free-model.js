// A page uses the same logical coordinates at every zoom level and device width.
// Only plain data is stored. Never accept HTML, arbitrary URLs or SVG from a backup.
const pageWidth=1024, pageBottom=65535;
const freeSizes=[16,20,24,30,38,48];
function emptyBoard(){return {version:1,boxes:[],strokes:[]}}
function cleanBoard(value){
 const check=ok=>{if(!ok)throw Error('Invalid Freeform page. Check the notebook backup or update TM Home.')};
 const between=(n,lo,hi)=>Number.isInteger(n)&&n>=lo&&n<=hi;
 const tint=c=>typeof c==='string'&&/^#[0-9a-f]{6}$/i.test(c);
 check(value?.version===1&&Array.isArray(value.boxes)&&value.boxes.length<=500&&
  Array.isArray(value.strokes)&&value.strokes.length<=10000);
 const boxes=value.boxes.map(b=>{
  check(b&&between(b.x,0,pageWidth)&&between(b.y,0,pageBottom-80)&&between(b.w,80,pageWidth-b.x));
  const {x,y,w}=b;
  if(b.data!==undefined){
   check(validAttachment({...b,width:100})&&b.data.startsWith('data:image/'));
   return {x,y,w,name:b.name,data:b.data};
  }
  check(typeof b.text==='string'&&b.text.length<=20000&&freeSizes.includes(b.size)&&tint(b.color));
  return {x,y,w,text:b.text,size:b.size,color:b.color};
 });
 const strokes=value.strokes.map(s=>{
  check(s&&tint(s.color)&&[2,4,7,18,28].includes(s.width)&&freeInk.valid(s.points));
  return {color:s.color,width:s.width,points:s.points.slice()};
 });
 return {version:1,boxes,strokes};
}
