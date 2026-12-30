// Jump selections stay local to the dialog until the reader confirms.
function jumpNumber(text){
 const raw=text.trim().replace(/[٠-٩]/g,x=>x.charCodeAt(0)-1632).replace(/[۰-۹]/g,x=>x.charCodeAt(0)-1776);
 return /^\d{1,3}$/.test(raw)?Number(raw):0
}
function jumpSurah(text){
 const number=jumpNumber(text);
 if(number)return number<=M.length?number:0;
 const q=fold(text);
 if(!q||/^\d+$/.test(q))return 0;
 // Prefer an exact name over a prefix such as An-Nasr when typing An-Nas.
 let best=0,score=0;
 for(const [i,m] of M.entries()){
  for(const label of [m.name,m.ar,m.en,m.fr]){
   const name=fold(label);
   const rank=name===q?3:name.startsWith(q)?2:name.includes(q)?1:0;
   if(rank>score){best=i+1;score=rank}
  }
 }
 return best
}
function jumpTarget(s,v,key,n){
 if(!Number.isInteger(n)||n<1)return null;
 if(key==='surah'&&n<=M.length)return [n,n===s?v:1];
 if(key==='ayah'&&n<=COUNTS[s-1])return [s,n];
 if(key==='page'&&n<=groups.pages.length)return M[s-1].pages[v-1]===n?[s,v]:groups.pages[n-1];
 return null
}

// A deliberate verse jump should skip the introduction even for ayah 1.
// Ordinary chapter opens still show the title and study controls.
let jumpAnchor=null,jumpObserver=null;
function releaseJump(){
 if(!jumpAnchor)return;
 jumpObserver?.disconnect();
 removeEventListener('resize',reflowJump);
 jumpAnchor=null
}
function positionJump(el){
 const verses=$('verses'),bar=$('readerbar').getBoundingClientRect();
 const top=bar.bottom+15,rect=el.getBoundingClientRect();
 const end=verses.nextElementSibling.getBoundingClientRect();
 // The last ayah needs enough room below it to reach the sticky toolbar.
 const padding=Math.max(70,Math.ceil(innerHeight-top-(end.bottom-rect.top))+1);
 const y=scrollY+rect.top-top;
 verses.parentElement.style.paddingBottom=padding+'px';
 scrollTo(0,Math.max(0,y))
}
function reflowJump(){
 if(!jumpAnchor)return;
 if(manualScroll||auto||!jumpAnchor.isConnected||jumpAnchor!==$('v'+current[1])){
  releaseJump();return
 }
 if(!sheet.open)align()
}
function jumpRead(s,v){
 navigate('read',s,v);
 const el=$('v'+v);
 if(!el?.isConnected)return;
 jumpAnchor=el;
 el.classList.add('jump-target');
 align();
 // Reflow after the keyboard closes, the font loads or the device rotates.
 // Stop following the target as soon as the reader starts scrolling.
 addEventListener('resize',reflowJump);
 if(typeof ResizeObserver==='function'){
  jumpObserver??=new ResizeObserver(reflowJump);
  jumpObserver.observe($('verses'));
  jumpObserver.observe($('readerbar'))
 }
}

// Native kinetic scrolling and scroll snapping work offline. Duplicate edge
// rows let a reader roll through the first and last entries in either direction.
function jumpWheel(wheel,label,choose){
 const buffer=16;
 let count=0,selected=0,active,settle;
 const wrap=n=>1+((n-1)%count+count)%count;
 function center(){
  const row=wheel.firstElementChild.offsetHeight;
  const index=Math.round((wheel.scrollTop+wheel.clientHeight/2)/row-.5);
  return wheel.children[index]
 }
 function paint(item){
  if(active===item)return;
  active?.classList.remove('picked');
  item.classList.add('picked');active=item;
 }
 function alignItem(){
  const item=wheel.children[buffer+selected-1];
  const y=(buffer+selected-.5)*item.offsetHeight-wheel.clientHeight/2;
  if(Math.abs(wheel.scrollTop-y)>.5)wheel.scrollTop=y;
  paint(item)
 }
 function update(n,total,rolling){
  if(total!==count){
   count=total;
   wheel.setAttribute('aria-valuemax',count);
   wheel.innerHTML=Array.from({length:count+2*buffer},(_,i)=>{
    const value=wrap(i-buffer+1);
    return `<div aria-hidden="true" data-value="${value}">${esc(label(value))}</div>`
   }).join('');
  }
  selected=n;
  wheel.setAttribute('aria-valuenow',n);
  wheel.setAttribute('aria-valuetext',label(n));
  if(!rolling)alignItem()
 }
 function settleWheel(){
  clearTimeout(settle);
  if(!wheel.isConnected||!sheet.open)return;
  // Only move between equivalent rows after the scroll has settled.
  const item=center();
  if(item&&Number(item.dataset.value)===selected)alignItem()
 }
 wheel.onscroll=()=>{
  if(!wheel.isConnected||!sheet.open)return;
  const item=center();
  if(!item)return;
  paint(item);
  const n=Number(item.dataset.value);
  // A linked wheel can move without changing our selection. In particular
  // a page update must not move a chosen verse to the start of that page.
  if(n!==selected)choose(n,true);
  clearTimeout(settle);
  settle=setTimeout(settleWheel,180)
 };
 wheel.onclick=e=>{
  const item=e.target.closest('[data-value]');
  if(item&&item!==active)choose(Number(item.dataset.value),false)
 };
 wheel.onkeydown=e=>{
  const steps={ArrowUp:-1,ArrowDown:1,PageUp:-5,PageDown:5};
  if(e.key==='Home'||e.key==='End'||Object.hasOwn(steps,e.key)){
   e.preventDefault();e.stopPropagation();
   choose(e.key==='Home'?1:e.key==='End'?count:wrap(selected+steps[e.key]),false)
  }
 };
 return update
}

function jump(){
 let [s,v]=modal==='tafsir'||modal==='onewords'?studying:current;
 const fields=[
  ['surah','chapter',sr(),t('Name or number','Nom ou numéro')],
  ['ayah','verse',ay(),''],
  ['page','jumpPage','Page','']
 ];
 const columns=fields.map(([key,id,label,hint])=>`<div class="jump-col">
  <label id="${id}Label" for="${id}">${label}</label>
  <input id="${id}" type="text" dir="auto" inputmode="${key==='surah'?'text':'numeric'}" maxlength="64" placeholder="${hint}" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="go" aria-describedby="jumpInfo">
  <div class="jump-track">
   <div class="jump-wheel" data-wheel="${key}" role="spinbutton" tabindex="0" aria-labelledby="${id}Label" aria-valuemin="1"></div>
  </div>
 </div>`).join('');
 panel('jump',t('Jump to a verse','Aller à un verset'),`<div id="jumpForm">
  <div class="jump-columns">${columns}</div>
  <small id="jumpInfo" role="status" aria-live="polite"></small>
  <div class="jump-actions">
   <button type="button" class="linebtn" id="jumpTafsir">${t('Go to Tafsir','Voir le tafsir')}</button>
   <button type="button" class="primary" id="jumpGo"></button>
  </div>
 </div>`);
 const form=$('jumpForm'),info=$('jumpInfo'),read=$('jumpGo'),tafsir=$('jumpTafsir');
 const inputs={},wheels={};
 let editStart;
 const limits=()=>({surah:M.length,ayah:COUNTS[s-1],page:groups.pages.length});
 function refresh(editing,rolling){
  const chapter=M[s-1],i=v-1,max=limits(),values={surah:s,ayah:v,page:chapter.pages[i]};
  for(const [key] of fields){
   const input=inputs[key];
   input.removeAttribute('aria-invalid');
   if(key!==editing)input.value=key==='surah'?'':values[key];
   wheels[key](values[key],max[key],key===rolling)
  }
  read.disabled=tafsir.disabled=false;
  read.textContent=t('Go to ','Aller à ')+s+':'+v;
  info.textContent=`${s}:${v} · Juz ${chapter.juz[i]} · Hizb ${chapter.hizb[i]} · Ruku ${chapter.ruku[i]}`
 }
 function select(key,n,editing=false,rolling=false){
  // Resolve every prefix against the selection before typing. For example,
  // entering page 50 must not lose the chosen ayah while previewing page 5.
  const [fromS,fromV]=editing&&editStart?.key===key?editStart.ref:[s,v];
  const next=jumpTarget(fromS,fromV,key,n);
  if(!next){
   inputs[key].setAttribute('aria-invalid','true');
   read.disabled=tafsir.disabled=true;
   read.textContent=t('Go to ayah','Aller au verset');
   info.textContent=key==='surah'?t('Enter a surah name or 1–114.','Saisissez une sourate ou 1–114.'):
    t('Enter a number from 1 to ','Saisissez un nombre de 1 à ')+limits()[key]+'.';
   return
  }
  [s,v]=next;
  if(!editing&&editStart)editStart.ref=[s,v];
  refresh(editing?key:null,rolling?key:null)
 }
 for(const [key,id] of fields){
  const input=inputs[key]=$(id);
  const wheel=form.querySelector('[data-wheel="'+key+'"]');
  wheels[key]=jumpWheel(wheel,n=>key==='surah'?n+'. '+M[n-1].name:String(n),
   (n,rolling)=>select(key,n,false,rolling));
  input.onfocus=()=>{editStart={key,ref:[s,v]};input.select()};
  input.onblur=()=>{editStart=null};
  input.oninput=()=>{
   if(key==='surah'&&!input.value.trim()){
    if(editStart?.key===key)[s,v]=editStart.ref;
    refresh();return
   }
   select(key,key==='surah'?jumpSurah(input.value):jumpNumber(input.value),true)
  }
 }
 refresh();
 form.onkeydown=e=>{
  if(e.key==='Enter'&&!e.isComposing&&e.target.tagName!=='BUTTON'){
   e.preventDefault();read.click()
  }
 };
 read.onclick=()=>jumpRead(s,v);
 tafsir.onclick=()=>{
  studyPanel(s,v,'tafsir');
  sheet.querySelector('.title button')?.focus({preventScroll:true})
 }
}
