// A release contains only the adaptations needed to run the verified reader
// outside its host. No hosted account data, book, or prebuilt HTML is public.
import {transformSync} from 'esbuild';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {audioHost,audioUI,portableAudioHost,packedText} from './build-nour-audio.mjs';
export {audioHost};
import {wordPack,wordPackHash} from './build-nour-words.mjs';
const read=name=>readFileSync('src/nour-portable.'+name,'utf8');
// Same ordered changes in the hosted reader and in builds requested from
// older tabs. Only UI code is included in this release, never the open passage.
const add=(at,content)=>[at,at,content];
// The isolated frame and standalone file both need the font without a network.
const madinah=readFileSync('src/nour-madinah.woff2');
const scriptCSS=readFileSync('src/nour-script.css','utf8').replace('__MADINAH_FONT__',madinah.toString('base64'));
const fontLicense='Nour Madinah · Adapted from DigitalKhatt Madina v1.0.0\n'+readFileSync('src/nour-madinah-OFL.txt','utf8');
// Move the old search-only shortcuts above the tabs in every edition.
const homeEdits={
 banner:["t('Last read','Dernière lecture')",null,"t('Now reading','Lecture en cours')"],
 restoreSearch:['class="wrap home"',null,`class="wrap home\${term?' searching':''}"`],
 links:add('<div class="browse">','${homeLinks()}'),
 oldQuick:['<div id="quick"></div>',null,''],
 home:['function quick(){','function drawMatches(){',readFileSync('src/nour-home.js','utf8')+'\n'],
 matches:["$('tabs').innerHTML=tabs();quick();",null,"$('tabs').innerHTML=tabs();"]
};
// Keep older readers' 350,000 character download limit. The font and
// home styles are available immediately. Decode feature styles before UI setup.
const css=['ask','tafsir','jump','word','reciter','range','picker','layout'].map(n=>readFileSync('src/nour-'+n+'.css','utf8')).join('\n');
const mount=styles=>`{const style=document.createElement('style');style.textContent=${packedText(styles)};document.head.append(style)}\n`;
const zoomCode=transformSync(readFileSync('src/nour-zoom.js','utf8'),{minify:true,target:'es2022'}).code;
const studyCode=zoomCode+audioUI+'\n'+readFileSync('src/nour-morph.js','utf8')+'\n'+readFileSync('src/nour-word.js','utf8')+'\n';
const homeCSS=readFileSync('src/nour-home.css','utf8');
export const askEdits={
 media:add("connect-src 'none'","media-src blob:; "),
 scriptStyle:add('</style>','\n'+scriptCSS),
 homeStyle:add('</style>','\n'+homeCSS),
 // The original frame validates preferences against its old, smaller limits.
 // Restore valid sizes from the incoming preferences in both reader formats.
 sizes:add('const fr=()=>pref.lang',`const savedSizes=typeof initial==='undefined'?pref:initial.prefs;
for(const [key,min] of Object.entries({arabic:23,latin:15,glossSize:13,tafSize:15})){
 const n=savedSizes?.[key];
 if(Number.isInteger(n)&&n>=min&&n<=100)pref[key]=n;
}
pref.tafSize??=pref.commentary==='ar'?Math.max(24,Math.round(pref.arabic*.84)):pref.latin;
pref.script=savedSizes?.script==='amiri'?'amiri':'madinah';
`),
 homeTool:add('${statusMarkup()}<span class="sep">','${searchToggle()}'),
 sizeStyle:add(" root.style.setProperty('--arabic'", " root.dataset.script=pref.script;root.dataset.layout=pref.layout;\n root.style.setProperty('--reading-scale',pref.zoom/100);\n root.style.setProperty('--tafSize',pref.tafSize+'px');\n"),
 ...homeEdits,
 excerpt:['${esc(words[0])}</span>',null,'${scriptExcerpt(words[0])}</span>'],
 script:add('function paintArabic(',readFileSync('src/nour-layout.js','utf8')+'\n'+readFileSync('src/nour-script.js','utf8')+'\n'),
 marked:['const token=paintArabic(text,a,b,ranges)',null,'const token=scriptWord(text.slice(a,b),paintArabic(text,a,b,ranges))'],
 code:add('function studyTools()',readFileSync('src/nour-ask.js','utf8')+'\n'),
 pack:add('let activeWord=null;',wordPack),
 analysis:['let activeWord=null;','const khattab=',mount(css)+studyCode],
 tafsir:['function externalTafsir(s,v){','function adjacent(',readFileSync('src/nour-tafsir.js','utf8')+'\n'],
 body:[' const dt=chapterStudy(s),words=kind===',' const opts={en:'," const words=kind==='onewords',lang=words?wordLang():tafLang();\n"],
 passage:[' `<div class="ar taf-verse"',' const nav=[-1,1]'," tafReading(s,v,selector);\n"],
 studyJump:['<strong>${M[s-1].name}</strong><small>Page',null,'<button class="textbtn" data-act="jump" aria-haspopup="dialog">${M[s-1].name}${icon("down",17)}</button><small>Page'],
 tools:['${selector}${textBody}',null,"${words?selector+askButton(s,v,'words'):''}${textBody}"],
 select:['function selectToken(e){','function wordKeyboard(e){',`function selectToken(e){
 if(activeWord)return;
 const el=e.target.closest('[data-word]')||e.target.closest('.paired')?.querySelector('[data-word]');
 if(el&&sheet.open===sheet.contains(el)){e.stopPropagation();wordTip(el)}
}
`],
 key:[" if(e.key==='Escape'&&activeWord)"," const el=e.target.closest('[data-word]')",` if(document.getElementById('rangePanel')?.open||document.getElementById('audioPanel')||document.getElementById('reciterPanel')?.open)return;
 if(activeWord){
  if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();dismissWord()}
  return
 }
`],
 refreshRecent:add("$('hero').innerHTML=hero();","$('homeRecent').innerHTML=homeRecent();"),
 surah:add('${studyTools()}',"${askButton(s,0,'surah')}"),
 jumpLabel:['${m.name}${icon(\'down\',18)}',null,'<span class="jump-name">${m.name}</span><span id="loc">${s}:${v}</span>${icon("down",18)}'],
 listen:add("${tool('mode',flow?","${reciterButton()}${pref.layout==='compact'?tool('prefs','settings',t('Settings','Réglages')):''}"),
 ayah:add('<span data-holder="${n}">',"${askButton(s,n,'ayah')}"),
 manual:add('manualScroll=true;freezeUntil=0','releaseJump();'),
 landing:add('if(v===1)scrollTo(0,0);','if(el===jumpAnchor)positionJump(el);\n else '),
 automatic:add('let stamp=performance.now(),y=scrollY;','releaseJump();\n '),
 scrollBar:["page.insertAdjacentHTML('beforeend',","function tick(now)","mountScrollSpeed();\n "],
 scrollTouch:["e.target.closest('#auto')",null,"e.target.closest('#readingControls, [data-act=auto]')"],
 redraw:add('dismissWord();stopAuto();setStyle();drawHead();','releaseJump();\n '),
 sample:['  content=`<div class="preview"><p class="ar"', '   <div class="settings-switch">', '  content=verseSizeControls()+scriptChoices()+`\n'],
 arabic:["slider('arabic',t('Arabic size'", "chooser('mode',t('Reading mode'",''],
 words:["'Taille du mot à mot'),13,23)",null,"'Taille du mot à mot'),pref.layout==='compact'?11:13,100)"],
 translation:["slider('latin',t('Translation size'", "chooser('commentary',t('Tafsir language'", "translationSlider()+\n   "],
 language:["t('Tafsir language','Langue du tafsir')",null,"t('Al-Mukhtaṣar language','Langue d’Al-Mukhtaṣar')"],
 layout:add('sections+content+', 'layoutChoices()+'),
 settings:add(" chooser('lang',t('App language'", " tafChoices(true)+slider('tafSize',t('Tafsir commentary size','Taille du commentaire'),15,100)+\n"),
 menu:add("${btn('pin:'+k,", "${askButton(s,v,'menu')}"),
 jump:['function jump(){','function credits(){',readFileSync('src/nour-jump.js','utf8')+'\n'],
 credits:add('<div class="block"><h3>${wbName()}</h3>', '${tafCredits()}${wordCredits()}'),
 license:['${esc(LICENSES)}',null,'${esc(LICENSES+"\\n\\n"+'+JSON.stringify(fontLicense)+')}'],
 action:add(" if(['home','recent','saved','read'].includes(a))", " if(a==='zoom'){adjustZoom(s);return}\n if(a==='set'&&b==='layout')changeLayout(c);\n if(a==='homeSearch'){homeSearch(!$('query').closest('.home').classList.contains('searching'));return}\n if(a==='rangeAudio'){openRange();return}\n if(a==='reciter'){openReciter(view==='read'?current[0]:null);return}\n if(a==='recordings'){audioPanel(current[0]||1);return}\n if(a==='tafBook'||a==='tafDefault'){tafAction(a,b);return}\n if(a==='ask'||a==='askTafsir'){askChat(s,v,a==='askTafsir');return}\n"),
 homeTab:["if(a==='tab'){","if(a==='more')","if(a==='tab'){tab=b;homeSearch(false);return}\n "],
 returnVerse:["if(a==='returnVerse'){navigate('read',s,v);return}",null,"if(a==='returnVerse'){jumpRead(s,v);return}"],
 scrollStep:["if(a==='faster'||a==='slower'){","if(a==='verse')","if(a==='faster'||a==='slower'){setScrollSpeed(pref.speed+(a==='faster'?6:-6));put('prefs',pref);return}\n "],
 removeTip:["addEventListener('resize',positionWord);","document.addEventListener('click',e=>{",''],
 sizeInput:[" if(n.id==='arabic'||n.id==='latin'||n.id==='glossSize'){","document.addEventListener('focusin'",` if(['arabic','latin','glossSize','tafSize'].includes(n.id)){
   pref[n.id]=+n.value;put('prefs',pref);setStyle();
   $(n.id+'Size').textContent=n.value+' px';
   revealSizeSample(n.id);
   if(view==='read'&&n.id!=='tafSize')align()
 }
});
`],
 searchFocus:["document.addEventListener('focusin'","document.addEventListener('keydown'",`document.addEventListener('focusin',e=>{
 // Keep search open when a tablet rotates to the phone layout.
 if(e.target.id==='query'&&!e.target.closest('.searching'))homeSearch(true)
});
`],
 homeEscape:add(" if(e.key==='Escape'&&!sheet.open){",` if(e.key==='Escape'&&!sheet.open&&view==='home'&&$('query')?.closest('.searching')){
   e.preventDefault();homeSearch(false);head.querySelector('[data-act="homeSearch"]')?.focus();return
 }
`),
 homeShortcut:["if(view!=='home')navigate('home');$('query').focus()",null,"if(view!=='home')navigate('home');homeSearch(true)"]
};
export const studyReader='const nourAskEdits='+JSON.stringify(Object.values(askEdits)).replaceAll('<','\\u003c')+';';

export function buildNourFile(edition,config){
 const source='a553760487f7889b7d4ac336f0f54bbfeccbdfb0cfd3c9d8c26c5469901790cb';
 const version='1.19.0';
 const {url,publishableKey}=config;
 if(!/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(url)||!/^sb_publishable_[\w.-]+$/.test(publishableKey))throw Error('Invalid reader configuration');
 const sections=read('js.tpl').replace('__FILE_CONFIG__',()=>JSON.stringify({url,publishableKey})).split(/^\/\/ @file (\w+)\n/gm);
 const parts={};
 for(let i=1;i<sections.length;i+=2)parts[sections[i]]=sections[i+1];
 // Ordered edits on the release source. null replaces the literal, otherwise
 // replace through (but excluding) the next marker. Equal markers insert.
 const changes=[];
 function change(start,end,text){
  if(typeof text!=='string')throw Error('Missing file section at '+start);
  changes.push([start,end,text]);
 }
 const replace=(a,b)=>change(a,null,b);
 const insert=(a,b)=>change(a,a,b);
 const endpoints=['sync','remove'].map(action=>url+'/rest/v1/rpc/nour_device_'+action);
 changes.push(askEdits.media);
 replace("connect-src 'none'",'connect-src '+endpoints.join(' ')+' https://huggingface.co/datasets/quranhive/quran_word_by_word_audio/ https://*.hf.co https://everyayah.com/data/ '+
  'https://api.mp3quran.net/v4/recitations/ https://cdn.mp3quran.net/clips/ https://cdn.mp3quran.net/translation/ https://d.quranenc.com/data/audio/ https://cdn.mualim.app/ '+
  'https://download.quranicaudio.com/quran/mahmood_khaleel_al-husaree_iza3a/ https://ia600803.us.archive.org/17/items/Mukhtasar_fi_Tafsir/ '+
  'https://ia601005.us.archive.org/1/items/il-nobile-corano-e-la-traduzione-dei-suoi-significati-in-SOLO-lingua-italiana-audio-mp3-cd/ https://ia600409.us.archive.org/34/items/terjemahan-quran-30-juz-indonesia/');
 const icon=readFileSync('src/nour-icon.svg').toString('base64');
 change('<link rel="icon" href="data:', '\n', '<link rel="icon" href="data:image/svg+xml;base64,'+icon+'">');
 changes.push(askEdits.scriptStyle,askEdits.homeStyle);
 change('function receiveNour(event){','const $=id=>','');
 change('// Only preferences and reading state cross the channel.','const fr=()=>',parts.local+portableAudioHost+'const connectRecordings=nourAudioHub;\n');
 changes.push(askEdits.sizes);
 change('function statusMarkup()','function drawHead()',parts.controls);
 changes.push(askEdits.homeTool);
 replace("${tool('prefs','settings',t('Settings','Réglages'))}","${tool('prefs','settings',t('Settings','Réglages'))}${view==='read'?'':screenControl()}");
 changes.push(askEdits.sizeStyle,...Object.values(homeEdits),askEdits.excerpt,askEdits.script,askEdits.marked,askEdits.code);
 // The full, verified word pack is already on the device in both readers.
 changes.push(add('let activeWord=null;','__NOUR_MORPH_DATA__'),askEdits.analysis);
 // Compress the file-only toolbar styles too, retaining the shared edits.
 insert('const khattab=',mount(read('css')));
 changes.push(askEdits.tafsir,askEdits.body,askEdits.passage,askEdits.studyJump,askEdits.tools,askEdits.select,askEdits.key);
 changes.push(askEdits.refreshRecent);
 insert(" if($('where'))"," if(view==='read'&&location.hash!=='#'+s+':'+v){try{history.replaceState(history.state,'','#'+s+':'+v)}catch{}}\n");
 changes.push(askEdits.surah,askEdits.jumpLabel,askEdits.listen);
 change("${tool('focus',focus?",'</div>`;', '${screenControl()}');
 changes.push(askEdits.ayah,askEdits.manual,askEdits.landing,askEdits.automatic,askEdits.scrollBar,askEdits.scrollTouch,askEdits.redraw);
 change('document.body.className=', '\n', "document.body.className=view==='read'?(focus?'reading focus':'reading'):(focus?'expanded':'');");
 change('// Route within this frame','function panel(',parts.route);
 changes.push(askEdits.sample,askEdits.arabic,askEdits.words,askEdits.translation,askEdits.language,askEdits.layout,askEdits.settings);
 replace("t('Offline reading and backups','Lecture hors ligne et sauvegardes'),'linkbtn','cloud'","t('Notebook sync and backups','Synchronisation et sauvegardes'),'linkbtn','download'");
 changes.push(askEdits.menu,askEdits.jump,askEdits.credits);
 replace('Nour · 1.1 · ${BUILD.slice(0,8)}',"Nour · "+version+" · ${t('Offline edition','Édition hors ligne')} · __NOUR_REVISION__");
 changes.push(askEdits.license);
 change('function offline(keep=false){',"<div class=\"block\"><h3>${t('Reading backup'",parts.options);
 change('`,keep);', " $('upload').onchange",'\n'+parts.link);
 change('function saveLocal()', 'async function act(',parts.save);
 changes.push(askEdits.action,askEdits.homeTab);
 replace("if(a==='back'){goBack();return}","if(a==='back'){if(focus)leaveScreen();goBack();return}");
 changes.push(askEdits.returnVerse);
 replace("if(a==='focus'){focus=!focus;draw();afterDraw();return}","if(a==='focus'){await toggleScreen();return}");
 insert(" if(a==='export')",parts.actions);
 changes.push(askEdits.scrollStep,askEdits.removeTip,askEdits.sizeInput,askEdits.searchFocus,askEdits.homeEscape);
 replace("if(view==='read'){if(focus)act('focus');else goBack()}","if(focus){e.preventDefault();leaveScreen();return}\n   if(view==='read')goBack()");
 changes.push(askEdits.homeShortcut);
 change("document.addEventListener('visibilitychange',()=>{if(document.hidden)stopAuto()",'</script>',parts.boot);
 const payload={format:1,edition,source,version,changes,wordPackHash};
 const revision=createHash('sha256').update(JSON.stringify(payload)).digest('hex');
 writeFileSync('dist/nour/standalone.json',JSON.stringify({...payload,revision}));
}
