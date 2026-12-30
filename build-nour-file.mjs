// A release contains only the adaptations needed to run the verified reader
// outside its host. No hosted account data, book, or prebuilt HTML is public.
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
const read=name=>readFileSync('src/nour-portable.'+name,'utf8');
export function buildNourFile(edition,config){
 const source='210181b05c3f69560a5dbfd4a0a01a8f1a2ef7ebd697c081497cd6ca2e85ac65';
 const version='1.4';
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
 replace("connect-src 'none'",'connect-src '+endpoints.join(' '));
 const icon=readFileSync('src/nour-icon.svg').toString('base64');
 change('<link rel="icon" href="data:', '\n', '<link rel="icon" href="data:image/svg+xml;base64,'+icon+'">');
 insert('</style>','\n'+read('css'));
 change('function receiveNour(event){','const $=id=>','');
 change('// Only preferences and reading state cross the channel.','const fr=()=>',parts.local);
 change('function statusMarkup()','function drawHead()',parts.controls);
 replace("${tool('prefs','settings',t('Settings','Réglages'))}","${tool('prefs','settings',t('Settings','Réglages'))}${view==='read'?'':screenControl()}");
 insert(" if($('where'))"," if(view==='read'&&location.hash!=='#'+s+':'+v){try{history.replaceState(history.state,'','#'+s+':'+v)}catch{}}\n");
 change("${tool('focus',focus?",'</div>`;', '${screenControl()}');
 change('document.body.className=', '\n', "document.body.className=view==='read'?(focus?'reading focus':'reading'):(focus?'expanded':'');");
 change('// Route within this frame','function panel(',parts.route);
 replace("t('Offline reading and backups','Lecture hors ligne et sauvegardes'),'linkbtn','cloud'","t('Notebook sync and backups','Synchronisation et sauvegardes'),'linkbtn','download'");
 replace('Nour · 1.1 · ${BUILD.slice(0,8)}',"Nour · "+version+" · ${t('Offline edition','Édition hors ligne')} · __NOUR_REVISION__");
 change('function offline(keep=false){',"<div class=\"block\"><h3>${t('Reading backup'",parts.options);
 change('`,keep);', " $('upload').onchange",'\n'+parts.link);
 change('function saveLocal()', 'async function act(',parts.save);
 replace("if(a==='back'){goBack();return}","if(a==='back'){if(focus)leaveScreen();goBack();return}");
 replace("if(a==='focus'){focus=!focus;draw();afterDraw();return}","if(a==='focus'){await toggleScreen();return}");
 insert(" if(a==='export')",parts.actions);
 replace("if(view==='read'){if(focus)act('focus');else goBack()}","if(focus){e.preventDefault();leaveScreen();return}\n   if(view==='read')goBack()");
 change("document.addEventListener('visibilitychange',()=>{if(document.hidden)stopAuto()",'</script>',parts.boot);
 const payload={format:1,edition,source,version,changes};
 const revision=createHash('sha256').update(JSON.stringify(payload)).digest('hex');
 writeFileSync('dist/nour/standalone.json',JSON.stringify({...payload,revision}));
}
