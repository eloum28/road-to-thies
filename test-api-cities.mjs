import assert from 'node:assert/strict';
import cities from './api/cities.js';
import weather from './api/weather.js';

const requests=[];
let reply;
globalThis.fetch=async (url,options)=>{
 requests.push({url,options});
 if(reply instanceof Error)throw reply;
 return {ok:true,json:async()=>reply};
};
async function call(handler,query,method='GET'){
 const res={headers:{},setHeader(key,value){this.headers[key]=value},status(code){this.code=code;return this},
  json(body){this.body=body},end(){}};
 await handler({method,query,headers:{cookie:'private'}},res);
 return res;
}
const pair={latitude:'40.7128,33.5731',longitude:'-74.006,-7.5898',timezone:'America/New_York,Africa/Casablanca'};
const encoded=new URLSearchParams({...pair,private:'hidden',forecast_days:15});
reply=[{current:{time:'2026-12-28T11:45'}},{current:{time:'2026-12-28T17:45'}}];
const [selected,defaults]=await Promise.all([call(weather,Object.fromEntries(encoded)),call(weather)]);
assert.equal(selected.code,200);
assert.equal(defaults.code,200);
const selectedURL=requests[0].url;
assert.equal(selectedURL.origin+selectedURL.pathname,'https://api.open-meteo.com/v1/forecast');
for(const [key,value] of Object.entries(pair))assert.equal(selectedURL.searchParams.get(key),value);
assert.equal(selectedURL.searchParams.get('forecast_days'),'5');
assert.equal(selectedURL.searchParams.has('private'),false);
assert.equal(requests[1].url.searchParams.get('timezone'),'America/New_York,Africa/Dakar');
for(const invalid of [
 {latitude:undefined},{longitude:''},{timezone:['UTC','UTC']},{latitude:'1,2,3'},{longitude:'180.1,0'},
 {latitude:'-91,4'},{latitude:',1'},{longitude:'0, '},{latitude:'NaN,1'},{longitude:'Infinity,1'},
 {timezone:'Europe/Paris,Foo/Bar'},{timezone:'UTC,auto'},{timezone:'America/New_York,UTC&models=all'}
])assert.equal((await call(weather,{...pair,...invalid})).code,400);
assert.equal(requests.length,2);
assert.equal((await call(weather,{latitude:'0,-90',longitude:'-180,180',timezone:'Asia/Kathmandu,America/Argentina/Buenos_Aires'})).code,200);

const city={name:'Thiès',country_code:'sn',country:'Senegal',latitude:14.79,longitude:-16.93,
 timezone:'Africa/Dakar',feature_code:'PPLA',population:1234,id:123,admin1:'Thiès'};
reply={results:[
 {...city,feature_code:'ADM1'},null,{...city,timezone:'Africa/Invalid'},{...city,country_code:'SEN'},
 {...city,name:'<img>'},{...city,longitude:'-16.93'},{...city,latitude:91},city
]};
const response=await call(cities,{q:'  Thiès, Senegal ',count:500,private:'hidden'});
assert.equal(response.code,200);
assert.deepEqual(response.body,[{name:'Thiès',admin1:'Thiès',country:'Senegal',code:'SN',lat:14.79,lon:-16.93,zone:'Africa/Dakar'}]);
const {url,options}=requests.at(-1);
assert.equal(url.origin+url.pathname,'https://geocoding-api.open-meteo.com/v1/search');
assert.deepEqual(Object.fromEntries(url.searchParams),{name:'Thiès, Senegal',count:'20',language:'en',format:'json'});
assert.deepEqual(Object.keys(options),['signal']);
reply={results:Array.from({length:12},(_,i)=>({...city,name:'Town '+i,admin1:undefined,feature_code:'PPL'}))};
const many=await call(cities,{q:'Town'});
assert.equal(many.body.length,8);
assert.equal(many.body[0].admin1,'');
reply={generationtime_ms:0.1};
assert.deepEqual((await call(cities,{q:'Zz'})).body,[]);
const count=requests.length;
for(const q of [undefined,null,1,' ','X','x'.repeat(101),['Paris','Tokyo'],'bad\nname'])
 assert.equal((await call(cities,{q})).code,400);
assert.equal((await call(cities,{q:'Dakar'},'POST')).code,405);
assert.equal(requests.length,count);
for(reply of [{results:'invalid'},{error:true},new Error('timeout')]){
 const failed=await call(cities,{q:'Dakar'});
 assert.equal(failed.code,503);
 assert.equal(failed.headers['Cache-Control'],'no-store');
}
console.log('City search, validation, privacy and independent forecast pairs passed');
