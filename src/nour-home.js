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
