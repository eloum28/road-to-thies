import Delta from 'quill-delta';
import {tableId} from 'quill/formats/table.js';

import {editGrid,mathRows,screenLabel} from './table-editor.js';
import {calculateTable,columnName} from './table-math.mjs';

// A short optional suffix on the first Quill row key stores widths in 10px
// steps. It travels with the table through undo, backups and existing sync.
function readWidths(table){
 const key=table.rows[0]?.cells[0]?.dataset.row||'';
 const match=/^row-[a-z0-9]{1,4}_w([a-z0-9]{1,38})$/.exec(key);
 return match&&match[1].length===table.rows[0].cells.length?
  Array.from(match[1],s=>(parseInt(s,36)+7)*10):[];
}
function grid(rows,widths=[]){
 const result=new Delta();
 const width=rows.reduce((n,r)=>Math.max(n,r.length),0);
 if(!width||width*rows.length>20000)throw Error('Please select a smaller table.');
 for(const row of rows){
  const size=row===rows[0]&&widths.length?'_w'+widths.map(w=>(w/10-7).toString(36)).join(''):'';
  const table=tableId()+size;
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
 const root=q.root, parent=root.closest('.noteBody');
 bar.insertAdjacentHTML('beforeend','<button type="button" id="makeTable" aria-haspopup="dialog">Make table</button>'+
  '<button type="button" id="mathTable" aria-haspopup="dialog">∑ Math table</button>');
 const help=bar.nextElementSibling;
 const tools=document.createElement('div');
 tools.className='tableContext';tools.hidden=true;
 tools.innerHTML='<button type="button" class="primary" aria-haspopup="dialog">Edit table</button>'+
  '<button type="button" class="gridScreen" aria-haspopup="dialog">'+screenLabel(false)+'</button><b></b><span></span>';
 help.after(tools);
 let active=null,version=0;
 const current=range=>q.getModule('table').getTable(range);
 function select(range){
  const [,row,cell]=range?current(range):[];
  if(active&&active!==cell?.domNode)delete active.dataset.editing;
  active=cell?.domNode;
  tools.hidden=!active;
  if(!active)return;
  active.dataset.editing='true';
  tools.querySelector('b').textContent=columnName(cell.cellOffset())+(row.rowOffset()+1);
  tools.querySelector('span').textContent=active.dataset.result!==undefined?'= '+active.dataset.result:'Rows, columns, widths and formulas';
 }
 function refresh(){
  for(const table of root.querySelectorAll('table')){
   const widths=readWidths(table);
   const cells=Array.from(table.rows,r=>Array.from(r.cells));
   if(!cells.length)continue;
   const size=widths.reduce((a,b)=>a+b,0);
   if(size){
    if(table.style.minWidth!==size+'px')table.style.minWidth=size+'px';
    cells[0].forEach((td,i)=>{
     const w=widths[i]+'px';
     if(td.style.width!==w)td.style.width=w;
    });
   }else if(table.style.minWidth){
    table.style.minWidth='';cells[0].forEach(td=>td.style.width='');
   }
   // Formulas remain plain editable text. Derived results never enter the Delta.
   const data=cells.map(r=>r.map(td=>td.textContent));
   if(data.length*Math.max(...data.map(r=>r.length))>20000)continue;
   const out=calculateTable(data);
   cells.forEach((r,y)=>r.forEach((td,x)=>{
    if(data[y][x].startsWith('=')&&!td.querySelector('.note-media')){
     if(td.dataset.result!==out[y][x])td.dataset.result=out[y][x];
    }else if(td.hasAttribute('data-result'))delete td.dataset.result;
   }));
  }
  select(q.getSelection());
 }
 q.on('selection-change',select);
 q.on('text-change',()=>{version++;refresh()});
 refresh();
 // A pointer on the context button must not clear the editor selection.
 tools.onmousedown=e=>e.preventDefault();
 function open(mode){
  const before=version;
  let {index,length}=q.getSelection()||selection();
  index=Math.min(index,q.getLength()-1);length=Math.min(length,q.getLength()-1-index);
  const [table,tr,td]=current({index,length});
  const math=mode==='math',existing=!!table&&!math;
  const convert=!table&&length>0&&!math;
  let rows=[],widths=[],row=0,col=0;
  const draft=delta=>{
   const locked=delta.ops.some(op=>typeof op.insert!=='string');
   const value=locked?'[Attachment]':delta.ops.map(op=>op.insert).join('');
   return {value,original:value,delta,locked};
  };
  if(existing){
   const source=table.rows();
   if(source.length*source[0].children.length>2000)throw Error('Use direct cell editing for tables over 2,000 cells.');
   rows=source.map(r=>r.children.map(cell=>draft(q.getContents(q.getIndex(cell),cell.length()-1))));
   if(rows.some(r=>r.length!==rows[0].length))throw Error('This table has uneven rows. Edit its cells directly.');
   widths=readWidths(table.domNode);row=tr.rowOffset();col=td.cellOffset();
   index=q.getIndex(table);length=table.length();
  }else if(math){
   if(table)index=q.getIndex(table)+table.length();
   else index+=length;
   length=0;rows=mathRows();row=1;
  }else if(convert){
   const selected=q.getContents(index,length);
   if(selected.ops.some(op=>typeof op.insert!=='string'||op.attributes?.table))throw Error('Select only text outside a table.');
   let offset=0;const cells=[];
   for(const line of q.getText(index,length).split('\n')){
    if(line.trim())cells.push(draft(selected.slice(offset,offset+line.length)));
    offset+=line.length+1;
   }
   if(!cells.length)throw Error('Select text to convert, or click a blank line to insert a table.');
   const count=[3,4,2,1].find(n=>cells.length%n===0);
   for(let i=0;i<cells.length;i+=count)rows.push(cells.slice(i,i+count));
  }
  if(typeof endDictation==='function')endDictation(true);
  editGrid({parent,rows,widths,row,col,existing,math,convert,fullScreen:mode==='full',apply:(next,sizes)=>{
   if(!root.isConnected||window.tmPin?.locked||version!==before)throw Error('The note changed. Reopen the table before saving.');
   let result=new Delta();
   if(next){
    const data=next.map(r=>r.map(({delta,value,original})=>{
     if(delta&&original===value)return delta;
     return new Delta().insert(value,delta?.ops[0]?.attributes);
    }));
    if(!existing&&(q.getLine(index)[1]||index&&current({index:index-1})[0]))result.insert('\n');
    result=result.concat(grid(data,sizes));
    if((!existing&&current({index:index+length})[0])||index+length>=q.getLength())result.insert('\n');
   }
   replace({index,length},result);
  }});
 }
 const launch=mode=>{try{open(mode)}catch(e){warn(e)}};
 tools.querySelector('button').onclick=()=>launch('edit');
 tools.querySelector('.gridScreen').onclick=()=>launch('full');
 bar.querySelector('#makeTable').onclick=()=>launch('blank');
 bar.querySelector('#mathTable').onclick=()=>launch('math');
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
