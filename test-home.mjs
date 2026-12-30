import assert from 'node:assert/strict';
import {webcrypto} from 'node:crypto';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

// Exercise the real router, calendar helpers, shortcut storage and home renderer.
// Stub unrelated editors and persistence, and freeze the local day across a year boundary.
class LocalDate extends Date {
 constructor(...args){super(...(args.length?args:[2028,11,31,17,30]))}
}
const today='2028-12-31',tomorrow='2029-01-01';
const book={topics:[{id:'work',title:'Private topic',text:'Private notebook text'}],calendar:[
 {id:'old',date:'2028-12-10',title:'Old event'},
 {id:'later',date:'2029-01-02',title:'Later event'},
 {id:'done',date:today,time:'07:15',title:'Already done',done:true,follow:tomorrow},
 {id:'pm',date:today,time:'15:20',title:'Afternoon',follow:today},
 {id:'follow',date:'2028-12-25',title:'Follow this',follow:tomorrow},
 {id:'am',date:today,time:'08:30',title:'Check <example> & confirm',note:'Private event note',
  files:[{name:'Private file',data:'Private content'}],follow:'2029-01-03'}
].map(e=>({time:'',follow:'',done:false,note:'',files:[],...e}))};
const original=structuredClone(book);
const noop=()=>{},nodes={
 '#snapshot':{textContent:'{}'},'#page':{},'#tmHeader':{dataset:{}},
 '#nav':{querySelectorAll:()=>[],classList:{toggle:noop}},'#navToggle':{setAttribute:noop},
 '#files':{},'#filemenu':{},'#importer':{},'#storage':{},'#moveNotice':{hidden:true},
 '#calDialog':{},'#calReview':{replaceChildren:noop},'#noteHost':{replaceChildren:noop}
};
const location={hostname:'tm.gestionimo.com',hash:'',search:''};
const ctx=vm.createContext({
 URL,crypto:webcrypto,Date:LocalDate,view:'overview',location,setInterval:noop,
 document:{querySelector:selector=>nodes[selector]||null,addEventListener:noop,
  fonts:{ready:{then:noop}},body:{classList:{toggle:noop}}},
 window:{addEventListener:noop,mountNotebookEditor:noop},modal:{addEventListener:noop},
 localStorage:{getItem:()=>null,setItem:noop},cloudClient:null,cloudUser:null,
 validate:v=>v,migrateNotebook:()=>book,budgetWindow:noop,dictationSession:null,
 drawChart:noop,initCloud:noop,endDictation:noop,budgetView:noop,mountBudget:noop,
 overview:noop,investmentView:noop,bindInvestment:noop,projectsView:noop,debtsView:noop,notebookView:noop,noteCurrent:noop,saveNotebookText:noop
});
ctx.pinCache=ctx.localStorage;
ctx.window.tmPin={locked:true};
for(const name of ['model','ui','calendar-model','calendar','workspace-store','workspace','home-art','home-cities','home-weather','home','events']){
 const path='src/'+name+'.js';
 if(name==='workspace')ctx.document.addEventListener=(type,fn)=>{if(type==='click')ctx.menuClick=fn};
 vm.runInContext(readFileSync(path,'utf8'),ctx,{filename:path});
 ctx.document.addEventListener=noop;
}

// A new hosted profile must not mount a guest page before authentication.
for(const route of ['','#roadmap','#budget','#calendar','#apps','#overview','#invest','#solar','#what-if','#tm-budget','#nour']){
 location.hash=route;ctx.render();
 assert.equal(nodes['#tmHeader'].innerHTML,undefined);
 assert.equal(nodes['#page'].innerHTML,undefined);
}
console.log('Fresh hosted visits and direct routes wait for account access.');
// Standalone copies retain the offline workspace.
delete ctx.window.tmPin;
location.hash='';ctx.render();
assert.equal(ctx.view,'home');
assert.equal(nodes['#moveNotice'].hidden,true);
const start=nodes['#page'].innerHTML;
function checkMenu(current,kind='page'){
 const bar=nodes['#tmHeader'].innerHTML;
 assert.match(bar,/role="navigation" aria-label="Main"/);
 assert.match(bar,/data-home-cloud/);
 assert.match(bar,/data-home-manage/);
 assert.match(bar,/id="tmBankToggle" aria-expanded="false" aria-controls="tmBankMenu"/);
 assert.match(bar,/id="tmBankMenu" role="group" aria-labelledby="tmBankToggle" hidden/);
 assert.match(bar,/data-home-add="Banking".*Add a bank/);
 assert.doesNotMatch(nodes['#page'].innerHTML||'',/class="tm-nav"/);
 assert.deepEqual(Array.from(bar.matchAll(/<a href="#([^"]+)"( aria-current="[^"]+")?>/g),m=>m[1]),['home','roadmap','calendar','budget','apps']);
 const launches=Array.from(bar.matchAll(/<a data-launch="([^"]+)" href="([^"]+)" target="_blank" rel="noopener noreferrer"[^>]*>(?:<img [^>]+>|<svg .*?<\/svg>)([^<]+)<\/a>/g),m=>m.slice(1));
 assert.deepEqual(launches.map(([id,,label])=>[id,label]),[['atlas','TM Perspectives'],['inbox','Gmail'],['drive','Google Drive']]);
 assert.ok(bar.includes('title="Open TM Perspectives in a new tab"><img src="https://tmnews.gestionimo.com/tm-perspectives-192.png" alt=""'));
 for(const [id,url] of launches)assert.equal(url,ctx.homeEntries(true).find(l=>l.id===id).url.replaceAll('&','&amp;'));
 assert.doesNotMatch(nodes['#nav'].innerHTML,/href="#(home|roadmap|calendar|budget|apps)"/);
 assert.equal((bar.match(/aria-current=/g)||[]).length,current?1:0);
 if(current)assert.ok(bar.includes('href="#'+current+'" aria-current="'+kind+'"'));
}
checkMenu('home');
assert.match(start,/data-logo="compass"><img [^>]+><\/i><span>TM Perspectives<\/span>/);
assert.ok(nodes['#nav'].innerHTML.includes('TM Perspectives'));
for(const group of ['News','Banking','Investing','Faith','Tools'])assert.ok(start.includes('data-group="'+group+'"'));
assert.match(start,/href="https:\/\/tmnews\.gestionimo\.com\/"/);
assert.doesNotMatch(start,/morningatlas\.vercel\.app|hybrid\.gestionimo\.com|Private (?:topic|notebook|event|file|content)/);
assert.match(ctx.homePanel('Banking',[]),/data-home-add="Banking"/);
const entries=ctx.homeEntries();
assert.equal(new Set(entries.map(e=>e.id)).size,entries.length);
const mailEntries=()=>ctx.homeEntries().filter(l=>l.id==='inbox'||l.id==='unread');
const driveEntry=()=>ctx.homeEntries().find(l=>l.id==='drive');
function checkChooser(entry,host){
 const chooser=new URL(entry.url);
 assert.equal(chooser.origin+chooser.pathname,'https://accounts.google.com/AccountChooser');
 const target=new URL(chooser.searchParams.get('continue'));
 assert.equal(target.origin,'https://'+host);
 assert.ok(!chooser.searchParams.has('authuser')&&!target.searchParams.has('authuser'));
}
for(const entry of mailEntries())checkChooser(entry,'mail.google.com');
checkChooser(driveEntry(),'drive.google.com');
const mailbox='example+work@example.com';
ctx.changeHomeRecord('gmail',{address:mailbox});
assert.equal(mailEntries().length,2);
for(const entry of mailEntries()){
 const target=new URL(entry.url);
 assert.equal(target.origin+target.pathname,'https://mail.google.com/mail/u/');
 assert.equal(target.searchParams.get('authuser'),mailbox);
 assert.equal(target.hash,entry.id==='inbox'?'#inbox':'#search/is%3Aunread');
 assert.ok(ctx.homeShortcut(entry).includes('authuser=example%2Bwork%40example.com#'));
}
// The two services can use different accounts. Clearing one never changes the other.
checkChooser(driveEntry(),'drive.google.com');
const mailTargets=mailEntries().map(l=>l.url);
const driveAddress='example+files@example.com';
ctx.changeHomeRecord('drive',{address:driveAddress});
const driveURL=new URL(driveEntry().url);
assert.equal(driveURL.origin,'https://drive.google.com');
assert.deepEqual(driveURL.searchParams.getAll('authuser'),[driveAddress]);
assert.ok(ctx.homeShortcut(driveEntry()).includes('example%2Bfiles%40example.com'));
assert.deepEqual(mailEntries().map(l=>l.url),mailTargets);
checkMenu('home');
ctx.changeHomeRecord('drive',{address:''});
checkChooser(driveEntry(),'drive.google.com');
assert.deepEqual(mailEntries().map(l=>l.url),mailTargets);
ctx.changeHomeRecord('drive',{address:driveAddress});
ctx.changeHomeRecord('gmail',{address:''});
for(const entry of mailEntries())checkChooser(entry,'mail.google.com');
assert.equal(driveEntry().url,driveURL.href);
ctx.changeHomeRecord('drive',{address:''});
checkChooser(driveEntry(),'drive.google.com');
assert.ok(!ctx.homeBody().includes('authuser='));
// Repaint on account switch must remove both prior targets even before sync completes.
ctx.changeHomeRecord('gmail',{address:mailbox});
ctx.changeHomeRecord('drive',{address:driveAddress});
ctx.cloudUser={id:'another-user'};
ctx.workspaceAccount();
checkChooser(driveEntry(),'drive.google.com');
for(const entry of mailEntries())checkChooser(entry,'mail.google.com');
assert.doesNotMatch(nodes['#page'].innerHTML,/authuser=|example%2B(?:work|files)%40example\.com/);
assert.doesNotMatch(nodes['#tmHeader'].innerHTML,/authuser=|example%2B(?:work|files)%40example\.com/);
checkMenu('home');
ctx.cloudUser=null;
ctx.workspaceAccount();
for(const e of entries){
 if(e.url.startsWith('#'))assert.doesNotMatch(ctx.homeHref(e.url),/target=/);
 else{
  assert.equal(new URL(e.url).protocol,'https:');
  assert.match(ctx.homeHref(e.url),/target="_blank" rel="noopener noreferrer"/);
 }
}

// App overrides are shared with My apps, while visibility and custom URLs are personal.
const edition='https://tmnews.gestionimo.com/#edition-senegal';
ctx.changeShortcut('atlas',{pin:true,url:edition});
ctx.changeShortcut('movement',{pin:true});
const quick=ctx.homeEntries().filter(l=>l.group==='Quick');
assert.deepEqual(Array.from(quick.filter(l=>l.id==='atlas'),l=>l.url),[edition]);
assert.ok(!quick.some(l=>l.id==='pin-atlas'));
assert.ok(quick.some(l=>l.id==='pin-movement'&&l.url==='#movement'));
ctx.setHomeLinkHidden('latest',true);
assert.ok(!ctx.homeEntries().some(l=>l.id==='latest'));
assert.ok(ctx.homeEntries(true).some(l=>l.id==='latest'&&l.hidden));
const bankId=ctx.saveHomeLink({group:'Banking',label:'My <bank> & "savings"',url:'https://example.org/?a=1&b=2'});
const bank=ctx.homeEntries().find(l=>l.id===bankId);
assert.equal(bank.custom,true);
assert.match(ctx.homeRow(bank),/My &lt;bank&gt; &amp; &quot;savings&quot;/);
assert.match(ctx.homeRow(bank),/href="https:\/\/example\.org\/\?a=1&amp;b=2"/);
assert.ok(ctx.bankRows().includes(ctx.homeRow(bank)));
assert.match(ctx.bankRows(),/target="_blank" rel="noopener noreferrer"/);
ctx.saveHomeLink({group:'Quick',label:'<test-link>',url:'https://example.org/'});
assert.match(ctx.homeBody(),/&lt;test-link&gt;/);
assert.doesNotMatch(ctx.homeBody(),/<test-link>|<bank>/);
ctx.removeHomeLink(bankId);
assert.ok(!ctx.homeEntries(true).some(l=>l.id===bankId));
assert.match(ctx.bankRows(),/Save your bank/);

// Sort by the displayed day, include follow-ups from past events, and skip done/duplicate dates.
assert.deepEqual(Array.from(ctx.homeUpcoming(today),({day,e})=>[day,e.id]),[
 [today,'am'],[today,'pm'],[tomorrow,'follow'],['2029-01-02','later'],['2029-01-03','am']
]);
const agenda=ctx.homeAgenda();
assert.match(agenda,/Check &lt;example&gt; &amp; confirm/);
assert.match(agenda,/Today · 8:30 AM/);
assert.match(agenda,/Tomorrow · Follow-up/);
assert.match(agenda,/data-home-event="follow" data-day="2029-01-01"/);
assert.doesNotMatch(agenda,/Later event|Already done|Old event|Private/);
ctx.setHomeLinkHidden('agenda',true);
assert.doesNotMatch(ctx.homeView(),/data-home-event=|Follow this|Afternoon/);
assert.match(ctx.homeAgenda(),/href="#calendar"/);
assert.deepEqual(book,original);

// A switch from any page must preserve the primary menu, including after a sync repaint.
for(const route of ['apps','roadmap','calendar','budget','atlas','halal','overview','invest','projects','debt','home']){
 location.hash='#'+route;
 ctx.render();
 ctx.workspacePaint();
 if(['atlas','halal'].includes(route))checkMenu('apps','location');
 else checkMenu(['overview','invest','projects','debt'].includes(route)?null:route);
}
location.hash='#budget';
ctx.render();
let prompts=0;
ctx.window.confirm=()=>{prompts++;return false};
function prevented(hash,ctrlKey=false,target=''){
 let blocked=false;
 ctx.menuClick({target:{closest:sel=>sel.includes('#tmHeader')?{hash,target}:null},ctrlKey,button:0,preventDefault(){blocked=true}});
 return blocked;
}
ctx.budgetWindow=()=>({editingBudget:()=>true});
assert.ok(prevented('#apps'));
assert.ok(!prevented('#budget'));
assert.ok(!prevented('#apps',true));
assert.ok(!prevented('#inbox',false,'_blank'));
assert.ok(!prevented('',false,'_blank'));
ctx.budgetWindow=noop;
nodes['#calQuick input']={value:'Unfinished event'};
assert.ok(prevented('#roadmap'));
delete nodes['#calQuick input'];
ctx.dictationSession={};
assert.ok(prevented('#calendar'));
ctx.dictationSession=null;
assert.ok(!prevented('#home'));
assert.equal(prompts,3);
let closed=false;
nodes['#homeDialog']={open:true,dataset:{owner:'previous-user'},close(){closed=true}};
ctx.workspacePaint();
assert.ok(closed);
// Customize offers the synced duration only for accounts with a PIN.
ctx.window.tmPin={enabled:false};
ctx.homeManage();
assert.doesNotMatch(nodes['#homeDialog'].innerHTML,/data-home-timeout/);
ctx.window.tmPin={enabled:true,idleLabel:'37 minutes'};
ctx.homeManage();
assert.match(nodes['#homeDialog'].innerHTML,/Auto-lock.*37 minutes.*data-home-timeout/);
delete ctx.window.tmPin;
delete nodes['#homeDialog'];

// Sync in place on a non-Home view, even when the corresponding Home tile is hidden.
const header=nodes['#tmHeader'],destinations=new Map();
header.firstElementChild={};
header.querySelector=selector=>({
 getAttribute:key=>destinations.get(selector),
 setAttribute(key,value){assert.equal(key,'href');destinations.set(selector,value)}
});
const launch=id=>destinations.get('[data-launch="'+id+'"]');
const budgetContent=nodes['#page'].innerHTML;
// The shared menu should use every saved bank, even beyond the four Home previews.
const testBanks=['Zulu','Alpha','Juliet','Lima','Echo','Bravo'].map(label=>
 ctx.saveHomeLink({group:'Banking',label,url:'https://'+label.toLowerCase()+'.example.org/'}));
let focused=null;
const focusable=id=>({focus(){focused=id},closest:()=>true});
const menuItems=[focusable('first'),focusable('next'),focusable('add')];
const toggle=nodes['#tmBankToggle']={...focusable('toggle'),setAttribute(k,v){this[k]=v}};
const panel=nodes['#tmBankMenu']={hidden:true,querySelectorAll:()=>menuItems};
const list=nodes['#tmBankList']={replaceChildren(){this.innerHTML=''}};
function pressBankKey(key,target){
 let stopped=false;
 ctx.bankMenuKey({key,target,preventDefault:noop,stopPropagation(){stopped=true}});
 return stopped;
}
pressBankKey('ArrowDown',toggle);
assert.equal(focused,'first');
assert.equal(toggle['aria-expanded'],'true');
assert.equal(panel.hidden,false);
assert.deepEqual(Array.from(list.innerHTML.matchAll(/<span>([^<]+)<\/span>/g),m=>m[1]),['Alpha','Bravo','Echo','Juliet','Lima','Zulu']);
pressBankKey('ArrowUp',menuItems[0]);
assert.equal(focused,'add');
assert.ok(pressBankKey('Escape',menuItems[2]));
assert.equal(focused,'toggle');
assert.equal(toggle['aria-expanded'],'false');
assert.equal(list.innerHTML,'');
ctx.setBankMenu(true);
ctx.removeHomeLink(testBanks[0]);
assert.doesNotMatch(list.innerHTML,/Zulu/);
ctx.dismissBanks({target:{closest:()=>null}});
assert.ok(panel.hidden);
ctx.setBankMenu(true);
ctx.setHomeLinkHidden('inbox',true);
ctx.changeHomeRecord('gmail',{address:mailbox});
ctx.changeHomeRecord('drive',{address:driveAddress});
assert.equal(launch('inbox'),mailTargets[0]);
assert.equal(launch('drive'),driveURL.href);
assert.equal(launch('atlas'),edition);
ctx.changeShortcut('atlas',{url:'https://morningatlas.vercel.app/'});
assert.equal(launch('atlas'),'https://tmnews.gestionimo.com/');
ctx.cloudUser={id:'new-session'};
ctx.workspaceAccount();
assert.doesNotMatch(list.innerHTML,/example\.org|Alpha/);
ctx.setBankMenu(false);
for(const selector of ['#tmBankToggle','#tmBankMenu','#tmBankList'])delete nodes[selector];
console.log('Bank menu, keyboard navigation, synced shortcuts and account isolation passed');
checkChooser({url:launch('inbox')},'mail.google.com');
checkChooser({url:launch('drive')},'drive.google.com');
assert.equal(nodes['#page'].innerHTML,budgetContent);
ctx.cloudUser=null;
ctx.workspaceAccount();
delete header.firstElementChild;
delete header.querySelector;
console.log('Header shortcuts update on account and edition changes without leaving the editor');
console.log('Shared menu, active section, edit protection and Customize privacy passed');

// Leave guest drafts available at the old origin. Carry only allowlisted routes across domains.
location.hostname='hybrid.gestionimo.com';
location.search='?code=private-code';
for(const hash of ['#roadmap','#calendar','#budget','#apps','#atlas','#overview','#invest','#home','','#access_token=private-token','#constructor']){
 location.hash=hash;
 ctx.render();
 const route=['#roadmap','#calendar','#budget','#apps','#atlas','#overview','#invest'].includes(hash)?hash:'';
 assert.equal(ctx.view,route.slice(1)||'home');
 const notice=nodes['#moveNotice'];
 assert.equal(notice.hidden,false);
 assert.ok(notice.innerHTML.includes('href="https://tm.gestionimo.com/'+route+'"'));
 assert.doesNotMatch(notice.innerHTML,/private-code|private-token|constructor/);
 assert.equal(location.hash,hash);
}
console.log('Home routes, destination links, privacy, agenda and domain migration passed');
location.search='';
let destination=null;
location.replace=url=>{destination=url};
ctx.localStorage.length=0;
location.hash='#access_token=private-token';
ctx.render();
assert.equal(destination,null);
location.hash='#calendar';
ctx.render();
assert.equal(destination,'https://tm.gestionimo.com/#calendar');
destination=null;
ctx.localStorage.length=1;
ctx.render();
assert.equal(destination,null);
console.log('Legacy sessions stay on their origin and fresh visits move to the new domain.');

// Independent clocks across midnight, New Year and both US daylight saving transitions.
const clocksAt=iso=>Array.from(ctx.homeTimes(new Date(iso)),t=>[t.day,t.clock,t.period,t.zone]);
assert.deepEqual(clocksAt('2026-01-01T01:07:00Z'),[
 ['2025-12-31','8:07','PM','EST'],['2026-01-01','1:07','AM','+5h']]);
assert.deepEqual(clocksAt('2026-03-08T06:59:00Z')[0].slice(1),['1:59','AM','EST']);
assert.deepEqual(clocksAt('2026-03-08T07:00:00Z')[0].slice(1),['3:00','AM','EDT']);
assert.equal(clocksAt('2026-03-08T07:00:00Z')[1][3],'+4h');
assert.deepEqual(clocksAt('2026-11-01T05:59:00Z')[0].slice(1),['1:59','AM','EDT']);
assert.deepEqual(clocksAt('2026-11-01T06:00:00Z')[0].slice(1),['1:00','AM','EST']);
assert.equal(clocksAt('2026-11-01T06:00:00Z')[1][3],'+5h');
assert.equal(clocksAt('2026-06-15T00:01:00Z')[1][1],'12:01');
assert.match(start,/<h1 id="homeDate">/);
assert.match(start,/Shrewsbury, MA/);
assert.match(start,/Thiès, Senegal/);
assert.match(start,/Weather by Open-Meteo/);
assert.equal(ctx.homeDegrees(0),'32°F / 0°C');
assert.equal(ctx.homeDegrees(-40),'-40°F / -40°C');
assert.equal(ctx.homeDegrees(-6.1),'21°F / -6°C');
// Both units round from the raw reading. Converting the rounded Celsius value would give 50°F.
assert.equal(ctx.homeDegrees(10.4),'51°F / 10°C');
for(const missing of [null,undefined,NaN,Infinity])assert.equal(ctx.homeDegrees(missing),'—');
assert.equal(ctx.weatherKind(0,true)[0],'Clear night');
assert.equal(ctx.weatherKind(63,false)[0],'Rain');
assert.equal(ctx.weatherKind(75,false)[0],'Heavy snow');
assert.equal(ctx.weatherKind(96,false)[0],'Thunderstorms');
assert.equal(ctx.homePrecip(null),'');
assert.match(ctx.homePrecip(0),/0%/);
const sampleTime=new LocalDate().getTime();
const sampleRow={utc_offset_seconds:0,current:{time:new Date(sampleTime).toISOString().slice(0,16),weather_code:2,
 temperature_2m:10,is_day:1,relative_humidity_2m:65,apparent_temperature:9,wind_speed_10m:12},
 daily:{time:[today,tomorrow],temperature_2m_max:[15,14],temperature_2m_min:[4,6],precipitation_probability_max:[10,50],weather_code:[3,95],
  sunrise:[today+'T07:00',tomorrow+'T07:00'],sunset:[today+'T17:00',tomorrow+'T17:01']}};
const reading=ctx.homeReading(sampleRow,sampleTime,today);
assert.equal(reading.today.hi,15);
assert.equal(ctx.homeReading(sampleRow,sampleTime,tomorrow).today.hi,14);
assert.equal(ctx.homeReading(sampleRow,sampleTime+2*60*60000,today),null);
assert.equal(ctx.homeReading({...sampleRow,current:{...sampleRow.current,temperature_2m:null}},sampleTime,today),null);
const weatherText=html=>html.replace(/<[^>]*>/g,'').replace(/\s+/g,' ');
// At midnight in Thiès, the same instant is still the previous evening in Massachusetts.
const midnight=Date.parse(tomorrow+'T00:01Z');
const overnight={...sampleRow,current:{...sampleRow.current,time:tomorrow+'T00:00'}};
ctx.homeTimes(new Date(midnight)).forEach(({day},i)=>{
 const local=ctx.homeReading(overnight,midnight,day);
 assert.match(weatherText(ctx.weatherSummary(local,i,false)),i===0?/Sunset\s*5:00 PM/:/Sunset\s*5:01 PM/);
});
const missing=ctx.homeReading({...sampleRow,daily:{...sampleRow.daily,sunrise:[null],sunset:[tomorrow+'T17:01']}},sampleTime,today);
assert.match(weatherText(ctx.weatherSummary(missing,0,false)),/Sunrise\s*—.*Sunset\s*—/);
for(const i of [0,1]){
 const summary=weatherText(ctx.weatherSummary(reading,i,false));
 assert.match(summary,/50°F \/ 10°C.*Partly cloudy.*10%.*High 59°F \/ 15°C.*Low 39°F \/ 4°C/);
 assert.match(weatherText(ctx.weatherSummary(reading,i,true)),/50°F \/ 10°C.*Last update/);
}
for(const key of ['homeClock','weather0','weather1'])nodes['#'+key]={dataset:{}};
let calls=0;
ctx.AbortSignal=AbortSignal;
// Anchor each five-day fixture to the city's date, independent of the test machine's time zone.
const cityRows=ctx.homeTimes(new LocalDate()).map(({day},i)=>({...sampleRow,
 utc_offset_seconds:i?0:-18000,
 current:{...sampleRow.current,time:new Date(sampleTime-(i?0:5*3600000)).toISOString().slice(0,16)},
 daily:{...sampleRow.daily,sunrise:[day+(i?'T07:31':'T07:15')],sunset:[day+(i?'T18:47':'T16:21')],
 time:Array.from({length:5},(_,n)=>new Date(Date.parse(day)+n*86400000).toISOString().slice(0,10)),
 temperature_2m_max:[15,14,10.4,0,-6.1],temperature_2m_min:[4,6,0,-6.1,-40]}}));
ctx.fetch=async url=>{assert.equal(url,'/api/weather');calls++;return {ok:true,json:async()=>cityRows}};
location.protocol='file:';
await ctx.refreshWeather();
assert.equal(calls,0);
location.protocol='https:';
ctx.document.hidden=true;
await ctx.refreshWeather();
assert.equal(calls,0);
ctx.document.hidden=false;
await Promise.all([ctx.refreshWeather(),ctx.refreshWeather()]);
await ctx.refreshWeather();
assert.equal(calls,1);
const originalDialog=ctx.homeDialog;
let forecastDialog;
ctx.homeDialog=(title,html)=>{forecastDialog={title,html}};
const expectedForecast=[
 ['59°F / 15°C','39°F / 4°C'],['57°F / 14°C','43°F / 6°C'],['51°F / 10°C','32°F / 0°C'],
 ['32°F / 0°C','21°F / -6°C'],['21°F / -6°C','-40°F / -40°C']
];
for(const [i,city,wind] of [[0,'Shrewsbury, MA','7 mph'],[1,'Thiès, Senegal','12 km/h']]){
 const daylight=i===0?/Sunrise\s*7:15 AM.*Sunset\s*4:21 PM/:/Sunrise\s*7:31 AM.*Sunset\s*6:47 PM/;
 assert.match(weatherText(nodes['#weather'+i].innerHTML),daylight);
 assert.match(weatherText(nodes['#weather'+i].innerHTML),/50°F \/ 10°C/);
 ctx.showForecast(i);
 assert.equal(forecastDialog.title,city);
 const text=weatherText(forecastDialog.html);
 assert.match(text,daylight);
 assert.match(text,/50°F \/ 10°C.*Feels like 48°F \/ 9°C/);
 assert.ok(text.includes('Wind '+wind));
 const days=Array.from(forecastDialog.html.matchAll(/<li\b[^>]*>(.*?)<\/li>/gs),m=>weatherText(m[1]));
 assert.equal(days.length,5);
 expectedForecast.forEach(([hi,lo],n)=>{
  assert.ok(days[n].includes('High '+hi),city+' day '+n+' high');
  assert.ok(days[n].includes('Low '+lo),city+' day '+n+' low');
 });
}
ctx.homeDialog=originalDialog;
console.log('Both temperature units on city summaries, feels-like readings and all five forecast days passed');
ctx.fetch=async()=>{throw Error('offline')};
await ctx.refreshWeather(true);
assert.match(nodes['#weather0'].innerHTML,/Last update/);
console.log('City clocks, US daylight saving, overnight forecasts, stale weather and request deduplication passed');

// Both positions are interchangeable, including before/after midnight and fractional offsets.
ctx.URLSearchParams=URLSearchParams;
const [shrewsbury,thies,newYork,casablanca]=vm.runInContext('homePlaces',ctx);
assert.match(start,/data-choose-city="0"/);
assert.match(start,/data-choose-city="1"/);
assert.equal(ctx.homeForecastURL(),'/api/weather');
const choose=(i,c)=>{ctx.setHomeCity(i,c);ctx.applyHomeCities()};
let finishOld;
ctx.fetch=async()=>new Promise(resolve=>{finishOld=resolve});
const oldForecast=ctx.refreshWeather(true);
choose(0,newYork);
assert.equal(ctx.currentReadings()[0],null);
assert.equal(ctx.currentReadings()[1].c.temperature_2m,10);
choose(1,casablanca);
const selectedURL=new URL(ctx.homeForecastURL(),'https://tm.gestionimo.com');
assert.equal(selectedURL.pathname,'/api/weather');
assert.deepEqual(Object.fromEntries(selectedURL.searchParams),{
 latitude:'40.7128,33.5731',longitude:'-74.006,-7.5898',timezone:'America/New_York,Africa/Casablanca'
});
assert.match(ctx.homeTodayView(),/New York, NY.*Casablanca, Morocco/);
assert.deepEqual(clocksAt('2026-01-05T16:48:00Z'),[
 ['2026-01-05','11:48','AM','EST'],['2026-01-05','5:48','PM','+6h']]);
assert.deepEqual(clocksAt('2026-12-28T16:48:00Z')[1],['2026-12-28','4:48','PM','+5h']);
// Simulate an older browser still applying UTC+1 to Casablanca in December.
ctx.Intl={DateTimeFormat:function(locale,options){
 return new Intl.DateTimeFormat(locale,{...options,timeZone:options.timeZone==='Africa/Casablanca'?'Etc/GMT-1':options.timeZone});
}};
const legacyClock=ctx.homeZoneFormat(casablanca);
const legacyHour=iso=>legacyClock(new Date(iso)).find(part=>part.type==='hour').value;
assert.equal(legacyHour('2026-09-20T00:59:00Z'),'01');
assert.equal(legacyHour('2026-09-20T01:00:00Z'),'01');
assert.equal(legacyHour('2026-12-28T16:48:00Z'),'16');
ctx.Intl=Intl;
const changedRows=cityRows.map((row,i)=>({...row,current:{...row.current,temperature_2m:i?20:4}}));
let retried=false;
ctx.fetch=async(url,opts)=>{
 if(url===ctx.homeForecastURL())return {ok:false,status:503};
 const direct=new URL(url);
 assert.equal(direct.origin+direct.pathname,'https://api.open-meteo.com/v1/forecast');
 for(const [k,v] of selectedURL.searchParams)assert.equal(direct.searchParams.get(k),v);
 assert.equal(direct.searchParams.get('forecast_days'),'5');
 assert.equal(opts.credentials,'omit');
 assert.equal(opts.referrerPolicy,'no-referrer');
 retried=true;
 return {ok:true,json:async()=>changedRows};
};
await ctx.refreshWeather();
assert.ok(retried);
finishOld({ok:true,json:async()=>cityRows});
await oldForecast;
assert.match(nodes['#weather0'].innerHTML,/New York, NY.*39°F \/ 4°C/);
assert.match(nodes['#weather1'].innerHTML,/Casablanca, Morocco.*68°F \/ 20°C/);
ctx.homeDialog=(title,html)=>{forecastDialog={title,html}};
ctx.showForecast(1);
assert.equal(forecastDialog.title,'Casablanca, Morocco');
assert.match(forecastDialog.html,/Wind 12 km\/h/);
ctx.homeDialog=originalDialog;
choose(0,casablanca);choose(1,newYork);
assert.deepEqual(clocksAt('2026-01-05T00:15:00Z')[1],['2026-01-04','7:15','PM','−6h']);
choose(0,shrewsbury);
assert.equal(clocksAt('2026-01-05T16:48:00Z')[1][3],'Same time');
choose(1,{name:'Kathmandu',country:'Nepal',code:'NP',lat:27.7,lon:85.3,zone:'Asia/Kathmandu'});
assert.equal(clocksAt('2026-01-05T18:30:00Z')[1][3],'+10h 45m');
choose(1,thies);
assert.equal(ctx.homeForecastURL(),'/api/weather');
assert.doesNotMatch(ctx.homeCityButton({...thies,name:'" onclick="x'},1),/" onclick=/);
console.log('City changes, signed time differences and stale forecast isolation passed');

// Older clients without a selected pair still use the original forecast query.
const server={module:{},URL,URLSearchParams,AbortSignal};
vm.runInNewContext(readFileSync('api/weather.js','utf8'),server);
const res={headers:{},setHeader(k,v){this.headers[k]=v},status(code){this.code=code;return this},json(value){this.body=value},end(){}};
let requestCount=0;
server.fetch=async (url,options)=>{
 requestCount++;
 assert.equal(url.hostname,'api.open-meteo.com');
 assert.equal(url.searchParams.get('timezone'),'America/New_York,Africa/Dakar');
 for(const field of ['sunrise','sunset'])assert.ok(url.searchParams.get('daily').split(',').includes(field));
 assert.equal(url.searchParams.get('forecast_days'),'5');
 assert.equal(url.searchParams.has('private'),false);
 assert.deepEqual(Object.keys(options),['signal']);
 return {ok:true,json:async()=>[sampleRow,sampleRow]};
};
await server.module.exports({method:'GET',query:{private:'hidden'}},res);
assert.equal(res.code,200);
assert.match(res.headers['Cache-Control'],/s-maxage=600/);
assert.equal(res.body.length,2);
await server.module.exports({method:'POST'},res);
assert.equal(res.code,405);
assert.equal(requestCount,1);
server.fetch=async()=>({ok:false});
await server.module.exports({method:'GET'},res);
assert.equal(res.code,503);
assert.equal(res.headers['Cache-Control'],'no-store');
console.log('Public forecast request, caching and provider failure passed');

// Exercise both the pre-integration bookmark and the canonical synced URL
// through the real link sanitizer, renderer and Apps button.
vm.runInContext(readFileSync('src/solar.js','utf8').replace('/*solar-frame*/',"''"),ctx);
ctx.window.tmPin={locked:false};ctx.cloudUser={id:'solar-check'};
const plannerURL='https://tm.gestionimo.com/#solar';
const fixtureID='link-00000000-0000-4000-8000-000000000042';
for(const url of ['https://thies-solar-tm.example.chatgpt.site/',plannerURL]){
 const link={label:'Solar example',group:'Quick',url};
 ctx.fixtureConfig={[fixtureID]:link};
 vm.runInContext('homeState={id:cloudUser.id,config:fixtureConfig}',ctx);
 assert.equal(ctx.homeLinkURL(url),plannerURL);
 assert.equal(ctx.homeLinks()[0].url,plannerURL);
 assert.equal(ctx.solarLinked(),true);
 const entry=ctx.homeEntries().find(l=>l.id===fixtureID);
 assert.equal(entry.url,'#solar');
 for(const html of [ctx.homeShortcut(entry),ctx.workspaceQuickLinks()]){
  assert.match(html,/href="#solar"/);
  assert.doesNotMatch(html,/target=|chatgpt\.site|Open ↗/);
 }
 assert.match(ctx.workspaceQuickLinks(),/Open planner/);
 assert.equal(link.url,url);
}
console.log('Solar Quick access and Home resolve both bookmark formats in the same unlocked tab.');

const calcURL='https://tm-what-if-notes.example.chatgpt.site/';
ctx.fixtureConfig={[fixtureID]:{label:'Personal calculator',group:'Quick',url:calcURL}};
vm.runInContext('homeState={id:cloudUser.id,config:fixtureConfig}',ctx);
ctx.whatIfLink=()=>calcURL;
const calcEntry=ctx.homeEntries().find(l=>l.id===fixtureID);
assert.equal(calcEntry.url,'#what-if');
assert.equal(ctx.homeLinks()[0].url,calcURL);
for(const html of [ctx.homeShortcut(calcEntry),ctx.workspaceQuickLinks()]){
 assert.match(html,/href="#what-if"/);
 assert.doesNotMatch(html,/target=|chatgpt\.site|Open ↗/);
}
assert.match(ctx.workspaceQuickLinks(),/Open calculator/);
ctx.whatIfLink=()=>'';
assert.equal(ctx.homeEntries().find(l=>l.id===fixtureID).url,calcURL);
ctx.dictationSession={};
assert.ok(prevented('#what-if'));
console.log('Calculator Quick access and Home use the same tab while preserving the editable bookmark.');

// The saved address stays editable, while all three launch surfaces use Notebook.
const reader='https://nour-quran-sn.example.chatgpt.site/';
const nour={label:'Nour Quran',group:'Quick',url:reader+'?study=1'};
ctx.fixtureConfig={[fixtureID]:nour};
ctx.cloudUser={id:'reader-check'};
ctx.cloudText=()=>"Synced";
vm.runInContext("workspaceState={id:cloudUser.id,config:{},pending:{}}",ctx);
vm.runInContext('homeState={id:cloudUser.id,config:fixtureConfig}',ctx);
assert.equal(ctx.nourLink(),nour.url);
const nourEntry=ctx.homeEntries().find(l=>l.id===fixtureID);
assert.equal(nourEntry.glyph,'book');
assert.equal(nourEntry.url,'#nour');
assert.equal(ctx.homeLinks()[0].url,nour.url);
for(const html of [ctx.homeShortcut(nourEntry),ctx.workspaceQuickLinks()]){
 assert.match(html,/href="#nour"/);
 assert.doesNotMatch(html,/target=|chatgpt[.]site|Open ↗/);
 assert.match(html,/Nour Quran/);
}
assert.match(ctx.workspaceQuickLinks(),/Open reader/);
assert.ok(prevented('#nour'));
ctx.dictationSession=null;
nodes['#calQuick input']={value:'Unfinished event'};
assert.ok(prevented('#nour'));
delete nodes['#calQuick input'];
assert.ok(!prevented('#nour'));

let opened=0,stopped=0;
const roadmap=vm.createContext({notebook:{topics:[]},s:{},date:noop,button:noop,icon:noop,
 escapeHTML:vm.runInContext('escapeHTML',ctx),nourButton:ctx.nourButton,
 openNour(){opened++},dictationSession:{},toast(){stopped++}});
vm.runInContext(readFileSync('src/roadmap.js','utf8'),roadmap);
const button=roadmap.notebookView().match(/<button [^>]*id="noteNour"[^>]*>.*?<\/button>/)[0];
assert.match(button,/data-act="note-nour" aria-haspopup="dialog"/);
assert.doesNotMatch(button,/ hidden|target=|href=|chatgpt[.]site/);
roadmap.notebookAction('note-nour');
assert.equal(stopped,1);
assert.equal(opened,0);
roadmap.dictationSession=null;
roadmap.notebookAction('note-nour');
assert.equal(opened,1);

// A direct visit waits for account settings and opens inside the existing notebook.
let visible=false;
const sidebar=nodes['#noteNour']={hidden:true};
ctx.nourReady=()=>{if(ctx.view==='roadmap'&&location.hash==='#nour'&&ctx.nourLink())visible=true};
ctx.dismissNour=()=>{visible=false};
location.hash='#nour';
ctx.render();
assert.equal(ctx.view,'roadmap');
assert.ok(visible);
const page=nodes['#page'].innerHTML;
ctx.workspacePaint();
assert.equal(sidebar.hidden,false);
for(const change of [{group:'Personal'},{url:reader+'?token=abc'},{url:reader+'login'},
 {url:'https://nour-quran-sn.example.chatgpt.site.invalid/'},{deleted:true}]){
 ctx.fixtureConfig[fixtureID]={...nour,...change};
 ctx.workspacePaint();
 assert.equal(sidebar.hidden,true);
 assert.ok(!visible);
}
ctx.fixtureConfig[fixtureID]={...nour,url:reader};
ctx.workspacePaint();
assert.ok(visible&&!sidebar.hidden);
assert.equal(nodes['#page'].innerHTML,page);
location.hash='#apps';
ctx.render();
assert.ok(!visible);
ctx.cloudUser={id:'other'};
ctx.workspacePaint();
assert.equal(sidebar.hidden,true);
assert.ok(!ctx.nourLink());
assert.doesNotMatch(roadmap.notebookView(),/chatgpt[.]site/);
console.log('Nour uses Notebook from every shortcut and follows account and shortcut changes.');

// The account owns the one shortcut. Both notebook tools must coexist,
// including when a different device adds or removes a link during editing.
const journalURL='https://tm-budget-demo.example.chatgpt.site/';
const journalShortcut={label:'TM Budget',group:'Quick',url:journalURL};
const journalID='link-12ab34cd-1234-43aa-a001-123456789abc';
const journalButton=nodes['#noteTmBudget']={hidden:true};
let journalOpen=false,readyCalls=0;
ctx.dismissTmBudget=()=>{journalOpen=false};
ctx.tmBudgetReady=()=>{readyCalls++};
roadmap.openTmBudget=()=>{journalOpen=true};
roadmap.tmBudgetButton=ctx.tmBudgetButton;
ctx.cloudUser={id:'reader-check'};
location.hash='#roadmap';
ctx.render();
const journalPage=nodes['#page'].innerHTML;
ctx.workspacePaint();
assert.equal(journalButton.hidden,true);
readyCalls=0;
ctx.fixtureConfig[journalID]=journalShortcut;
ctx.workspacePaint();
assert.equal(readyCalls,1);
assert.equal(journalButton.hidden,false);
assert.equal(journalButton.href,undefined);
assert.equal(sidebar.hidden,false);
const journalEntry=ctx.homeEntries().find(l=>l.id===journalID);
assert.equal(journalEntry.glyph,'wallet');
assert.equal(journalEntry.url,'#tm-budget');
assert.equal(ctx.homeLinks().find(l=>l.id===journalID).url,journalURL);
for(const html of [ctx.homeShortcut(journalEntry),ctx.workspaceQuickLinks(),ctx.homeRow(journalEntry)]){
 assert.match(html,/href="#tm-budget"[^>]*>/);
 assert.doesNotMatch(html,/<a[^>]*href="#tm-budget"[^>]*target=|tm-budget-demo/);
 assert.match(html,/TM Budget/);
}
assert.match(ctx.workspaceQuickLinks(),/Open budget/);
assert.match(roadmap.notebookView(),/<button [^>]*id="noteTmBudget" data-hosted data-act="note-tm-budget" aria-haspopup="dialog">/);
assert.doesNotMatch(roadmap.notebookView(),/tm-budget-demo|TM Budget in a new tab/);
assert.ok(!roadmap.notebookView().includes(reader));
assert.match(roadmap.notebookView(),/id="noteNour" data-hosted data-act="note-nour"/);
ctx.dictationSession={};
assert.ok(prevented('#tm-budget'));
ctx.dictationSession=null;
assert.ok(!prevented('#tm-budget'));
roadmap.notebookAction('note-tm-budget');
assert.equal(journalOpen,true);
for(const change of [{group:'Tools'},{url:journalURL+'?code=x'},{url:journalURL+'anything'},
 {url:'https://tm-budget-demo.example.chatgpt.site.invalid/'},{url:reader},{deleted:true}]){
 ctx.fixtureConfig[journalID]={...journalShortcut,...change};
 ctx.workspacePaint();
 assert.equal(journalButton.hidden,true);
 assert.equal(journalOpen,false);
}
ctx.fixtureConfig[journalID]=journalShortcut;
ctx.window.tmPin.locked=true;
assert.equal(ctx.tmBudgetLink(),'');
ctx.workspacePaint();
assert.equal(journalButton.hidden,true);
ctx.window.tmPin.locked=false;
assert.equal(ctx.tmBudgetLink(),journalURL);
ctx.cloudUser={id:'another-account'};
ctx.workspacePaint();
assert.equal(journalButton.hidden,true);
assert.doesNotMatch(roadmap.notebookView(),/chatgpt\.site/);
assert.equal(nodes['#page'].innerHTML,journalPage);
ctx.cloudUser={id:'reader-check'};
ctx.workspaceAccount=noop;
ctx.cloudText=()=>'Synced to cloud';
location.hash='#tm-budget';
readyCalls=0;
ctx.render();
assert.equal(ctx.view,'roadmap');
assert.equal(readyCalls,1);
checkMenu('roadmap');
roadmap.notebookAction('note-tm-budget');
location.hash='#budget';
ctx.render();
assert.equal(ctx.view,'budget');
assert.equal(journalOpen,false);
console.log('TM Budget opens inside Notebook from Home and My apps and stays separate from My Budget.');
