// Only the city search term goes to Open-Meteo. Keep populated places, not regions or airports.
function placeText(value){
 if(typeof value!=='string'||value.length>160||/[<>\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/.test(value))return '';
 return value.trim();
}
function place(row){
 if(!/^PPL(?:A[2-5]?|CD?|[FGLRSX])?$/.test(row?.feature_code))return null;
 const {latitude:lat,longitude:lon,timezone:zone}=row;
 const name=placeText(row.name),country=placeText(row.country),code=placeText(row.country_code).toUpperCase();
 if(!name||!country||!/^[A-Z]{2}$/.test(code)||!Number.isFinite(lat)||Math.abs(lat)>90||
    !Number.isFinite(lon)||Math.abs(lon)>180||typeof zone!=='string'||zone.length>64||
    !/^(?:UTC|GMT|[A-Za-z]+(?:\/[A-Za-z0-9_+.-]+){1,2})$/.test(zone))return null;
 try{new Intl.DateTimeFormat('en',{timeZone:zone})}catch{return null}
 return {name,admin1:placeText(row.admin1),country,code,lat,lon,zone};
}
module.exports=async function cities(req,res){
 if(req.method!=='GET')return res.status(405).end();
 const name=placeText(req.query?.q);
 if(name.length<2||name.length>100){
  res.setHeader('Cache-Control','no-store');
  return res.status(400).json({error:'Enter a city name of 2 to 100 characters'});
 }
 const endpoint=new URL('https://geocoding-api.open-meteo.com/v1/search');
 endpoint.search=new URLSearchParams({name,count:'20',language:'en',format:'json'});
 try{
  const upstream=await fetch(endpoint,{signal:AbortSignal.timeout(6000)});
  if(!upstream.ok)throw Error('Search unavailable');
  const data=await upstream.json();
  // The geocoder omits "results" when it has no matches.
  if(!data||typeof data!=='object'||Array.isArray(data)||data.error||
     (data.results!==undefined&&!Array.isArray(data.results)))throw Error('Invalid places');
  const matches=(data.results||[]).slice(0,20).map(place).filter(Boolean).slice(0,8);
  res.setHeader('Cache-Control','private, max-age=3600');
  return res.status(200).json(matches);
 }catch{
  res.setHeader('Cache-Control','no-store');
  return res.status(503).json({error:'City search unavailable'});
 }
};
