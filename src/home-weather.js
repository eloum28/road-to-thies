// Clocks keep their own local date, even when this browser is in a third time zone.
let homeCities=homePlaces.slice(0,2);
let homeWeather={rows:[],next:0,busy:false,failed:false};
function homeZoneFormat(city){
 const make=timeZone=>new Intl.DateTimeFormat('en-US',{
  timeZone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23',timeZoneName:'short'
 });
 const format=make(city.zone);
 // Browsers with tzdata older than 2026c miss Morocco's September 20 change.
 // Only correct those browsers. Newer databases retain control of future changes.
 if(['Africa/Casablanca','Africa/El_Aaiun'].includes(city.zone)&&
    format.formatToParts(Date.UTC(2026,11,1)).some(p=>p.type==='hour'&&p.value==='01')){
  const gmt=make('UTC');
  return now=>(now>=Date.UTC(2026,8,20,1)?gmt:format).formatToParts(now);
 }
 return now=>format.formatToParts(now);
}
let homeZoneFormats=homeCities.map(homeZoneFormat);
function applyHomeCities(){
 const next=[0,1].map(i=>homeState?.config['city-'+i]||homePlaces[i]);
 const changed=next.map((city,i)=>JSON.stringify(city)!==JSON.stringify(homeCities[i]));
 if(!changed.some(Boolean))return;
 // An in-flight request belongs to the old pair. Only retain readings for unchanged slots.
 homeWeather={rows:next.map((_,i)=>changed[i]?null:homeWeather.rows[i]),next:0,busy:false,failed:false};
 homeCities=next;
 homeZoneFormats=homeCities.map(homeZoneFormat);
 homeCities.forEach((city,i)=>{
  const button=$('[data-choose-city="'+i+'"]');
  if(button&&changed[i])button.outerHTML=homeCityButton(city,i);
 });
}
function homeForecastParams(){
 const pair=key=>homeCities.map(city=>city[key]).join(',');
 return new URLSearchParams({latitude:pair('lat'),longitude:pair('lon'),timezone:pair('zone')});
}
function homeForecastURL(){
 if([0,1].every(i=>['lat','lon','zone'].every(k=>homeCities[i][k]===homePlaces[i][k])))return '/api/weather';
 return '/api/weather?'+homeForecastParams();
}
// A hosted request can fail even when the provider is reachable from the device.
// Retry only the public city-centre forecast without any account, cookies or referrer.
function directHomeForecast(){
 const params=homeForecastParams();
 params.set('current','temperature_2m,apparent_temperature,relative_humidity_2m,is_day,weather_code,wind_speed_10m');
 params.set('daily','weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,sunrise,sunset');
 params.set('forecast_days','5');
 return fetch('https://api.open-meteo.com/v1/forecast?'+params,{
  credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(9000)
 });
}
function homeTimes(now){
 const times=homeZoneFormats.map(fmt=>{
  const p=Object.fromEntries(fmt(now).map(({type,value})=>[type,value]));
  const wall=Date.UTC(+p.year,+p.month-1,+p.day,+p.hour,+p.minute);
  return {day:[p.year,p.month,p.day].join('-'),wall,clock:(p.hour%12||12)+':'+p.minute,period:+p.hour>=12?'PM':'AM',zone:p.timeZoneName};
 });
 // Compare both local dates and minutes. Cities may be west of the first or on a half/quarter hour.
 const minutes=(times[1].wall-times[0].wall)/60000,delta=Math.abs(minutes);
 times[1].zone=minutes===0?'Same time':(minutes>0?'+':'−')+
  (delta>=60?Math.floor(delta/60)+'h':'')+(delta%60?(delta>=60?' ':'')+delta%60+'m':'');
 return times;
}
function homeTodayView(){
 return '<div id="homeHello"></div><h1 id="homeDate"></h1><div id="homeClock">'+homeCities.map((city,i)=>
  '<section class="tm-city"><h2>'+homeCityButton(city,i)+'<small id="zone'+i+'"></small></h2>'+
  '<time id="cityTime'+i+'"></time><div class="tm-weather" id="weather'+i+'"></div></section>'
 ).join('')+'</div>';
}
function weatherCredit(){
 return '<a class="tm-weather-credit" '+homeHref('https://open-meteo.com/')+'>Weather by Open-Meteo '+icon('external',13)+'</a>';
}
function refreshHomeClock(){
 const clock=$('#homeClock');if(!clock||document.hidden)return;
 const now=new Date(),hour=now.getHours(),day=calToday(),times=homeTimes(now);
 $('#homeHello').textContent='Good '+(hour<12?'morning':hour<18?'afternoon':'evening')+', TM.';
 $('#homeDate').textContent=calLong(day);
 times.forEach((t,i)=>{
  const node=$('#cityTime'+i);
  node.dateTime=now.toISOString();
  node.innerHTML=t.clock+'<span>'+t.period+'</span>';
  $('#zone'+i).textContent=t.day===day?t.zone:calFmt(t.day,{month:'short',day:'numeric'});
 });
 if(clock.dataset.day&&clock.dataset.day!==day)$('.tm-panel[data-group="Agenda"]').outerHTML=homeAgenda();
 clock.dataset.day=day;
 clock.dataset.minute=String(Math.floor(now.getTime()/60000));
 refreshWeather();
}
setInterval(()=>{
 if(document.hidden||view!=='home')return;
 const clock=$('#homeClock');
 if(clock&&Number(clock.dataset.minute)!==Math.floor(Date.now()/60000))refreshHomeClock();
},1000);
document.addEventListener('visibilitychange',refreshHomeClock);
window.addEventListener('pageshow',refreshHomeClock);
window.addEventListener('online',()=>refreshWeather(true));

function weatherKind(code,night=false){
 if(code===0)return [night?'Clear night':'Sunny',night?'moon':'sun'];
 if(code===1)return [night?'Mainly clear':'Mostly sunny',night?'moon':'sun'];
 if(code===2)return ['Partly cloudy',night?'cloud':'mixed'];
 if(code===3)return ['Overcast','cloud'];
 if([45,48].includes(code))return ['Fog','fog'];
 if([56,57,66,67].includes(code))return ['Freezing rain','rain'];
 if([51,53,55].includes(code))return ['Drizzle','rain'];
 if([61,63,65].includes(code))return [code===65?'Heavy rain':code===61?'Light rain':'Rain','rain'];
 if([71,73,75,77,85,86].includes(code))return [code===75?'Heavy snow':'Snow','snow'];
 if([80,81,82].includes(code))return ['Showers','rain'];
 if([95,96,99].includes(code))return ['Thunderstorms','storm'];
 return ['',''];
}
function weatherIcon(kind){
 const sun='<g stroke="#b56d0e" fill="#f9c14c"><circle cx="16" cy="16" r="7"/><path d="M16 2v3m0 22v3M2 16h3m22 0h3M6 6l2 2m16 16 2 2M6 26l2-2M24 8l2-2"/></g>';
 const cloud='<path stroke="#52768a" fill="#eef7fb" d="M8 22a5.5 5.5 0 0 1-1-11 8.6 8.6 0 0 1 16.5 1A5 5 0 0 1 24 22Z"/>';
 const extra={
  rain:'<path stroke="#287ab2" d="M10 25l-2 4m8-4-2 4m8-4-2 4"/>',
  snow:'<path stroke="#287ab2" stroke-width="3" d="M8 26h.1m7 2h.1m7-2h.1"/>',
  storm:'<path stroke="#a8620f" fill="#ffce59" d="M16 16h5l-4 6h4l-9 9 2-7h-4Z"/>',
  fog:'<path stroke="#648294" d="M3 26h20M9 30h19"/>',
  moon:'<path stroke="#596698" fill="#e2e8ff" d="M26 21A12 12 0 0 1 11 5a12 12 0 1 0 15 16Z"/>'
 };
 if(!kind)return '';
 const shape=kind==='sun'?sun:kind==='moon'?extra.moon:kind==='mixed'?'<g transform="translate(10 0) scale(.7)">'+sun+'</g><g transform="translate(0 5)">'+cloud+'</g>':cloud+(extra[kind]||'');
 return '<svg class="tm-weather-icon" width="30" height="30" viewBox="0 0 32 32" fill="none" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+shape+'</svg>';
}
function homeDegrees(celsius){
 if(!Number.isFinite(celsius))return '—';
 // Convert the original reading before rounding either unit.
 return Math.round(celsius*9/5+32)+'°F / '+Math.round(celsius)+'°C';
}
function homeRange(day){
 return '<span class="tm-range"><span><b>High</b> '+homeDegrees(day.hi)+'</span>'+
  '<span><b>Low</b> '+homeDegrees(day.lo)+'</span></span>';
}
function homeDaylight(day){
 if(!day)return '';
 const event=(name,time,arrow)=>'<span><svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">'+
  '<path d="M2 18h20M5 21h14M6 18a6 6 0 0 1 12 0M3 10l2 2m16-2-2 2M12 2v7'+arrow+'"/></svg>'+
  name+' <strong>'+time+'</strong></span>';
 return '<div class="tm-daylight">'+event('Sunrise',day.rise,'M9 5l3-3 3 3')+event('Sunset',day.set,'M9 6l3 3 3-3')+'</div>';
}
function homePrecip(p){
 return Number.isFinite(p)&&p>=0&&p<=100?'<span class="tm-precip" title="Highest hourly chance of precipitation"><svg aria-hidden="true" width="13" height="15" viewBox="0 0 16 18"><path d="M8 1C6 5 2 8 2 11a6 6 0 0 0 12 0C14 8 10 5 8 1Z" fill="#97c5d9" stroke="#426d88" stroke-width="1.3"/></svg>'+Math.round(p)+'%</span>':'';
}
// Keep only finite readings and known condition labels. The weather feed never supplies markup.
function homeReading(row,now,day){
 const c=row?.current,d=row?.daily;
 if(!Number.isFinite(c?.temperature_2m)||!Number.isFinite(row.utc_offset_seconds)||!/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(c.time))return null;
 const stamp=Date.parse(c.time+'Z')-row.utc_offset_seconds*1000;
 if(!Number.isFinite(stamp)||stamp>now+300000||now-stamp>90*60000)return null;
 const days=[];
 if(Array.isArray(d?.time))d.time.slice(0,5).forEach((date,i)=>{
  if(typeof date!=='string'||!/^\d{4}-\d\d-\d\d$/.test(date)||date<day)return;
  // The daily timestamps are already local to the city, independent of the device.
  const localTime=v=>typeof v==='string'&&v.startsWith(date+'T')&&/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(v.slice(11))?calTime({time:v.slice(11)}):'—';
  days.push({date,code:d.weather_code?.[i],hi:d.temperature_2m_max?.[i],lo:d.temperature_2m_min?.[i],
   precip:d.precipitation_probability_max?.[i],rise:localTime(d.sunrise?.[i]),set:localTime(d.sunset?.[i])});
 });
 return {c,stamp,days,today:days.find(d=>d.date===day)};
}
function weatherSummary(reading,i,stale){
 const {c,today}=reading,city=homeCities[i];
 const [label,kind]=weatherKind(c.weather_code,c.is_day===0);
 return '<button type="button" data-forecast="'+i+'" aria-haspopup="dialog" title="View forecast for '+escapeHTML(homePlaceLabel(city))+'">'+
  '<span class="tm-conditions">'+weatherIcon(kind)+'<strong>'+homeDegrees(c.temperature_2m)+'</strong>'+icon('next',14)+'</span>'+
  '<span class="tm-outlook">'+label+(today&&!stale?homePrecip(today.precip):'')+'</span>'+
  (stale?'Last update '+calTime({time:c.time.slice(11)}):today?homeRange(today):'View forecast')+'</button>'+homeDaylight(today);
}
function currentReadings(){
 const now=new Date(),times=homeTimes(now);
 return times.map((time,i)=>homeReading(homeWeather.rows[i],now.getTime(),time.day));
}
function paintWeather(){
 if(!$('#homeClock'))return;
 currentReadings().forEach((reading,i)=>{
  const host=$('#weather'+i);
  const html=reading?weatherSummary(reading,i,homeWeather.failed||Date.now()-reading.stamp>45*60000):
   location.protocol==='file:'?'<span>Weather requires the online site</span>':homeWeather.busy?'<span>Updating weather…</span>':
    '<button type="button" data-weather-retry>Weather unavailable · Retry</button>';
  if(host.weatherContent!==html){host.innerHTML=html;host.weatherContent=html}
 });
}
async function refreshWeather(force=false){
 if(!$('#homeClock')||document.hidden||(homeState?.id&&window.tmPin?.locked))return;
 const w=homeWeather;
 if(location.protocol==='file:'||w.busy||(!force&&Date.now()<w.next)){paintWeather();return}
 w.busy=true;paintWeather();
 try{
  let response=await fetch(homeForecastURL(),{signal:AbortSignal.timeout(12000)});
  if(response.status>=500&&w===homeWeather&&$('#homeClock')&&!document.hidden&&!window.tmPin?.locked)
   response=await directHomeForecast();
  if(!response.ok)throw Error();
  const rows=await response.json();
  if(!Array.isArray(rows)||rows.length!==homeCities.length)throw Error();
  w.rows=rows;
  w.failed=false;
 }catch{w.failed=true}
 finally{
  w.busy=false;
  w.next=Date.now()+(!w.failed&&currentReadings().every(Boolean)?15:3)*60000;
  if(w===homeWeather)paintWeather();
 }
}
function showForecast(i){
 const city=homeCities[i],reading=currentReadings()[i];
 if(!reading){refreshWeather(true);return}
 const {c,days,today}=reading;
 const [description,kind]=weatherKind(c.weather_code,c.is_day===0);
 const windUnit=city.code==='US'?'mph':'km/h';
 const wind=Number.isFinite(c.wind_speed_10m)?Math.round(c.wind_speed_10m*(windUnit==='mph'?0.621371:1))+' '+windUnit:'—';
 const humidity=Number.isFinite(c.relative_humidity_2m)?Math.round(c.relative_humidity_2m)+'%':'—';
 const forecast=days.map(d=>{
  const [name,glyph]=weatherKind(d.code);
  return '<li><b>'+(d===today?'Today':calFmt(d.date,{weekday:'short'}))+'</b><span class="tm-sky">'+weatherIcon(glyph)+name+'</span>'+
   homePrecip(d.precip)+homeRange(d)+'</li>';
 }).join('');
 homeDialog(homePlaceLabel(city),'<div class="tm-forecast"><div class="tm-conditions">'+weatherIcon(kind)+'<strong>'+homeDegrees(c.temperature_2m)+'</strong>'+description+'</div>'+
  '<p>Feels like '+homeDegrees(c.apparent_temperature)+' · Humidity '+humidity+' · Wind '+wind+'</p>'+
  (today?'<p>Sunrise '+today.rise+' · Sunset '+today.set+'</p>':'')+
  '<ul>'+forecast+'</ul><div class="tm-forecast-foot"><span>Updated '+calTime({time:c.time.slice(11)})+' local time</span>'+weatherCredit()+'</div></div>');
}
document.addEventListener('click',e=>{
 const button=e.target.closest('.tm-weather [data-forecast],.tm-weather [data-weather-retry]');
 if(!button)return;
 if(button.hasAttribute('data-weather-retry'))refreshWeather(true);
 else showForecast(Number(button.dataset.forecast));
});
