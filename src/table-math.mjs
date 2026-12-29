// A small, local spreadsheet language. Cell text is never run as JavaScript.
const display=new Intl.NumberFormat('en-US',{maximumFractionDigits:10});
const text=Symbol('text'),visiting=Symbol('visiting');
class CellError extends Error {}
function fail(code='#ERROR!'){throw new CellError(code)}
function finite(n){if(!Number.isFinite(n))fail('#NUM!');return n}
function numeric(value){if(value===text)fail('#VALUE!');return value??0}

export function columnName(index){
 if(!Number.isSafeInteger(index)||index<0)return '';
 let letters='';
 for(let i=index+1;i>0;i=Math.floor((i-1)/26))letters=String.fromCharCode(65+(i-1)%26)+letters;
 return letters;
}
function address(token){
 const m=/^(\$?)([a-z]+)(\$?)([1-9]\d*)$/i.exec(token);
 if(!m)return null;
 let column=0;
 for(const c of m[2].toUpperCase())column=26*column+c.charCodeAt(0)-64;
 return {column:column-1,row:Number(m[4])-1,letters:m[2],colMark:m[1],rowMark:m[3]};
}

// Exclude decimal points as well as digits so the exponent in 1.e3 or 1e3
// cannot be mistaken for a reference to E3.
const refs=/(^|[^\w$.])(\$?[a-z]+\$?[1-9]\d*)(?:(\s*:\s*)(\$?[a-z]+\$?[1-9]\d*))?(?![\w$])/gi;
function formatAddress({column,row,letters,colMark,rowMark}){
 if(row<0||column<0||!Number.isSafeInteger(row+1)||!Number.isSafeInteger(column+1))return '#REF!';
 const name=columnName(column);
 const label=name===letters.toUpperCase()?letters:letters===letters.toLowerCase()?name.toLowerCase():name;
 return colMark+label+rowMark+(row+1);
}

// Filling shifts each relative coordinate from the source cell. A dollar
// sign pins just the coordinate immediately after it, including in ranges.
export function copyFormula(value,rowDelta,columnDelta=0){
 if(!value.startsWith('=')||!rowDelta&&!columnDelta)return value;
 function move(token){
  const ref=address(token);
  if(!ref.rowMark)ref.row+=rowDelta;
  if(!ref.colMark)ref.column+=columnDelta;
  return formatAddress(ref);
 }
 return value.replace(refs,(_,prefix,first,separator,last)=>prefix+move(first)+(last?separator+move(last):''));
}

// An insertion at index goes before the old cell at that index. A deleted
// endpoint shrinks its range towards the other endpoint, even in reverse order.
export function adjustFormula(value,axis,index,delta,formulaIndex){
 if(!value.startsWith('='))return value;
 return value.replace(refs,(match,prefix,first,separator,last)=>{
  const a=address(first),b=last?address(last):a;
  if(![a,b].every(p=>Number.isSafeInteger(p[axis])))return match;
  if(delta===-1&&a[axis]===index&&b[axis]===index)return prefix+'#REF!';
  // A total immediately after a range should include new first and last items.
  const low=Math.min(a[axis],b[axis]),high=Math.max(a[axis],b[axis]);
  const adjacent=last&&delta===1&&formulaIndex===high+1;
  function move(cell,other){
   const pos=cell[axis];
   if(adjacent&&index===high+1&&cell===(a[axis]>b[axis]?a:b))cell={...cell,[axis]:index};
   else if(adjacent&&index===low&&cell===(a[axis]<=b[axis]?a:b))return cell===a?first:last;
   else if(pos>index||pos===index&&(delta>0||other[axis]<index))cell={...cell,[axis]:pos+delta};
   return formatAddress(cell);
  }
  return prefix+move(a,b)+(last?separator+move(b,a):'');
 });
}

// Blank cells are zero in arithmetic and omitted from statistical functions.
// Keep labels separate from values, including dates or partially typed numbers.
function amount(raw){
 if(!raw)return null;
 if(raw.length>100)return text;
 const accounting=raw.startsWith('(')&&raw.endsWith(')');
 const s=(accounting?raw.slice(1,-1).trim():raw).replace(/−/g,'-').replace(/[\u00a0\u202f]/g,' ');
 const m=/^([+-]?)(?:[$€£]|USD|EUR|XOF|F?CFA)? *([+-]?)([\d., ]+?) *(?:[$€£]|USD|EUR|XOF|F?CFA)?(%)?$/i.exec(s);
 if(!m||m[1]&&m[2]||accounting&&(m[1]||m[2]))return text;
 let n=m[3];
 if(/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(n))n=n.replaceAll(',','');
 else if(/^(?:\d+|\d{1,3}(?: \d{3})+)(?:[.,]\d+)?$/.test(n))n=n.replaceAll(' ','').replace(',','.');
 else if(!/^\.\d+$/.test(n))return text;
 return Number(n)*(accounting||(m[1]||m[2])==='-'?-1:1)/(m[4]?100:1);
}

function aggregate(name,args){
 if(name==='ROUND'){
  const digits=numeric(args[1]??0),n=numeric(args[0]);
  if(args.length>2||!Number.isInteger(digits)||Math.abs(digits)>10)fail('#NUM!');
  // Shift the decimal point without moving a half-cent below its rounding boundary.
  const shift=(value,d)=>{const [mantissa,exp=0]=String(value).split('e');return Number(mantissa+'e'+(+exp+d))};
  return finite(Math.sign(n)*shift(Math.round(shift(Math.abs(n),digits)),-digits));
 }
 const values=args.filter(v=>typeof v==='number');
 const sum=()=>values.reduce((a,b)=>a+b,0);
 switch(name){
 case 'SUM':return finite(sum());
 case 'COUNT':return values.length;
 case 'MIN':return values.length?values.reduce((a,b)=>Math.min(a,b)):0;
 case 'MAX':return values.length?values.reduce((a,b)=>Math.max(a,b)):0;
 case 'AVG':case 'AVERAGE':
  if(!values.length)fail('#DIV/0!');
  return finite(sum()/values.length);
 default:fail();
 }
}

// Parsing is limited both inside a formula and across its cell dependencies.
function formula(source,read,depth,height,width){
 if(source.length>2048)fail('#LIMIT!');
 const tokens=source.slice(1).toUpperCase().replace(/×/g,'*').replace(/÷/g,'/').replace(/−/g,'-')
  .match(/#REF!|\$?[A-Z]+\$?\d+|[A-Z]+|(?:\d+\.?\d*|\.\d+)(?:E[+-]?\d+)?|\S/g)||[];
 let pos=0;
 const eat=t=>tokens[pos]===t&&++pos;
 function need(t){if(!eat(t))fail()}
 function reference(){
  if(eat('#REF!'))fail('#REF!');
  const token=tokens[pos++],ref=address(token);
  if(!ref&&/^[A-Z$]+\d+$/.test(token))fail('#REF!');
  if(!ref)fail();
  if(ref.row>=height||ref.column>=width)fail('#REF!');
  return ref;
 }
 function call(name,d){
  const args=[];
  do{
   if(tokens[pos+1]===':'){
    if(name==='ROUND')fail();
    const a=reference();need(':');const b=reference();
    for(let r=Math.min(a.row,b.row);r<=Math.max(a.row,b.row);r++)
     for(let c=Math.min(a.column,b.column);c<=Math.max(a.column,b.column);c++)args.push(read(r,c,d));
   }else args.push(expression(d));
  }while(eat(',')||eat(';'));
  need(')');
  return aggregate(name,args);
 }
 function atom(d){
  if(eat('(')){const value=expression(d+1);need(')');return value}
  const token=tokens[pos];
  if(!token)fail();
  if(/^[.\d]/.test(token)){pos++;return finite(Number(token))}
  if(/^[A-Z]+$/.test(token)){pos++;need('(');return call(token,d+1)}
  const {row,column}=reference();
  return read(row,column,d+1);
 }
 function power(d){
  if(d>96)fail('#LIMIT!');
  if(eat('-'))return -numeric(power(d+1));
  if(eat('+'))return numeric(power(d+1));
  let n=atom(d);
  if(eat('%'))n=numeric(n)/100;
  if(eat('^'))n=finite(numeric(n)**numeric(power(d+1)));
  return n;
 }
 function product(d){
  let n=power(d);
  while(tokens[pos]==='*'||tokens[pos]==='/'){
   const op=tokens[pos++],rhs=numeric(power(d));
   if(op==='/'&&!rhs)fail('#DIV/0!');
   n=finite(op==='*'?numeric(n)*rhs:numeric(n)/rhs);
  }
  return n;
 }
 function expression(d){
  let n=product(d);
  while(tokens[pos]==='+'||tokens[pos]==='-'){
   const op=tokens[pos++],rhs=numeric(product(d));
   n=finite(op==='+'?numeric(n)+rhs:numeric(n)-rhs);
  }
  return n;
 }
 const result=expression(depth);
 if(pos!==tokens.length)fail();
 return numeric(result);
}

export function calculateTable(rows){
 const width=rows.reduce((n,row)=>Math.max(n,row.length),0);
 if(width*rows.length>20000)throw new RangeError('Table exceeds 20,000 cells.');
 const cache=[];
 let budget=150000;
 function read(r,c,d){
  if(--budget<0||d>96)fail('#LIMIT!');
  const key=r*width+c,old=cache[key];
  if(old===visiting)fail('#CYCLE!');
  if(old instanceof CellError)throw old;
  if(old!==undefined)return old;
  cache[key]=visiting;
  try{
   const raw=String(rows[r][c]??'');
   return cache[key]=raw.startsWith('=')?formula(raw,read,d,rows.length,width):amount(raw.trim());
  }catch(error){cache[key]=error;throw error}
 }
 return rows.map((row,r)=>Array.from({length:width},(_,c)=>{
  const raw=String(row[c]??'');
  if(!raw.startsWith('='))return raw;
  try{
   const formatted=display.format(read(r,c,0));
   return formatted==='-0'?'0':formatted;
  }catch(error){
   if(error instanceof CellError)return error.message;
   throw error;
  }
 }));
}
