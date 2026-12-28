// Old clients omit all three fields. Never mix a partial selection with the defaults.
function locations({latitude,longitude,timezone}={}){
 if(latitude===undefined&&longitude===undefined&&timezone===undefined)
  return {latitude:'42.29,14.79',longitude:'-71.71,-16.93',timezone:'America/New_York,Africa/Dakar'};
 const pair=(value,check)=>{
  if(typeof value!=='string'||value.length>129)return false;
  const parts=value.split(',');
  return parts.length===2&&parts.every(check);
 };
 const degrees=limit=>v=>/^-?\d+(?:\.\d+)?$/.test(v)&&Math.abs(Number(v))<=limit;
 const zone=timeZone=>{
  if(timeZone.length>64||!/^(?:UTC|GMT|[A-Za-z]+(?:\/[A-Za-z0-9_+.-]+){1,2})$/.test(timeZone))return false;
  try{new Intl.DateTimeFormat('en',{timeZone});return true}catch{return false}
 };
 if(!pair(latitude,degrees(90))||!pair(longitude,degrees(180))||!pair(timezone,zone))return null;
 return {latitude,longitude,timezone};
}
module.exports=async function weather(req,res){
 if(req.method!=='GET')return res.status(405).end();
 const cities=locations(req.query);
 if(!cities){
  res.setHeader('Cache-Control','no-store');
  return res.status(400).json({error:'Invalid forecast locations'});
 }
 // Build a fresh request per pair. No names, account details or request headers are forwarded.
 const endpoint=new URL('https://api.open-meteo.com/v1/forecast');
 endpoint.search=new URLSearchParams({
  ...cities,
  current:'temperature_2m,apparent_temperature,relative_humidity_2m,is_day,weather_code,wind_speed_10m',
  daily:'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,sunrise,sunset',
  forecast_days:'5'
 });
 try{
  const upstream=await fetch(endpoint,{signal:AbortSignal.timeout(8000)});
  if(!upstream.ok)throw Error('Weather unavailable');
  const data=await upstream.json();
  if(!Array.isArray(data)||data.length!==2||!data.some(city=>city?.current?.time))throw Error('Missing weather');
  res.setHeader('Cache-Control','public, max-age=60, s-maxage=600, stale-while-revalidate=300');
  return res.status(200).json(data);
 }catch{
  res.setHeader('Cache-Control','no-store');
  return res.status(503).json({error:'Forecast unavailable'});
 }
};
