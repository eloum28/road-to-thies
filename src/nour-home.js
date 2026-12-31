// Use the same per-surah positions and ordering as History. The banner's
// default starting point isn't a reading record on a new device.
function homeRecent(){
 const last=recent(records).slice(0,10);
 if(!last.length)return '<small>'+t('Your recent surahs will appear here.','Vos dernières sourates apparaîtront ici.')+'</small>';
 return last.map(([s,v])=>btn('returnVerse:'+s+':'+v,
  esc(M[s-1].name)+' <span>'+s+':'+v+'</span>','home-chip')).join('')
}

function homeLinks(){
 const quick=[[67,1],[18,1],[2,255,'Ayatul Kursi'],[36,1]];
 const row=(id,symbol,title,items)=>
  `<section class="home-row" aria-labelledby="${id}Label">
    <h2 id="${id}Label">${icon(symbol,18)}${title}</h2>
    <div class="home-strip" id="${id}">${items}</div>
   </section>`;
 return '<div class="nour-home-links">'+
  row('homeRecent','history',t('Last Read','Lectures récentes'),homeRecent())+
  row('homeQuick','spark',t('Quick Links','Accès rapide'),quick.map(([s,v,label])=>
   btn('returnVerse:'+s+':'+v,esc(label||M[s-1].name),'home-chip')).join(''))+
  '</div>'
}

// Show the same search field on demand on a phone. A return from a result
// restores the query and opens its field along with the results.
function searchLabel(open){
 return open?t('Close search','Fermer la recherche'):t('Search Quran','Rechercher dans le Coran')
}
function searchToggle(){
 if(view!=='home')return '';
 return `<button class="tool" data-act="homeSearch" aria-label="${searchLabel(!!term)}" aria-controls="query" aria-expanded="${!!term}">${icon(term?'x':'search',21)}</button>`
}
function homeSearch(open){
 const input=$('query'),toggle=head.querySelector('[data-act="homeSearch"]');
 if(!input||!toggle)return;
 input.closest('.home').classList.toggle('searching',open);
 toggle.setAttribute('aria-expanded',String(open));
 toggle.setAttribute('aria-label',searchLabel(open));
 toggle.innerHTML=icon(open?'x':'search',21);
 if(open){
  scrollTo(0,0);input.focus()
 }else{
  clearTimeout(searchTimer);
  input.value=term='';maxResults=30;drawMatches()
 }
}
