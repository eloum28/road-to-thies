// The private edition stores one deflated UTF-8 array per book and surah.
// Each row is [first ayah, last ayah, plain text]. Never carry text
// across a surah boundary or interpret the edition as HTML.
const tafNames={mukhtasar:'Al-Mukhtaṣar',maarif:'Ma’arif al-Qur’an',kathir:'Ibn Kathir'};
const tafFull=typeof NOUR_TAFSIR!=='undefined';
const tafValid=k=>k==='mukhtasar'||(tafFull&&(k==='maarif'||k==='kathir'));
if(typeof initial!=='undefined'&&tafValid(initial.prefs?.tafsir))pref.tafsir=initial.prefs.tafsir;
const tafDefault=()=>tafValid(pref.tafsir)?pref.tafsir:'mukhtasar';
let tafCurrent='mukhtasar',tafCache;
function tafChapter(book,s){
 if(tafCache?.book===book&&tafCache.s===s)return tafCache.rows;
 const [size,packed]=NOUR_TAFSIR[book][s-1];
 const data=Uint8Array.from(atob(packed),c=>c.charCodeAt(0));
 const raw=inflateNour(data,new Uint8Array(size));
 if(raw.length!==size)throw Error('Incomplete tafsir');
 const rows=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(raw));
 tafCache={book,s,rows};
 return rows
}
function tafPassage(s,v,book){
 if(tafValid(book)&&book!=='mukhtasar'){
  const entry=tafChapter(book,s).find(([a,b])=>a<=v&&v<=b);
  if(entry?.[2]){
   const [a,b,text]=entry;
   return {book,lang:'en',text,range:s+':'+a+(a===b?'':'–'+b)}
  }
 }
 const pack=chapterStudy(s),lang=tafLang(),shown=pack[lang][v-1]?lang:'fr';
 return {book:'mukhtasar',lang:shown,text:pack[shown][v-1],range:s+':'+v,missing:book!=='mukhtasar',fallback:shown!==lang}
}
function tafForPrompt(s,v){
 const open=modal==='tafsir'&&sheet.open&&studying[0]===s&&studying[1]===v;
 const passage=tafPassage(s,v,open?tafCurrent:tafDefault());
 return {...passage,name:tafNames[passage.book]}
}
function tafChoices(settings=false){
 if(!tafFull)return '';
 const current=settings?tafDefault():tafCurrent;
 const label=settings?t('Default tafsir','Tafsir par défaut'):t('Choose a tafsir','Choisir un tafsir');
 const books=Object.entries(tafNames).map(([id,name])=>
  `<button type="button" data-act="${settings?'set:tafsir:':'tafBook:'}${id}" aria-pressed="${id===current}">${name}</button>`
 ).join('');
 const hint=t('Al-Mukhtaṣar is available in English, French and Arabic. The other two editions are in English.',
  'Al-Mukhtaṣar est disponible en français, anglais et arabe. Les deux autres éditions sont en anglais.');
 const active=current===tafDefault();
 const action=active?`<span role="status">${icon('check',16)}${t('Default','Par défaut')}</span>`:
  btn('tafDefault',t('Make default','Définir par défaut'),'taf-save');
 return `<div class="taf-choice"><div class="taf-label"><h3>${label}</h3>${settings?'':action}</div>
  <div class="taf-books" role="group" aria-label="${label}">${books}</div>${settings?'<small>'+hint+'</small>':''}</div>`
}
function tafAction(action,key){
 if(modal!=='tafsir'||!sheet.open||!tafFull)return;
 if(action==='tafBook'&&tafValid(key))tafCurrent=key;
 if(action==='tafDefault'){
  pref.tafsir=tafCurrent;
  if(!put('prefs',pref))showNotice(t('Allow storage to keep this choice.','Autorisez le stockage pour enregistrer ce choix.'))
 }
 studyPanel(...studying);
 sheet.querySelector?.('[data-act="tafBook:'+tafCurrent+'"]')?.focus({preventScroll:true})
}
function tafDescription(id){
 if(id==='maarif')return 'Mufti Muhammad Shafi · English';
 if(id==='kathir')return t('Abridged · English · Darussalam','Édition abrégée · Anglais · Darussalam');
 return t('Tafsir Center for Quranic Studies','Centre Tafsir pour les études coraniques')
}
function tafReading(s,v,selector){
 if(modal!=='tafsir'||!sheet.open)tafCurrent=tafDefault();
 const {book,text,range,lang,missing,fallback}=tafPassage(s,v,tafCurrent);
 const note=missing?`<small class="fallback">${t('No reliable entry for this ayah in this edition of ','Aucun commentaire vérifié pour ce verset dans cette édition de ')}${tafNames[tafCurrent]}. ${t('Showing Al-Mukhtaṣar.','Al-Mukhtaṣar est affiché.')}</small>`:'';
 const language=fallback?`<small class="fallback">${t('No separate English entry. Showing the French commentary.','Commentaire anglais indisponible. Voici le commentaire français.')}</small>`:'';
 const update=tafFull?'':`<small class="fallback">${t('For all three tafsirs, open Nour in Notebook and choose Offline → Update offline copy.','Pour les trois tafsirs, ouvrez Nour dans le carnet, puis Hors ligne → Mettre à jour la copie.')}</small>`;
 return `${tafChoices()}${update}${note}${book==='mukhtasar'?selector:''}
 <div class="taf-sizes">
 ${slider('arabic',t('Arabic','Arabe'),23,100)}
 ${slider('tafSize',t('Tafsir size','Tafsir'),15,100)}
 </div>
 <div class="ar taf-verse" dir="rtl" lang="ar">${verseArabic(s,v)}</div>
 <section class="commentary"><div class="taf-byline"><div class="ed-head"><strong>${tafNames[book]} · ${range}</strong>
 <small>${tafDescription(book)}</small></div>${askButton(s,v,'tafsir')}</div>
 ${language}<div lang="${lang}" dir="${lang==='ar'?'rtl':'ltr'}" class="taf-content">${esc(text)}</div></section>`
}
function tafCredits(){
 return tafFull?`<div class="block"><h3>Ma’arif al-Qur’an · Ibn Kathir</h3>
 <p>Ma’arif al-Qur’an · Mufti Muhammad Shafi · Maktaba Ma’ariful Qur’an, Karachi<br>
 Tafsir Ibn Kathir · ${t('Abridged','Édition abrégée')} · Darussalam</p>
 <small>${t('English texts from QUL via Tafsir API v1.4.1. Some entries cover several ayahs. For personal reading only.','Textes anglais issus de QUL via Tafsir API v1.4.1. Certaines entrées couvrent plusieurs versets. Lecture personnelle uniquement.')}</small></div>`:''
}


// The first settings pane and Translation tab are alternate views of the
// same preference. A single slider is mounted at a time.
function translationSlider(){
 return slider('latin',t('Translation size','Taille de la traduction'),15,100)
}
function verseSizeControls(){
 const translated=pref.mode!=='flow'&&pref.translation!=='none';
 return `<div class="verse-sizes">
  <div class="preview" id="verseSample">
   <p class="ar" dir="rtl" lang="ar">${verseArabic(1,1,'sample')}</p>
   ${translated?translation(QURAN[0][0]):''}
  </div>
  ${slider('arabic',t('Arabic size','Taille de l’arabe'),23,100)}
  ${translated?translationSlider():''}
 </div>`
}
function revealSizeSample(key){
 if(modal!=='prefs'||prefSection!=='arabic'||(key!=='arabic'&&key!=='latin'))return;
 const preview=$('verseSample');
 if(!preview?.querySelector)return;
 if(key==='arabic'){preview.scrollTop=0;return}
 const line=preview.querySelector('.translation');
 if(!line)return;
 const box=preview.getBoundingClientRect(),text=line.getBoundingClientRect();
 // Scroll only the sample, so the slider stays under the user's finger.
 if(text.top<box.top||text.bottom>box.bottom){
  preview.scrollTop+=text.top-box.top-8;
 }
}
