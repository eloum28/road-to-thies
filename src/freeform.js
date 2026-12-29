// Document and Freeform share a single live Quill document. In Freeform the
// document is an inert background, so pen gestures never edit the original.
Object.assign(sym,{
 ffPaper:'<path d="M6 3h9l4 4v14H5V3zM9 11h6M9 15h5M14 3v5h5"/>',
 ffWrite:'<path d="m3 21 6-2 11-11-4-4L5 15zM13 7l4 4M5 15l4 4M15 20h6"/>',
 ffText:'<path d="M4 7V4h16v3m-8-3v16m-4 0h8"/>',
 ffMarker:'<path d="M3 21h10M6 17l-2-2L16 3l5 5-12 12zM7 12l5 5"/>',
 ffEraser:'<path d="M9 20 3 14 14 3l7 7-10 10H9zM8 9l7 7m-4 4h10"/>',
 ffMove:'<path d="M12 2v20M2 12h20M9 5l3-3 3 3m0 14-3 3-3-3M5 9l-3 3 3 3m14 0 3-3-3-3"/>',
 ffImage:'<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8" cy="9" r="1.5"/><path d="m4 18 5-5 3 3 4-5 5 5"/>',
 ffExpand:'<path d="M4 10V4h6m4 0h6v6m0 4v6h-6m-4 0H4v-6"/>',
 ffRedo:'<path d="m15 4 6 6-6 6M21 10H10a6 6 0 0 0 0 12"/>'
});
function mountFreeform(topic,prepare){
 const panel=$('#freeform'),modes=$('#noteModes'),body=panel.parentElement;
 const host=$('#noteHost'),doc=$('.noteDocument'),root=$('#personalNote');
 const find=sel=>body.querySelector(sel),action=name=>find('[data-ff="'+name+'"]');
 const button=(name,title,symbol,label='')=>'<button type="button" data-ff="'+name+'" title="'+title+'" aria-label="'+title+'">'+(symbol?icon(symbol,18):'')+label+'</button>';
 const tools=[
  ['text','Text','ffText'],['pen','Pen','ffWrite'],['marker','Highlight','ffMarker'],
  ['eraser','Eraser','ffEraser'],['move','Move','ffMove'],['picture','Picture','ffImage']
 ];
 const tips={
  text:'Tap anywhere to type, even on a picture. Drag a picture to move it. Use the arrows to move a text box.',
  pen:'Your pen settings are saved for all notes. Use Move to scroll with your finger.',
  marker:'Highlight text or pictures. Use Move to scroll with your finger.',
  eraser:'Touch a pen or highlighter stroke to erase it. Text and pictures stay in place.',
  move:'Drag text or pictures to move them. Drag empty space to pan the page.'
 };
 const sizes=(list,selected,unit)=>list.map(n=>'<option value="'+n+'" '+(n===selected?'selected':'')+'>'+n+unit+'</option>').join('');
 modes.innerHTML='<div class="ff-tabs" role="group" aria-label="Notebook view">'+
  button('document','Document','ffPaper','Document')+button('freeform','Freeform','ffWrite','Freeform')+'</div>'+
  '<small>Type anywhere or write with a pen</small>';
 find('#noteHeading').insertAdjacentHTML('afterend','<div class="noteFocus">'+
  '<div class="noteZoom" role="group" aria-label="Document text zoom">'+
   button('smaller','Zoom text out','','−')+button('resetZoom','Reset text zoom to 100%')+
   button('larger','Zoom text in','plus')+'</div>'+
  button('tools','Editing tools','slider','Tools')+button('expand','Focus on this note','ffExpand','Focus')+'</div>');
 action('tools').setAttribute('aria-controls','noteFormat noteModes');
 action('tools').setAttribute('aria-expanded','false');
 panel.innerHTML='<div class="ff-tools" role="group" aria-label="Freeform tools">'+
  tools.map(([name,title,symbol])=>button(name,title,symbol,title)).join('')+
  '<input type="file" accept="image/jpeg,image/png,image/webp,image/gif,image/bmp,image/avif" hidden>'+
  '<div class="ff-history">'+button('undo','Undo','undo')+button('redo','Redo','ffRedo')+'</div></div>'+
  '<div class="ff-options"><div class="ff-adjust"><input type="color" aria-label="Ink or text color">'+
  '<select data-for="text" aria-label="Text size">'+sizes(freeSizes,24,' px')+'</select>'+
  '<select data-for="pen" aria-label="Pen width">'+sizes(penWidths,penDefaults.width,' px')+'</select>'+
  '<label class="ff-smoothing" hidden>Smoothing <select aria-label="Pen smoothing">'+
  '<option value="light">Light</option><option value="balanced" selected>Balanced</option><option value="strong">Strong</option></select></label>'+
  '<select data-for="marker" aria-label="Highlighter width">'+sizes([18,28],18,' px')+'</select></div>'+
  button('remove','Delete selected item','bin','Delete')+
  '<div class="ff-zoom">'+button('out','Zoom out','','−')+button('fit','Fit page width','','Fit')+button('in','Zoom in','plus')+'</div></div>'+
  '<div class="ff-window" tabindex="0" aria-label="Freeform page"><div class="ff-stage"><div class="ff-sheet">'+
  '<div class="ff-boxes"></div><svg class="ff-lines" aria-label="Handwriting" role="img"></svg>'+
  '</div></div></div><small class="ff-hint" role="status"></small>';
 const viewport=find('.ff-window'),stage=find('.ff-stage'),page=find('.ff-sheet'),boxes=find('.ff-boxes'),lines=find('.ff-lines');
 const color=find('.ff-adjust input'),picker=find('#freeform [type=file]'),hint=find('.ff-hint'),smoothing=find('.ff-smoothing');
 const size=tool=>find('[data-for="'+tool+'"]');
 const penWidth=size('pen'),penSmoothing=smoothing.querySelector('select');
 const colors={text:'#172d49',pen:penDefaults.color,marker:'#ffca19'};
 const clamp=(value,min,max)=>Math.max(min,Math.min(max,Math.round(value)));
 const px=n=>n+'px';
 let board=topic.board||emptyBoard(),mode='text',active=null,gesture=null,zoom=0,scale=1,height=1280;
 let undo=[],redo=[],lastTyped=null,lastTime=0,animation,loading=false;
 let baseBytes,baseCalendar;
 const sizesByItem=new WeakMap();
 const strokeBottom=new WeakMap();
 const draftBoxes=new WeakMap();
 const here=()=>panel.isConnected&&noteCurrent(notebook)===topic&&!window.tmPin?.locked;
 const indexOf=node=>Array.prototype.indexOf.call(boxes.children,node);
 const at=node=>board.boxes[indexOf(node)];
 const boxData=node=>at(node)||draftBoxes.get(node);
 const busy=()=>panel.toggleAttribute('data-busy',!!gesture||loading);
 function status(){
  action('undo').disabled=!undo.length;
  action('redo').disabled=!redo.length;
  action('freeform').classList.toggle('ff-content',!!(board.boxes.length||board.strokes.length));
  busy();
 }
 function warn(message){hint.textContent=message;hint.classList.add('ff-error')}
 function guide(){hint.textContent=tips[mode];hint.classList.remove('ff-error')}
 function layout(){
  if(panel.hidden||!panel.isConnected)return;
  const fit=Math.min(1.5,viewport.clientWidth/pageWidth);
  if(!zoom&&fit>0&&fit<.52&&stage.style.width==='')zoom=.7;
  scale=zoom||fit||1;
  let bottom=host.offsetHeight+60;
  for(const el of boxes.children)bottom=Math.max(bottom,el.offsetTop+el.offsetHeight);
  for(const stroke of board.strokes){
   if(!strokeBottom.has(stroke)){
    let y=0;
    for(let j=1;j<stroke.points.length;j+=3)y=Math.max(y,stroke.points[j]);
    strokeBottom.set(stroke,y);
   }
   bottom=Math.max(bottom,strokeBottom.get(stroke));
  }
  height=Math.min(pageBottom,Math.max(1280,Math.ceil(viewport.clientHeight/scale),bottom+550));
  page.style.height=px(height);page.style.transform='scale('+scale+')';
  stage.style.width=px(Math.floor(pageWidth*scale));stage.style.height=px(Math.floor(height*scale));
  action('fit').textContent=zoom?'Fit':Math.round(scale*100)+'%';
  action('out').disabled=scale<=.25;action('in').disabled=scale>=2.5;
 }
 function magnify(factor){
  const cx=(viewport.scrollLeft+viewport.clientWidth/2-stage.offsetLeft)/scale;
  const cy=(viewport.scrollTop+viewport.clientHeight/2)/scale;
  zoom=factor?Math.max(.25,Math.min(2.5,scale*factor)):0;
  layout();
  viewport.scrollLeft=factor?cx*scale+stage.offsetLeft-viewport.clientWidth/2:0;
  viewport.scrollTop=cy*scale-viewport.clientHeight/2;
 }
 const observer=new ResizeObserver(layout);
 observer.observe(viewport);observer.observe(host);
 function show(on){
  endDictation(true);
  if(gesture)finish(null,true);
  select(null);
  panel.hidden=!on;doc.hidden=on;host.inert=on;
  if(on){
   baseBytes=undefined;page.prepend(host);
   if(!boxes.children.length&&board.boxes.length)paintBoxes();
   if(!lines.children.length&&board.strokes.length)paintInk();
   choose('text');layout();
   const list=$('#noteTopics'),tab=list.querySelector('[aria-current=true]');
   if(tab&&list.scrollWidth>list.clientWidth)list.scrollLeft=tab.getBoundingClientRect().left-list.getBoundingClientRect().left+list.scrollLeft;
   if(tab&&list.scrollHeight>list.clientHeight)list.scrollTop=tab.getBoundingClientRect().top-list.getBoundingClientRect().top+list.scrollTop;
  }else{
   doc.insertBefore(host,$('#noteLimit'));
  }
  action('document').setAttribute('aria-pressed',String(!on));
  action('freeform').setAttribute('aria-pressed',String(on));
  find('#noteModes small').hidden=on;
  noteSaveStatus();status();
 }
 // Sync may arrive after this note opens. Leave the current tool and existing ink alone.
 panel.restorePen=()=>{
  if(mode!=='pen'||!here())return;
  const saved=penPreferences();
  if(colors.pen!==saved.color)color.value=colors.pen=saved.color;
  if(penWidth.value!==String(saved.width))penWidth.value=String(saved.width);
  if(penSmoothing.value!==saved.smoothing)penSmoothing.value=saved.smoothing;
 };
 function choose(next){
  if(gesture||!here())return;
  if(next!==mode)select(null);
  mode=page.dataset.tool=next;
  const drawing=['pen','marker','eraser'].includes(mode);
  boxes.inert=drawing;
  for(const [name] of tools)if(name!=='picture')action(name).setAttribute('aria-pressed',String(name===mode));
  find('.ff-adjust').hidden=!colors[mode];
  for(const el of find('.ff-adjust').querySelectorAll('select[data-for]'))el.hidden=el.dataset.for!==mode;
  smoothing.hidden=mode!=='pen';
  color.value=colors[mode]||colors.text;
  panel.restorePen();
  guide();
 }
 function select(node){
  if(node!==active){
   lastTyped=null;
   if(active){
    active.classList.remove('ff-selected');
    const area=active.querySelector('textarea');
    area?.blur();
    if(area&&!area.value&&(!at(active)||updateBox(active,null))){active.remove();layout()}
   }
  }
  active=node;
  action('remove').hidden=!node;
  if(!node)return;
  node.classList.add('ff-selected');
  const b=boxData(node);
  if(b?.text!==undefined&&mode==='text'){
   color.value=colors.text=b.color;size('text').value=b.size;
  }
 }
 // Reuse the byte counts for unchanged pictures and strokes. Counting the
 // whole account for every pointer-up can make ink lag on a large notebook.
 function storageBytes(item){
  if(sizesByItem.has(item))return sizesByItem.get(item);
  const text=JSON.stringify(item);
  // Include JSONB separator spacing, conservatively counting punctuation in strings.
  const bytes=new Blob([text]).size+(text.match(/[:,]/g)||[]).length+2;
  sizesByItem.set(item,bytes);return bytes;
 }
 function boardBytes(value){
  let bytes=60;
  for(const item of value.boxes)bytes+=storageBytes(item);
  for(const stroke of value.strokes)bytes+=storageBytes(stroke);
  return bytes;
 }
 function fits(value){
  if(baseBytes===undefined||baseCalendar!==notebook.calendar){
   const payload=getSyncPayload();
   delete payload.notebook.topics.find(t=>t.id===topic.id).board;
   baseBytes=storageBytes(payload);baseCalendar=notebook.calendar;
  }
  const bytes=boardBytes(value);
  if(baseBytes+bytes<=9300000||bytes<boardBytes(board))return true;
  warn('Storage is nearly full. Save a backup and remove a picture before adding more.');return false;
 }
 // Every edit replaces the board. The sync engine and undo stack can still
 // reference earlier snapshots, including edits in flight to another device.
 function commit(next,typing=null){
  if(!here())return false;
  if(next.boxes.length>500||next.strokes.length>10000){warn('This page is full. Start another topic to continue.');return false}
  if(!fits(next))return false;
  topic.board=next;
  const now=Date.now();
  if(!typing||typing!==lastTyped||now-lastTime>1000)undo=[...undo.slice(-59),board];
  lastTyped=typing;lastTime=now;redo=[];board=next;
  persistNotebook();status();guide();return true;
 }
 function history(back){
  const from=back?undo:redo,to=back?redo:undo;
  if(!from.length||gesture||!here())return;
  if(!fits(from.at(-1)))return;
  active=null;lastTyped=null;action('remove').hidden=true;
  to.push(board);topic.board=board=from.pop();
  persistNotebook();paintBoxes();paintInk();layout();status();guide();
 }
 function updateBox(node,box,typing=false){
  const list=board.boxes.slice(),i=indexOf(node);
  if(box)list[i]=box;
  else if(i<list.length)list.splice(i,1);
  else return true;
  return commit({...board,boxes:list},typing?node:null);
 }
 function position(node,b){
  Object.assign(node.style,{left:px(b.x),top:px(b.y),width:px(b.w)});
  const area=node.querySelector('textarea');
  if(area){
   area.style.fontSize=px(b.size);area.style.color=b.color;
   area.style.height='1px';
   area.style.height=px(Math.max(40,area.scrollHeight));
  }
 }
 function makeBox(b){
  const node=document.createElement('div');
  node.className='ff-box';
  if(b.data){
   const img=document.createElement('img');img.src=b.data;img.alt=b.name;img.draggable=false;
   img.onload=layout;node.append(img);
  }else{
   draftBoxes.set(node,b);
   const area=document.createElement('textarea');
   area.rows=1;area.maxLength=20000;area.value=b.text;area.placeholder='Type here';
   area.setAttribute('aria-label','Freeform text');area.spellcheck=true;
   area.onfocus=()=>select(node);
   area.oninput=()=>{
    const before=boxData(node),next={...before,text:area.value.replaceAll('\0','')};
    if(!updateBox(node,next,true))area.value=before.text;else if(next.text!==area.value)area.value=next.text;
    position(node,at(node)||before);layout();
   };
   node.append(area);
  }
  node.insertAdjacentHTML('beforeend','<span class="ff-grip" data-grip="drag" title="Move">'+icon('ffMove',20)+'</span><span class="ff-grip" data-grip="resize" title="Resize"></span>');
  boxes.append(node);position(node,b);
  return node;
 }
 function paintBoxes(){boxes.replaceChildren();for(const b of board.boxes)makeBox(b)}
 function addText(x,y){
  select(null);
  if(board.boxes.length>=500)return warn('This page has 500 objects. Start another topic to continue.');
  const left=clamp(x-5,0,pageWidth-100);
  const node=makeBox({x:left,y:clamp(y-18,0,pageBottom-80),w:Math.min(360,pageWidth-left),text:'',size:Number(size('text').value),color:colors.text});
  select(node);node.querySelector('textarea').focus({preventScroll:true});
  layout();
 }
 function remove(){
  const node=active;if(!node)return;
  if(!updateBox(node,null))return;
  node.remove();active=null;select(null);layout();
 }
 function applyFormat(){
  colors[mode]=color.value;
  if(!active||mode!=='text'||!active.querySelector('textarea'))return;
  const old=at(active),b=boxData(active);
  const updated={...b,size:Number(size('text').value),color:color.value};
  if(!old)draftBoxes.set(active,updated);
  if(!old||updateBox(active,updated)){position(active,updated);layout()}
 }
 async function picture(file,x,y){
  if(!file||loading||gesture)return;
  loading=true;busy();hint.textContent='Preparing picture…';
  try{
   if(!/^image\/(jpeg|png|webp|gif|bmp|avif)$/i.test(file.type))throw Error('Choose a PNG, JPEG, WebP, GIF, BMP or AVIF picture.');
   const {name,data}=await prepare(file);
   if(!here()||panel.hidden)return;
   const w=Math.min(380,Math.max(180,Math.round(viewport.clientWidth/scale*.6)));
   const b={x:clamp(x,0,pageWidth-w),y:clamp(y,0,pageBottom-80),w,name,data};
   select(null);
   if(commit({...board,boxes:[...board.boxes,b]})){
    choose('move');select(makeBox(b));layout();
   }
  }catch(e){warn(e.message||'Could not insert this picture.')}
  finally{loading=false;busy()}
 }
 function insertPicture(file){picture(file,viewport.scrollLeft/scale+32,viewport.scrollTop/scale+55)}
 picker.onchange=()=>{insertPicture(picker.files[0]);picker.value=''};
 body.addEventListener('paste',e=>{
  if(panel.hidden||!e.target.closest('#freeform,#noteModes'))return;
  const file=e.clipboardData.files[0];
  if(file){e.preventDefault();insertPicture(file)}
 });
 viewport.ondragover=e=>e.preventDefault();
 viewport.ondrop=e=>{e.preventDefault();picture(e.dataTransfer.files[0],...point(e))};
 function rememberPen(field,value){
  if(mode==='pen'&&here())setPenPreference(field,value);
 }
 color.onchange=()=>{applyFormat();rememberPen('color',color.value)};
 penWidth.onchange=()=>rememberPen('width',Number(penWidth.value));
 penSmoothing.onchange=()=>rememberPen('smoothing',penSmoothing.value);
 size('text').onchange=applyFormat;
 function line(s){
  const path=document.createElementNS('http://www.w3.org/2000/svg','path');
  path.setAttribute('fill',s.color);
  if(s.width>=18)path.setAttribute('opacity','.38');
  path.setAttribute('d',freeInk.path(s.points,s.width));
  lines.append(path);return path;
 }
 function paintInk(){lines.replaceChildren();for(const s of board.strokes)line(s)}
 function point(e,r=page.getBoundingClientRect()){
  return [(e.clientX-r.left)/scale,(e.clientY-r.top)/scale];
 }
 function sample(g,e,rect){
  const [x,y]=point(e,rect);
  if(g.type==='erase'){
   const steps=Math.max(1,Math.ceil(Math.hypot(x-g.x,y-g.y)/9));
   board.strokes.forEach((s,i)=>{
    if(g.removed.has(i))return;
    for(let k=1;k<=steps;k++){
     if(!freeInk.hit(s.points,g.x+(x-g.x)*k/steps,g.y+(y-g.y)*k/steps,10+s.width/2))continue;
     g.removed.add(i);lines.children[i].style.display='none';break;
    }
   });
   g.x=x;g.y=y;
  }else if(g.type==='ink'){
   if(!g.pen)return freeInk.add(g.stroke.points,x,y);
   const added=g.pen.sample(x,y,e.pointerType==='pen'?e.pressure:.5);
   if(g.pen.full()){
    g.path.setAttribute('d',freeInk.path(g.pen.seal(),g.stroke.width));
    g.parts.push(g.path);g.path=line(g.stroke);
   }
   return added;
  }else if(g.type==='pan'){
   viewport.scrollLeft=g.left+g.cx-e.clientX;
   viewport.scrollTop=g.top+g.cy-e.clientY;
  }else{
   const {original:b,node}=g;
   // Measure the tap tolerance in screen pixels so it stays the same at any zoom.
   if(g.textTap){
    if(Math.hypot(e.clientX-g.textTap.x,e.clientY-g.textTap.y)<5)return;
    g.textTap=null;
    select(node);
   }
   g.box=g.type==='resize'?{...b,w:clamp(b.w+x-g.x,80,pageWidth-b.x)}:
    {...b,x:clamp(b.x+x-g.x,0,pageWidth-b.w),y:clamp(b.y+y-g.y,0,pageBottom-80)};
   position(node,g.box);
  }
 }
 function trace(g,e){
  // Coalesced samples all use the same page transform. Include the actual
  // event as well in case the browser omitted the newest position.
  const rect=page.getBoundingClientRect();
  let changed=false;
  for(const item of e.getCoalescedEvents?.()||[])if(sample(g,item,rect))changed=true;
  if(sample(g,e,rect))changed=true;
  if(!changed)return;
  if(g.pen){
   g.path.setAttribute('d',freeInk.path(g.pen.preview(),g.stroke.width));
  }else if(!animation)animation=requestAnimationFrame(()=>{
   animation=null;g.path.setAttribute('d',freeInk.path(g.stroke.points,g.stroke.width));
  });
 }
 page.onpointerdown=e=>{
  if(gesture||!e.isPrimary||!here())return;
  const [x,y]=point(e),node=e.target.closest('.ff-box'),grip=e.target.closest('[data-grip]');
  const erasing=mode==='eraser'||(e.pointerType==='pen'&&(e.button===5||e.buttons===32));
  const drawing=erasing||mode==='pen'||mode==='marker';
  if(e.button!==0&&!erasing)return;
  let g={id:e.pointerId,x,y};
  if(drawing){
   // A palm or a finger must never paint or erase while using the stylus.
   e.preventDefault();
   if(e.pointerType==='touch')return;
   select(null);
   if(erasing)Object.assign(g,{type:'erase',removed:new Set()});
   else{
    const stroke={color:colors[mode],width:Number(size(mode).value),points:[]};
    Object.assign(g,{type:'ink',stroke,path:line(stroke)});
    if(mode==='pen')Object.assign(g,{pen:freeInk.pen(penSmoothing.value),parts:[]});
   }
  }else if(node&&(grip||mode==='move'||e.target.tagName==='IMG')){
   const original=boxData(node);
   if(!original)return;
   if(mode==='text'&&!grip&&original.data)g.textTap={x:e.clientX,y:e.clientY};
   else select(node);
   Object.assign(g,{type:grip?.dataset.grip||'drag',node,original,box:original});
  }else if(mode==='move'){
   select(null);
   Object.assign(g,{type:'pan',left:viewport.scrollLeft,top:viewport.scrollTop,cx:e.clientX,cy:e.clientY});
  }else return;
  e.preventDefault();page.setPointerCapture(e.pointerId);
  gesture=g;busy();
  if(g.path)trace(g,e);else sample(g,e);
 };
 page.onclick=e=>{
  if(mode==='text'&&!gesture&&here()&&e.target===page&&!ignoreClick)addText(...point(e));
 };
 let ignoreClick=false;
 page.addEventListener('pointerdown',()=>{if(!gesture)ignoreClick=false},true);
 page.onpointermove=e=>{
  const g=gesture;
  if(!g||g.id!==e.pointerId)return;
  if(g.path)trace(g,e);else sample(g,e);
 };
 function finish(e,cancel=false){
  const g=gesture;
  if(!g||e&&e.pointerId!==g.id)return;
  gesture=null;ignoreClick=true;busy();
  cancelAnimationFrame(animation);animation=null;
  if(!here())cancel=true;
  if(!cancel&&e)sample(g,e);
  if(g.textTap){
   if(!cancel)addText(g.x,g.y);
   return;
  }
  if(g.type==='ink'){
   // The saved stroke is a single selectable, erasable and undoable object.
   for(const part of g.parts||[])part.remove();
   const stroke={...g.stroke,points:g.pen?g.pen.finish():freeInk.simplify(g.stroke.points)};
   if(cancel||!stroke.points.length||!commit({...board,strokes:[...board.strokes,stroke]}))g.path.remove();
   else g.path.setAttribute('d',freeInk.path(stroke.points,stroke.width));
  }else if(g.removed?.size){
   if(!cancel)commit({...board,strokes:board.strokes.filter((_,i)=>!g.removed.has(i))});
   paintInk();
  }else if(g.node){
   const {x,y,w}=g.box,old=g.original;
   if(!cancel&&!at(g.node))draftBoxes.set(g.node,g.box);
   else if(cancel||((x!==old.x||y!==old.y||w!==old.w)&&!updateBox(g.node,g.box)))position(g.node,old);
  }
  layout();
 }
 page.onpointerup=e=>finish(e);
 page.onpointercancel=page.onlostpointercapture=e=>finish(e,true);
 // Focus is a view of the mounted editor. Neither text zoom nor tools change the note.
 let percent=120,returnY=0;
 function setZoom(value){
  percent=clamp(value,80,200);
  body.style.setProperty('--reading-scale',percent/100);
  action('resetZoom').textContent=percent+'%';
  action('smaller').disabled=percent===80;
  action('larger').disabled=percent===200;
 }
 function setTools(open){
  body.classList.toggle('noteToolsOpen',open);
  action('tools').setAttribute('aria-expanded',String(open));
 }
 // Keep the first visible paragraph in place when lines wrap at a new width.
 function reflow(change){
  const top=root.getBoundingClientRect().top;
  const line=panel.hidden&&root.scrollTop>0&&Array.from(root.children).find(p=>p.getBoundingClientRect().bottom>top);
  const fraction=line?(top-line.getBoundingClientRect().top)/(line.offsetHeight||1):0;
  const y=viewport.scrollTop/scale;
  change();layout();
  if(line)root.scrollTop+=line.getBoundingClientRect().top-root.getBoundingClientRect().top+fraction*line.offsetHeight;
  if(!panel.hidden)viewport.scrollTop=y*scale;
 }
 function expand(){
  const on=!body.classList.contains('ff-expanded');
  if(on)returnY=window.scrollY;
  const btn=action('expand'),label=on?'Exit focus':'Focus on this note';
  reflow(()=>{
   body.classList.toggle('ff-expanded',on);
   btn.innerHTML=icon(on?'close':'ffExpand')+(on?'Exit focus':'Focus');
   btn.title=on?'Exit focus (Esc)':label;btn.setAttribute('aria-label',label);
   setZoom(percent);
  });
  if(!on)window.scrollTo(0,returnY);
  btn.focus({preventScroll:true});
 }
 // A background sync may remount this very same topic while it is being read.
 body.readFocus=()=>({id:topic.id,free:!panel.hidden,tools:body.classList.contains('noteToolsOpen'),
  percent,returnY,zoom,x:viewport.scrollLeft,y:viewport.scrollTop,scroll:root.scrollTop});
 body.restoreFocus=state=>{
  if(state.free!==doc.hidden)show(state.free);
  zoom=state.zoom;percent=state.percent;setTools(state.tools);expand();
  returnY=state.returnY;
  viewport.scrollLeft=state.x;viewport.scrollTop=state.y;root.scrollTop=state.scroll;
 };
 function onControl(e){
  const name=e.target.closest('[data-ff]')?.dataset.ff;
  if(!name||!here()||gesture)return;
  if(name==='freeform'||name==='document'){
   if(name==='document'&&body.classList.contains('ff-expanded'))setTools(true);
   show(name==='freeform');return;
  }
  if(name==='expand')return expand();
  if(name==='tools')return reflow(()=>setTools(!body.classList.contains('noteToolsOpen')));
  if(name==='larger'||name==='smaller'||name==='resetZoom')
   return reflow(()=>setZoom(name==='resetZoom'?100:percent+(name==='larger'?10:-10)));
  if(name==='undo'||name==='redo')return history(name==='undo');
  if(name==='picture')return picker.click();
  if(name==='remove')return remove();
  if(name==='in'||name==='fit'||name==='out')return magnify(name==='fit'?0:name==='in'?1.25:.8);
  choose(name);
 }
 find('.noteFocus').onclick=modes.onclick=panel.onclick=onControl;
 body.addEventListener('keydown',e=>{
  if(panel.hidden||!here()||e.isComposing||!e.target.closest('#freeform,#noteModes'))return;
  const key=e.key.toLowerCase();
  if((e.ctrlKey||e.metaKey)&&['z','y'].includes(key)){
   e.preventDefault();history(key==='z'&&!e.shiftKey);
  }else if(key==='escape'){
   e.preventDefault();
   if(gesture)finish(null,true);
   else if(active){select(null);viewport.focus({preventScroll:true})}
   else if(body.classList.contains('ff-expanded'))expand();
  }else if(key==='delete'&&active&&e.target.tagName!=='TEXTAREA'){
   e.preventDefault();remove();
  }else if(key==='enter'&&e.target===viewport){
   e.preventDefault();choose('text');addText(viewport.scrollLeft/scale+40,viewport.scrollTop/scale+65);
  }
 });
 show(!!(board.boxes.length||board.strokes.length));
}
