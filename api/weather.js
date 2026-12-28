// Only public city-centre forecasts. No address, account or browser location is forwarded.
const endpoint=new URL('https://api.open-meteo.com/v1/forecast');
endpoint.search=new URLSearchParams({
 latitude:'42.29,14.79',longitude:'-71.71,-16.93',timezone:'America/New_York,Africa/Dakar',
 current:'temperature_2m,apparent_temperature,relative_humidity_2m,is_day,weather_code,wind_speed_10m',
 daily:'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,sunrise,sunset',
 forecast_days:'5'
});
module.exports=async function weather(req,res){
 if(req.method!=='GET')return res.status(405).end();
 try{
  const upstream=await fetch(endpoint,{signal:AbortSignal.timeout(8000)});
  if(!upstream.ok)throw Error('Weather unavailable');
  const data=await upstream.json();
  if(!Array.isArray(data)||data.length!==2||!data.some(city=>city.current?.time))throw Error('Missing weather');
  res.setHeader('Cache-Control','public, max-age=60, s-maxage=600, stale-while-revalidate=300');
  return res.status(200).json(data);
 }catch{
  res.setHeader('Cache-Control','no-store');
  return res.status(503).json({error:'Forecast unavailable'});
 }
};
