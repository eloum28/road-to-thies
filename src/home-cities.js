// Public city centres. The first two also match the no-query forecast for older clients.
const homePlaces=[
 {name:'Shrewsbury',admin1:'Massachusetts',country:'United States',code:'US',lat:42.29,lon:-71.71,zone:'America/New_York'},
 {name:'Thiès',admin1:'Thiès',country:'Senegal',code:'SN',lat:14.79,lon:-16.93,zone:'Africa/Dakar'},
 {name:'New York',admin1:'New York',country:'United States',code:'US',lat:40.7128,lon:-74.006,zone:'America/New_York'},
 {name:'Casablanca',admin1:'Casablanca-Settat',country:'Morocco',code:'MA',lat:33.5731,lon:-7.5898,zone:'Africa/Casablanca'}
];
const usFlag='<svg width="24" height="16" viewBox="0 0 24 16" aria-hidden="true">'+
 '<rect width="24" height="16" fill="#fff"/><path stroke="#bb3f49" stroke-width="1.25" d="M0 .62H24M0 3.08H24M0 5.54H24M0 8H24M0 10.46H24M0 12.92H24M0 15.38H24"/>'+
 '<path fill="#344e7e" d="M0 0h11v8.6H0z"/><path stroke="#fff" stroke-dasharray="1 1" d="M1 1.5h9M2 3.4h7M1 5.3h9M2 7.2h7"/></svg>';
const maFlag='<svg width="24" height="16" viewBox="0 0 24 16" aria-hidden="true"><rect width="24" height="16" fill="#c1272d"/>'+
 '<path d="M12 3.5 14.65 11.64 7.72 6.61H16.28L9.35 11.64Z" fill="none" stroke="#006233" stroke-width="1.1"/></svg>';
function homePlaceMark(city){
 const mark=city.code==='US'?usFlag:city.code==='SN'?flag:city.code==='MA'?maFlag:escapeHTML(city.code);
 return '<span class="tm-country" aria-hidden="true">'+mark+'</span>';
}
function homePlaceLabel(city){
 const state=city.admin1==='Massachusetts'?'MA':city.admin1==='New York'?'NY':city.admin1;
 const region=city.code==='US'&&state?state:city.country;
 return city.name===region?city.name:city.name+', '+region;
}
function homeCityButton(city,i){
 const full=homePlaceLabel(city),label=escapeHTML(full);
 const suffix=full.slice(city.name.length);
 const text=escapeHTML(city.name)+(suffix?'<span class="tm-region">'+escapeHTML(suffix)+'</span>':'');
 return '<button type="button" class="tm-choose" data-choose-city="'+i+'" aria-label="Change city '+(i+1)+', '+label+'" aria-haspopup="dialog" title="Change city · '+label+'">'+
  homePlaceMark(city)+'<span class="tm-place">'+text+'</span>'+icon('down',17)+'</button>';
}
function sameHomePlace(a,b){
 // Geocoders may round a city centre differently from the quick choices.
 return a.code===b.code&&a.zone===b.zone&&Math.abs(a.lat-b.lat)<.05&&Math.abs(a.lon-b.lon)<.05&&
  a.name.localeCompare(b.name,'en',{sensitivity:'base'})===0;
}
function chooseHomeCity(button){
 const slot=Number(button.dataset.chooseCity),owner=homeState,current=homeCities[slot];
 if(!current||!owner)return;
 homeDialog('Choose a city','<div class="tm-city-picker">'+
  '<label>'+icon('search',19)+'<input id="cityQuery" role="combobox" aria-label="Search cities worldwide" aria-autocomplete="list" aria-expanded="true" aria-controls="cityChoices" placeholder="Search cities worldwide" autocomplete="off" maxlength="100" spellcheck="false"></label>'+
  '<div role="status" id="cityMessage"></div><div id="cityChoices" role="listbox" aria-label="Cities"></div>'+
  '<a class="tm-weather-credit" '+homeHref('https://open-meteo.com/en/docs/geocoding-api')+'>Places by GeoNames via Open-Meteo '+icon('external',12)+'</a></div>');
 const dlg=$('#homeDialog'),input=$('#cityQuery'),list=$('#cityChoices'),message=$('#cityMessage');
 const active=()=>dlg.open&&input.isConnected&&owner===homeState&&!window.tmPin?.locked;
 // Anchor under the chosen heading on desktop, keeping the results inside the viewport.
 function position(){
  const r=button.getBoundingClientRect(),vv=window.visualViewport;
  const height=vv?.height||innerHeight,top=vv?.offsetTop||0;
  const x=Math.max(10,Math.min(r.left-10,innerWidth-dlg.offsetWidth-10));
  const y=Math.max(10,Math.min(r.bottom-top+6,height-330));
  dlg.style.setProperty('--city-left',x+'px');
  dlg.style.setProperty('--city-top',top+y+'px');
  dlg.style.setProperty('--city-height',Math.max(140,height-y-10)+'px');
 }
 const quick=[...homePlaces];
 if(!quick.some(p=>sameHomePlace(p,current)))quick.unshift(current);
 let cities=[],highlight=-1,timer,request;
 function select(i){
  list.children[highlight]?.removeAttribute('data-highlight');
  highlight=i;
  const el=list.children[i];
  if(!el){input.removeAttribute('aria-activedescendant');return}
  input.setAttribute('aria-activedescendant',el.id);
  el.dataset.highlight='';
  el.scrollIntoView({block:'nearest'});
 }
 function paint(items,hint){
  cities=items;
  message.textContent=hint;
  list.innerHTML=cities.map((p,i)=>{
   const here=sameHomePlace(p,current);
   const region=[p.admin1!==p.name&&p.admin1,p.country].filter(Boolean).join(', ');
   return '<div role="option" id="cityChoice'+i+'" aria-selected="'+here+'" data-choice="'+i+'">'+homePlaceMark(p)+
    '<div><strong>'+escapeHTML(p.name)+'</strong><small>'+escapeHTML(region)+'</small></div>'+(here?icon('done',19):'')+'</div>';
  }).join('');
  list.scrollTop=0;
  select(-1);
 }
 function choose(i){
  if(!active()||!cities[i])return;
  dlg.close();
  setHomeCity(slot,cities[i]);
  $('[data-choose-city="'+slot+'"]')?.focus({preventScroll:true});
 }
 const fold=s=>s.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
 input.oninput=()=>{
  clearTimeout(timer);request?.abort();request=null;
  const q=input.value.trim();
  if(!q){paint(quick,'Quick choices');return}
  const local=quick.filter(p=>fold(homePlaceLabel(p)).includes(fold(q)));
  if(q.length<2||location.protocol==='file:'){
   paint(local,q.length<2?'Type at least two letters':'Use the online site to search more cities');
   return;
  }
  paint(local,'Searching…');
  timer=setTimeout(async()=>{
   if(!active())return;
   const controller=new AbortController();
   request=controller;
   const timeout=setTimeout(()=>controller.abort(),8500);
   const valid=()=>active()&&request===controller&&q===input.value.trim();
   try{
    const res=await fetch('/api/cities?q='+encodeURIComponent(q),{signal:controller.signal});
    if(!res.ok)throw Error();
    const rows=await res.json();
    if(!valid())return;
    const places=[...local];
    for(const p of rows.map(cleanHomeCity))if(p&&!places.some(c=>sameHomePlace(c,p)))places.push(p);
    paint(places,places.length?'Search results':'No cities found. Try adding a state or country.');
   }catch{
    if(valid())paint(local,'City search unavailable. Try again or clear the search.');
   }finally{clearTimeout(timeout)}
  },300);
 };
 input.onkeydown=e=>{
  if(e.isComposing||!cities.length)return;
  if(e.key==='Enter'&&(highlight!==-1||input.value.trim())){e.preventDefault();choose(Math.max(0,highlight))}
  if(e.key==='ArrowDown'||e.key==='ArrowUp'){
   e.preventDefault();
   select(e.key==='ArrowDown'?(highlight+1)%cities.length:highlight<=0?cities.length-1:highlight-1);
  }
 };
 list.onclick=e=>{
  const el=e.target.closest('[data-choice]');
  if(el)choose(+el.dataset.choice);
 };
 function outside(e){
  if(e.target!==dlg||!active())return;
  const r=dlg.getBoundingClientRect();
  if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dlg.close();
 }
 dlg.addEventListener('click',outside);
 window.addEventListener('resize',position);
 window.visualViewport?.addEventListener('resize',position);
 dlg.addEventListener('close',()=>{
  clearTimeout(timer);request?.abort();
  dlg.removeEventListener('click',outside);
  window.removeEventListener('resize',position);
  window.visualViewport?.removeEventListener('resize',position);
 },{once:true});
 paint(quick,'Quick choices');
 position();
 if(!window.matchMedia('(pointer:coarse)').matches||button.matches(':focus-visible'))input.focus({preventScroll:true});
}
document.addEventListener('click',e=>{
 const button=e.target.closest('[data-choose-city]');
 if(button)chooseHomeCity(button);
});
