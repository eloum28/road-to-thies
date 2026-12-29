import {calculateTable,columnName,adjustFormula} from './table-math.mjs';

const limit=2000, maxCols=38, defaultWidth=170;
const clampWidth=n=>Math.max(80,Math.min(420,Math.round(n/10)*10));
const cell=(value='')=>({value});
const address=(r,c)=>columnName(c)+(r+1);

export function mathRows(){
 return [
  ['Item','Quantity','Unit price','Amount'],
  ...[2,3,4].map(n=>['','','','=B'+n+'*C'+n]),
  ['Total','','','=SUM(D2:D4)']
 ].map(row=>row.map(cell));
}

// Work on a draft. Applying the entire grid makes a single undo step in the note.
export function editGrid({parent,rows,widths,row=0,col=0,existing=false,math=false,convert=false,apply}){
 if(!rows.length)rows=Array.from({length:4},()=>Array.from({length:3},()=>cell()));
 if(rows.length*rows[0].length>limit||rows[0].length>maxCols)throw Error('Use direct cell editing for tables over 38 columns or 2,000 cells.');
 if(!widths.length)widths=rows[0].map(()=>defaultWidth);
 const dialog=document.createElement('dialog');
 dialog.className='noteTableDialog';
 dialog.setAttribute('aria-labelledby','tableTitle');
 const title=existing?'Edit table':math?'Math table':convert?'Turn text into a table':'Make table';
 const button=(action,text,cls='')=>'<button type="button" data-grid="'+action+'" class="'+cls+'">'+text+'</button>';
 dialog.innerHTML='<div class="gridHead"><h2 id="tableTitle">'+title+'</h2><span class="gridSize"></span>'+
  button('cancel','×','gridClose')+'</div>'+
  '<div class="gridTools">'+
  '<div><b>Row</b>'+button('above','+ Above')+button('below','+ Below')+button('removeRow','Delete','gridDanger')+'</div>'+
  '<div><b>Column</b>'+button('left','+ Left')+button('right','+ Right')+button('removeCol','Delete','gridDanger')+'</div>'+
  '<label>Width <input type="number" min="80" max="420" step="10" aria-label="Column width in pixels"> px</label>'+
  (convert?'<label>Cells per row <input type="number" min="1" max="38" class="gridReshape"></label>':'')+'</div>'+
  '<div class="gridFormula"><b></b><i>fx</i><input aria-label="Cell value or formula" autocomplete="off" spellcheck="false" placeholder="Type a value or a formula like =B2*C2">'+
  '<output aria-live="polite"></output><select aria-label="Quick calculation"><option value="">∑ Calculate</option>'+
  ['SUM','AVERAGE','MIN','MAX','COUNT'].map(fn=>'<option>'+fn+'</option>').join('')+'</select></div>'+
  '<div class="gridViewport"><table aria-label="Editable table"></table></div>'+
  '<div class="gridHint">Drag column borders to resize. Start a formula with <b>=</b>, for example <b>=B2*C2</b> or <b>=SUM(C2:C5)</b>.</div>'+
  '<p role="alert" hidden></p><div class="gridActions">'+(existing?button('delete','Delete table','gridDanger'):'')+
  button('cancel','Cancel','outline')+button('apply',existing?'Save table':'Insert table','primary')+'</div>';
 const find=s=>dialog.querySelector(s),control=a=>find('[data-grid="'+a+'"]');
 const table=find('table'),fx=find('.gridFormula input'),output=find('output'),width=find('.gridTools input');
 const calc=find('select'),message=find('[role=alert]'),reshape=find('.gridReshape');
 find('.gridClose').setAttribute('aria-label','Close table editor');
 control('removeRow').setAttribute('aria-label','Delete row');
 control('removeCol').setAttribute('aria-label','Delete column');
 const warn=text=>{message.textContent=text;message.hidden=!text};
 const selected=()=>rows[row][col];
 let inputs,results,dirty=false,drag;
 const raw=()=>rows.map(r=>r.map(c=>c.value));
 const values=()=>calculateTable(raw());
 function paint(){
  results=values();
  rows.forEach((r,y)=>r.forEach(({value},x)=>{
   const input=inputs[y][x],formula=value.startsWith('=');
   input.classList.toggle('calculated',formula);
   input.classList.toggle('invalid',formula&&results[y][x].startsWith('#'));
   const show=input===document.activeElement?value:results[y][x];
   if(input.value!==show)input.value=show;
  }));
  output.textContent=selected().value.startsWith('=')?results[row][col]:'';
  output.title=output.textContent;
 }
 function select(r,c){
  row=r;col=c;
  const current=selected();
  find('.gridFormula b').textContent=address(r,c);
  fx.value=current.value;fx.readOnly=!!current.locked;
  width.value=widths[c];
  calc.disabled=!!current.locked;
  find('.gridCurrent')?.classList.remove('gridCurrent');
  inputs[r][c].parentNode.classList.add('gridCurrent');
  paint();
 }
 function fit(){
  table.style.width=(42+widths.reduce((a,b)=>a+b,0))+'px';
  widths.forEach((w,i)=>table.rows[0].cells[i+1].style.width=w+'px');
 }
 function draw(){
  const h=rows.length,w=widths.length;
  find('.gridSize').textContent=h+' × '+w;
  control('removeRow').disabled=h===1;control('removeCol').disabled=w===1;
  if(reshape)reshape.value=w;
  table.innerHTML='<thead><tr><th></th>'+widths.map((_,x)=>'<th scope="col">'+columnName(x)+'<span data-resize="'+x+'" title="Drag to resize"></span></th>').join('')+
   '</tr></thead><tbody>'+rows.map((r,y)=>'<tr><th scope="row">'+(y+1)+'</th>'+r.map((v,x)=>'<td><input autocomplete="off" spellcheck="false" aria-label="'+address(y,x)+'"'+(v.locked?' readonly':'')+'></td>').join('')+'</tr>').join('')+'</tbody>';
  inputs=rows.map((r,y)=>r.map((_,x)=>table.rows[y+1].cells[x+1].firstChild));
  fit();select(row,col);
 }
 function fill(value){
  if(selected().locked)return;
  selected().value=value;dirty=true;warn('');
  if(fx.value!==value)fx.value=value;
  paint();
 }
 function focusCell(r,c){
  const input=inputs[r]?.[c];
  if(!input)return;
  input.focus({preventScroll:true});input.select();input.scrollIntoView({block:'nearest',inline:'nearest'});
 }
 table.addEventListener('focusin',e=>{
  const td=e.target.parentElement;
  if(td.tagName==='TD')select(td.parentElement.rowIndex-1,td.cellIndex-1);
 });
 table.addEventListener('focusout',paint);
 table.oninput=e=>fill(e.target.value);
 fx.oninput=()=>fill(fx.value);
 for(const field of [table,fx])field.onkeydown=e=>{
  if(e.isComposing)return;
  if(e.key==='Enter'){e.preventDefault();focusCell(Math.min(row+1,rows.length-1),col)}
  if(e.target!==fx&&['ArrowDown','ArrowUp'].includes(e.key)){e.preventDefault();focusCell(row+(e.key==='ArrowUp'?-1:1),col)}
 };
 table.onpaste=e=>{
  const text=e.clipboardData.getData('text/plain').replace(/\r\n?/g,'\n').replace(/\n$/,'');
  if(!/[\t\n]/.test(text))return;
  e.preventDefault();
  const list=text.split('\n').map(s=>s.split('\t'));
  if(list.some((line,i)=>line.some((_,j)=>!rows[row+i]?.[col+j]||rows[row+i][col+j].locked))){
   warn('Add enough empty rows and columns for the pasted cells first.');return;
  }
  list.forEach((line,i)=>line.forEach((s,j)=>rows[row+i][col+j].value=s));
  dirty=true;warn('');select(row,col);
 };
 calc.onchange=()=>{
  const fn=calc.value;calc.value='';
  if(!fn)return;
  if(!row&&!col){warn('Select an empty cell below or to the right of your numbers.');return}
  const range=row?address(0,col)+':'+address(row-1,col):'A1:'+address(0,col-1);
  if(selected().value&&!confirm('Replace '+address(row,col)+' with a formula?'))return;
  fill('='+fn+'('+range+')');fx.focus();fx.select();
 };
 function resize(c,n){
  widths[c]=clampWidth(n);if(c===col)width.value=widths[c];
  fit();dirty=true;
 }
 width.onchange=()=>resize(col,Number(width.value)||widths[col]);
 table.onpointerdown=e=>{
  if(e.target.dataset.resize===undefined)return;
  e.preventDefault();
  const c=Number(e.target.dataset.resize);
  select(row,c);drag={x:e.clientX,c,w:widths[c]};table.setPointerCapture(e.pointerId);
 };
 table.onpointermove=e=>{if(drag)resize(drag.c,drag.w+e.clientX-drag.x)};
 table.onlostpointercapture=()=>{drag=null};
 function change(axis,at,delta){
  const vertical=axis==='row';
  const h=rows.length+(vertical?delta:0),w=widths.length+(vertical?0:delta);
  if(h<1||w<1||w>maxCols||w*h>limit){warn('Use up to 38 columns and 2,000 cells per table.');return}
  if(delta<0){
   const cells=vertical?rows[at]:rows.map(r=>r[at]);
   if(cells.some(c=>c.value||c.locked)&&!confirm('Delete '+axis+' '+(vertical?at+1:columnName(at))+' and its contents?'))return;
  }
  // Keep a template's per-item multiplication when inserting another item.
  const products=widths.map((_,x)=>vertical&&delta>0&&x>=2&&at>0&&at<rows.length&&
   [at-1,at].some(y=>rows[y][x].value==='='+address(y,x-2)+'*'+address(y,x-1)));
  rows.forEach((r,y)=>r.forEach((item,x)=>{
   if(item.value.startsWith('='))item.value=adjustFormula(item.value,axis,at,delta,vertical?y:x);
  }));
  if(vertical){
   if(delta>0)rows.splice(at,0,widths.map((_,x)=>cell(products[x]?'='+address(at,x-2)+'*'+address(at,x-1):'')));
   else rows.splice(at,1);
   row=Math.min(at,h-1);
  }else{
   if(delta>0)widths.splice(at,0,defaultWidth);else widths.splice(at,1);
   for(const r of rows)if(delta>0)r.splice(at,0,cell());else r.splice(at,1);
   col=Math.min(at,w-1);
  }
  if(reshape)reshape.parentNode.hidden=true;
  dirty=true;warn('');draw();inputs[row][col].scrollIntoView({block:'nearest',inline:'nearest'});
 }
 if(reshape)reshape.onchange=()=>{
  const w=Number(reshape.value),all=rows.flat();
  if(!Number.isInteger(w)||w<1||w>maxCols||all.length%w){warn('Choose a column count that divides the '+all.length+' selected cells evenly.');reshape.value=widths.length;return}
  rows=Array.from({length:all.length/w},(_,i)=>all.slice(i*w,(i+1)*w));
  widths=rows[0].map(()=>defaultWidth);row=col=0;dirty=true;warn('');draw();
 };
 function cancel(){
  if(!dirty||confirm('Discard your table changes?'))dialog.close();
 }
 dialog.oncancel=e=>{e.preventDefault();cancel()};
 dialog.onclose=()=>dialog.remove();
 dialog.onclick=e=>{
  const name=e.target.closest('[data-grid]')?.dataset.grid;
  if(!name)return;
  if(name==='cancel')return cancel();
  if(name==='above'||name==='below')return change('row',row+(name==='below'?1:0),1);
  if(name==='left'||name==='right')return change('column',col+(name==='right'?1:0),1);
  if(name==='removeRow')return change('row',row,-1);
  if(name==='removeCol')return change('column',col,-1);
  if(name==='delete'&&!confirm('Remove the whole table from this note?'))return;
  try{
   if(name==='delete'||!existing||dirty)apply(name==='delete'?null:rows,widths);
   dialog.close();
  }catch(error){warn(error.message)}
 };
 parent.append(dialog);
 draw();dialog.showModal();
 inputs[row][col].scrollIntoView({block:'nearest',inline:'nearest'});
}
