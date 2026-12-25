import Delta from 'quill-delta';
import {tableId} from 'quill/formats/table.js';

function grid(rows){
 const result=new Delta();
 const width=rows.reduce((n,r)=>Math.max(n,r.length),0);
 if(!width||width*rows.length>20000)throw Error('Please select a smaller table.');
 for(const row of rows){
  const table=tableId();
  for(let i=0;i<width;i++){
   for(const op of row[i]?.ops||[])result.insert(op.insert,op.attributes);
   result.insert('\n',{table});
  }
 }
 return result;
}

export function installTables(q,bar,selection,replace,warn){
 q.clipboard.addMatcher('TABLE',(node,original)=>{
  if(!node.rows.length||node.querySelector('table'))return original;
  const rows=Array.from(node.rows,row=>Array.from(row.cells,cell=>{
   const content=new Delta();
   const part=q.clipboard.convert({html:cell.innerHTML});
   for(const op of part.ops){
    if(typeof op.insert!=='string')continue;
    const {table,...attrs}=op.attributes||{};
    content.insert(op.insert.replace(/\n/g,' '),attrs);
   }
   return content;
  }));
  return grid(rows);
 });
 const button=document.createElement('button');
 button.type='button';button.textContent='Make table';
 button.title='Select one cell per line, then choose the column count';
 bar.append(button);
 button.onclick=()=>{
  try{
   const {index,length}=selection();
   const lines=q.getText(index,length).split('\n');
   if(!length||lines.length<2)throw Error('Select the lines from the first heading through the last value, then tap Make table.');
   const selected=q.getContents(index,length);
   if(selected.ops.some(op=>typeof op.insert!=='string'||op.attributes?.table))throw Error('Select only text outside a table.');
   const answer=prompt('How many columns? Each selected line becomes one cell.','3');
   if(answer===null)return;
   const count=Number(answer);
   let offset=0;const cells=[];
   for(const line of lines){
    if(line.trim())cells.push(selected.slice(offset,offset+line.length));
    offset+=line.length+1;
   }
   if(!Number.isInteger(count)||count<2||cells.length<count||cells.length%count)
    throw Error('Select complete rows. The number of nonempty lines must divide evenly into columns.');
   const rows=[];
   for(let i=0;i<cells.length;i+=count)rows.push(cells.slice(i,i+count));
   const prefix=q.getLine(index)[1]?new Delta().insert('\n'):new Delta();
   replace({index,length},prefix.concat(grid(rows)));
  }catch(e){warn(e)}
 };
}

// Plain clipboard data from spreadsheets and Markdown copy buttons.
export function plainTables(text){
 const lines=text.replace(/\r\n?/g,'\n').split('\n');
 const out=new Delta();
 for(let i=0;i<lines.length;i++){
  const tab=lines[i].includes('\t');
  const split=s=>tab?s.split('\t'):s.trim().replace(/^\||\|$/g,'').split('|');
  const width=split(lines[i]).length;
  const next=split(lines[i+1]||'');
  if(width<2||next.length!==width||(!tab&&!next.every(v=>/^:?-{3,}:?$/.test(v.trim())))){
   out.insert(lines[i]+(i<lines.length-1?'\n':''));
   continue;
  }
  const rows=[split(lines[i])];
  if(!tab)i++;
  while(i+1<lines.length&&split(lines[i+1]).length===width)rows.push(split(lines[++i]));
  const table=grid(rows.map(row=>row.map(v=>{
   const value=v.trim();
   return /^\*\*.+\*\*$/.test(value)?new Delta().insert(value.slice(2,-2),{bold:true}):new Delta().insert(value);
  })));
  for(const op of table.ops)out.insert(op.insert,op.attributes);
 }
 return out;
}
