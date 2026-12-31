import {parseAltaAlerts,parseUdot,parseX,decide,mountainTime,plain} from './interlodge.js'
const UA='LCC-Alerts (github.com/stevenwsharp-ctrl/LCC-Alerts)'
const udotList='https://www.udottraffic.utah.gov/List/GetData/'
const list={method:'POST',body:'draw=1&start=0&length=100&search%5Bvalue%5D=SR-210',headers:{'Content-Type':'application/x-www-form-urlencoded'}}
const num=n=>n!=null&&String(n).trim()!==''&&Number.isFinite(+n)?+n:null
// Reads one JSON value that starts at the given key inside the Alta page.
export function jsonAfter(raw,key){
 const at=raw.indexOf('"'+key+'":')
 if(at<0)return null
 const i=at+key.length+3
 let n=0,quoted=false
 for(let j=i;j<raw.length;j++){
  if(quoted&&raw[j]==='\\'){j++;continue}
  if(raw[j]==='"')quoted=!quoted
  if(quoted)continue
  if('{['.includes(raw[j]))n++
  if('}]'.includes(raw[j])&&!--n)return JSON.parse(raw.slice(i,j+1))
 }
 return null
}
export function parseAlta(raw){
 const out=parseAltaAlerts(raw)
 // Weather is extra. A change in its format must not stop the interlodge check.
 try{
  const c=jsonAfter(raw,'conditions'),days=jsonAfter(raw,'forecast')?.days||[]
  out.weather=c&&{time:mountainTime(c.dated_at),new12:num(c.last12),new24:num(c.last24),storm:num(c.storm_total),base:num(c.base_depth),season:num(c.year_to_date),
   temps:[num(c.base_temp),num(c.mid_temp),num(c.top_temp)],wind:[c.wind_speed_text,c.wind_direction_text].filter(Boolean).join(' '),sky:plain(c.sky_cover)}
  out.days=days.slice(0,6).map(d=>({date:String(d.dated_at).slice(0,10),sky:plain(d.sky_cover),high:num(d.high_temp),low:num(d.low_temp),snow:num(d.expected_snowfall)}))
 }catch{out.weather=null;out.days=[]}
 return out
}
export function parseBird(raw){
 const val=label=>num(raw.match(new RegExp('^'+label+': *([0-9.]+)','mi'))?.[1])
 const date=raw.match(/Published Date: *([\d-]+ [\d:]+)/)?.[1]
 if(!date)throw Error()
 return {time:mountainTime(date),new24:val('24 Hour Total'),new48:val('48 Hour Total'),base:val('Base Depth'),season:val('Season Total')}
}
// "12/30/26, 8:17 PM" in Mountain Time.
export function trafficTime(s){
 const m=String(s||'').match(/^(\d+)\/(\d+)\/(\d\d), (\d+):(\d\d) ([AP])M/)
 if(!m)return null
 const p=n=>String(n).padStart(2,'0')
 return mountainTime('20'+m[3]+'-'+p(m[1])+'-'+p(m[2])+' '+p(+m[4]%12+(m[6]==='P'?12:0))+':'+m[5]+':00')
}
export function parseRoad(raw){
 const seen=new Set()
 return JSON.parse(raw).data.map(x=>{
  const name=plain(x.roadwayName||x.roadway||x.locationDescription||'SR-210').replace(/\s*\((?:WB|EB|NB|SB)\)$/,'')
  const text=[x.roadCondition,x.weatherCondition,x.restriction,x.description].filter(v=>typeof v==='string').map(plain)
   .filter(v=>v&&!/^(?:unknown|none)$/i.test(v)&&v.replace(/\s*\((?:WB|EB|NB|SB)\)$/,'')!==name).join(' · ').slice(0,400)
  const all=name+' '+text+' '+plain(x.locationDescription),date=plain(x.lastUpdated||x.startDate)
  return {name,text:text||'No current report',date,time:trafficTime(date),lcc:/little cottonwood|white pine|\balta\b/i.test(all),
   closed:/little cottonwood/i.test(all)&&/\broad (?:is )?closed|all lanes (?:are )?(?:blocked|closed)|full closure/i.test(text)}
 }).filter(x=>{const k=x.name+x.text;return x.lcc&&!seen.has(k)&&seen.add(k)}).slice(0,8)
}
function parseNws(raw){
 return JSON.parse(raw).features.map(f=>({event:f.properties.event,headline:plain(f.properties.headline),severity:f.properties.severity,ends:Date.parse(f.properties.ends||f.properties.expires)||null}))
}
function parseAvalanche(raw){
 const x=JSON.parse(raw).features.map(x=>x.properties).find(x=>x.center_id==='UAC'&&x.name==='Salt Lake')
 if(!x)throw Error()
 const utc=s=>s?Date.parse(/(Z|[+-]\d\d:\d\d)$/.test(s)?s:s+'Z'):NaN
 const end=utc(x.end_date)
 if(!(end>Date.now())||!(x.danger_level>=1&&x.danger_level<=5))return {level:null}
 return {level:x.danger_level,danger:plain(x.danger),end}
}
function parseHours(raw){
 const h=JSON.parse(raw).hourly
 return h.time.map((t,i)=>({time:t*1000,temp:h.temperature_2m[i],snow:h.snowfall[i],gust:h.wind_gusts_10m[i],wind:h.wind_speed_10m[i]}))
}
// wait: shortest time between requests to a source. keep: how long a good copy stays usable.
const MIN=60000
export const feeds={
 alta:{url:'https://www.alta.com/weather',parse:parseAlta,wait:15000,keep:5*MIN},
 udot:{url:'https://cottonwoodcanyons.udot.utah.gov/wp-json/wp/v2/posts?per_page=12&_fields=id,date_gmt,link,title,content',parse:parseUdot,wait:15000,keep:5*MIN},
 x:{url:'https://api.x.com/2/tweets/search/recent?query='+encodeURIComponent('(from:AltaCentral OR from:AltaAlerts OR from:UDOTcottonwoods) -is:reply')+'&max_results=10&tweet.fields=created_at&expansions=author_id&user.fields=username',parse:parseX,wait:MIN,keep:5*MIN},
 events:{url:udotList+'traffic',init:list,parse:parseRoad,wait:45000,keep:5*MIN},
 road:{url:udotList+'RoadConditions',init:list,parse:parseRoad,wait:MIN,keep:10*MIN},
 nws:{url:'https://api.weather.gov/alerts/active?point=40.588,-111.638',parse:parseNws,wait:2*MIN,keep:15*MIN},
 avalanche:{url:'https://api.avalanche.org/v2/public/products/map-layer',parse:parseAvalanche,wait:10*MIN,keep:60*MIN},
 bird:{url:'https://api.snowbird.com/api/v1/dor/agent-friendly/snow-reports',parse:parseBird,wait:5*MIN,keep:60*MIN},
 hours:{url:'https://api.open-meteo.com/v1/forecast?latitude=40.575&longitude=-111.637&elevation=3000&hourly=temperature_2m,snowfall,wind_speed_10m,wind_gusts_10m&temperature_unit=fahrenheit&wind_speed_unit=mph&precipitation_unit=inch&forecast_hours=25&timeformat=unixtime',parse:parseHours,wait:15*MIN,keep:120*MIN}
}
const memo=new Map()
async function feed(k,token){
 const f=feeds[k],now=Date.now(),old=memo.get(k)
 if(old&&now-old.tried<f.wait&&(old.data||old.failed))return old
 // Mark the attempt first, so other requests use the saved copy during the fetch.
 if(old)old.tried=now
 let next
 try{
  const res=await fetch(f.url,{...f.init,signal:AbortSignal.timeout(10000),headers:{'User-Agent':UA,Accept:'*/*',...f.init?.headers,...(token&&{Authorization:'Bearer '+token})}})
  if(!res.ok)throw Error('HTTP '+res.status)
  next={tried:now,time:Date.now(),data:f.parse(await res.text())}
 }catch(e){
  console.warn(k,e?.message)
  next=old?.data&&now-old.time<f.keep?{...old,tried:now}:{tried:now,time:old?.time||null,data:null,failed:true}
 }
 memo.set(k,next)
 return next
}
async function many(keys){return Object.fromEntries(await Promise.all(keys.map(async k=>[k,await feed(k)])))}
export async function status(env){
 const token=env?.X_BEARER_TOKEN
 const [{alta,udot,events},x]=await Promise.all([many(['alta','udot','events']),token?feed('x',token):null])
 const canyon=(udot.data||[]).filter(p=>/210|little cottonwood|\blcc\b|canyon/i.test(p.title+' '+p.text)&&Date.now()-p.time<4*86400000).slice(0,5)
 return {time:Date.now(),...decide({alta:alta.data,udot:udot.data,x:x?.data,events:events.data}),
  alta:alta.data&&{road:alta.data.road,bar:alta.data.bar},posts:canyon,
  sources:{Alta:{ok:!!alta.data,time:alta.time},UDOT:{ok:!!udot.data,time:udot.time},...(token&&{X:{ok:!!x.data,time:x.time}})}}
}
export async function details(){
 const f=await many(['alta','bird','hours','nws','avalanche','road','events'])
 const {alta,...rest}=f
 return {time:Date.now(),alta:alta.data?.weather||null,days:alta.data?.days||[],...Object.fromEntries(Object.entries(rest).map(([k,v])=>[k,v.data]))}
}
export default {async fetch(req,env){
 const p=new URL(req.url).pathname
 if(p==='/api/status'||p==='/api/details'){
  if(!['GET','HEAD'].includes(req.method))return new Response(null,{status:405})
  return Response.json(await(p==='/api/status'?status(env):details()),{headers:{'Cache-Control':'no-store'}})
 }
 if(p.startsWith('/api/'))return new Response('Not found',{status:404})
 return env.ASSETS.fetch(req)
}}
