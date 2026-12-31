;(()=>{
const $=id=>document.getElementById(id),mt='America/Denver',title=document.title
const el=(tag,text,cls)=>{const e=document.createElement(tag);if(text!=null)e.textContent=text;if(cls)e.className=cls;return e}
const fill=(id,items)=>$(id).replaceChildren(...items)
const day=t=>new Date(t).toLocaleDateString('en-US',{timeZone:mt,month:'short',day:'numeric'})
const when=t=>(day(t)===day(Date.now())?'':day(t)+', ')+new Date(t).toLocaleTimeString('en-US',{timeZone:mt,hour:'numeric',minute:'2-digit'})+' MT'
const set=(node,text)=>{if(node.textContent!==text)node.textContent=text}
const inch=n=>n==null?'—':n+'″',deg=n=>n==null?'—':Math.round(n)+'°'
async function get(path){
 const r=await fetch(path,{cache:'no-store',signal:AbortSignal.timeout(15000)})
 if(!r.ok)throw Error()
 return r.json()
}
// ---- Interlodge ----
const words={yes:['YES','alarm'],started:['YES. Scheduled start has passed','alarm'],scheduled:['SCHEDULED','warn'],possible:['POSSIBLE','warn'],
 road:['CHECK NOW. Road closed','warn'],unconfirmed:['UNCONFIRMED. Last report was yes','warn'],lifted:['NO. Lifted','calm'],none:['NOT REPORTED','wait'],unknown:['UNKNOWN. Sources are down','warn']}
let last=null,tried=0,busy=false
function show(){
 // Do not keep showing an answer that is more than two minutes old.
 const v=last&&Date.now()-last.got<120000?last:null
 if(!v&&!tried)return
 const key=v?v.verdict:'unknown',[text,look]=words[key],e=v?.evidence
 const says=!v?'UNKNOWN. No connection':key==='scheduled'&&e.start?'SCHEDULED for '+when(e.start):text
 document.body.className=look;set($('says'),says)
 document.title=(look==='alarm'?'🚨 INTERLODGE · ':v&&look==='warn'?'⚠ '+says+' · ':'')+title
 set($('why'),!v||key==='unknown'?'Open @AltaCentral or call the recorded line.'
  :key==='road'?'SR-210 is reported closed. There is no current interlodge report. Confirm with @AltaCentral.'
  :e?e.source+', '+when(e.time)+': '+e.text
  :'No interlodge notice on alta.com or in UDOT posts. A new order can appear on @AltaCentral first.')
 if(!v)return
 const p=v.posts[0],a=v.alta
 set($('udot').querySelector('span'),p?when(p.time)+'. '+p.text:v.sources.UDOT.ok?'No recent canyon post':'Feed is down. Open the page.')
 set($('alta').querySelector('span'),a?a.road.status+(a.road.time?', set '+when(a.road.time):'')+(a.road.message?'. '+a.road.message:'')+(a.bar?'. '+a.bar.message:''):'Page is down. Open it.')
 fill('posts',v.posts.length?v.posts.map(p=>{const n=el(p.url?'a':'div');if(p.url){n.href=p.url;n.target='_blank';n.rel='noopener'}n.append(el('small',when(p.time)),p.text.slice(0,300));return n}):[el('div',v.sources.UDOT.ok?'No recent canyon posts.':'UDOT posts are not available.')])
}
function age(){
 if(!last)return
 const s=Math.round((Date.now()-last.got)/1000),down=Object.entries(last.sources).filter(([,x])=>!x.ok).map(([k])=>k)
 set($('age'),'Checked '+(s<100?s+' seconds':Math.round(s/60)+' minutes')+' ago. Checks every 15 seconds.'+(down.length?' Not available: '+down.join(', ')+'.':''))
}
async function poll(){
 if(busy)return
 busy=true
 try{const v=await get('/api/status');if(!words[v.verdict])throw Error();last={...v,got:Date.now()}}catch{}
 tried=Date.now();busy=false;show();age()
}
// ---- Weather, warnings and traffic ----
let gotDetails=0
function report(name,time,nums,line){
 const box=el('div',null,'report'),row=el('div',null,'nums')
 box.append(el('h2',name),el('small',time?'Reported '+when(time):'Report is not available'))
 for(const [n,l] of nums){const d=el('div');d.append(el('b',n),el('small',l));row.append(d)}
 if(time)box.append(row);if(time&&line)box.append(el('div',line))
 return box
}
function drawDetails(d){
 const a=d.alta,b=d.bird,w=[]
 for(const n of d.nws||[]){const x=el('div',null,'warning');x.append(el('b',n.event),el('div',n.headline));w.push(x)}
 if(!d.nws)w.push(el('div','National Weather Service warnings are not available.','warning plain'))
 const v=d.avalanche,x=el('div',null,'warning'+(v?.level>=3?'':' plain'))
 x.append(el('b','Backcountry avalanche danger: '+(v?.level?v.danger.toUpperCase()+' ('+v.level+' of 5)':'no current rating')))
 x.append(el('div',v?.level?'Salt Lake area, until '+when(v.end)+'.':'Open the Utah Avalanche Center forecast.'));w.push(x)
 fill('warnings',w)
 const t=[...(d.events||[]),...(d.road||[])]
 fill('traffic',t.length?t.map(r=>{const n=el('div');n.append(el('small',r.name+(r.date?', '+r.date:'')),r.text);return n}):[el('div',d.events&&d.road?'No SR-210 reports now.':'UDOT Traffic is not available.')])
 fill('reports',[
  report('Alta',a?.time,a?[[inch(a.new12),'12 h snow'],[inch(a.new24),'24 h snow'],[inch(a.storm),'Storm'],[inch(a.base),'Base'],[inch(a.season),'Season']]:[],a&&'Base '+deg(a.temps[0])+', mid '+deg(a.temps[1])+', top '+deg(a.temps[2])+'. Wind '+(a.wind||'—')+'. '+a.sky+'.'),
  report('Snowbird',b?.time,b?[[inch(b.new24),'24 h snow'],[inch(b.new48),'48 h snow'],[inch(b.base),'Base'],[inch(b.season),'Season']]:[])])
 const h=(d.hours||[]).filter(x=>x.time>Date.now()-3600000),steps=[]
 for(let i=0;i+3<=h.length&&steps.length<8;i+=3)steps.push({time:h[i].time,temp:h[i].temp,snow:h.slice(i+1,i+4).reduce((s,x)=>s+(x.snow||0),0),gust:Math.max(...h.slice(i,i+3).map(x=>x.gust||0))})
 if(steps.length){
  const row=(head,f,tag='td')=>{const r=el('tr');const c=el('th',head);c.scope='row';r.append(c,...steps.map(s=>el(tag,f(s))));return r}
  const top=el('thead'),body=el('tbody')
  top.append(row('Time (MT)',s=>new Date(s.time).toLocaleTimeString('en-US',{timeZone:mt,hour:'numeric'}),'th'))
  body.append(row('Snow, 3 h',s=>s.snow<.05?'0″':s.snow.toFixed(1)+'″'),row('Temperature',s=>deg(s.temp)),row('Peak gust',s=>Math.round(s.gust)+' mph'))
  fill('hours',[top,body])
 }else fill('hours',[el('caption','The hourly forecast is not available.')])
 fill('days',d.days.length?d.days.map(x=>{const n=el('div');n.append(el('b',new Date(x.date+'T12:00Z').toLocaleDateString('en-US',{timeZone:'UTC',weekday:'short',month:'short',day:'numeric'})),el('strong',inch(x.snow)),el('small','snow'),el('div',x.sky),el('small',deg(x.high)+' / '+deg(x.low)));return n}):[el('p','The Alta forecast is not available.')])
}
async function details(){
 gotDetails=Date.now()
 try{drawDetails(await get('/api/details'))}catch{gotDetails=Date.now()-30000}
}
// ---- Webcams ----
const udotCam=(id,name)=>[name,'https://www.udottraffic.utah.gov/map/Cctv/'+id,'https://www.udottraffic.utah.gov/list/cameras']
const alta=(n,f)=>[n,'https://alta-webcams.sfo3.cdn.digitaloceanspaces.com/'+f,'https://www.alta.com/weather'],prism=(n,c)=>[n,'https://app.prismcam.com/public/helpers/realtime_preview.php?c='+c+'&s=720','https://www.alta.com/weather']
const birdPage='https://www.snowbird.com/the-mountain/webcams/view-all-webcams/',bird=(n,id)=>[n,'https://manage.hdrelay.com/snapshot/'+id,birdPage],shot=(n,id)=>[n,'https://backend.roundshot.com/cams/'+id,birdPage]
const cams={
 'SR-210':[udotCam(180376,'Canyon mouth, SR-209'),udotCam(179857,'Upper Vault, MP 5.96'),udotCam(179858,'Lisa Falls, MP 6.5'),udotCam(179317,'Seven Turns, MP 7.4'),udotCam(177809,'Tanners Flat, MP 7.94'),udotCam(178493,'White Pine, MP 8.7'),udotCam(179630,'White Pine parking, MP 9.2'),udotCam(178864,'Upper White Pine, MP 9.7'),udotCam(170413,'Snowbird Entry 2'),udotCam(178421,'Alta Bypass, MP 10.95'),udotCam(178136,'Alta, MP 12.16')],
 Alta:[alta('Collins snow stake','Collins_Snow_Stake.jpg'),prism('Albion Basin',65),prism('Mount Baldy',88),alta('Mount Superior','Superior.jpg'),alta('High Rustler','Highrustler.jpg'),alta('Sugarloaf Peak','sugar_peak.jpg'),alta('East Greeley','Greeley.jpg')],
 Snowbird:[bird('Snow stake','8611e276-7ee5-42c0-b8cd-d9e1890e1cd4'),bird('Peruvian Gulch','544432bd-3910-4888-aa9f-14b6f51a7eb5'),bird('Mineral Basin','5780754f-8da1-4223-ab8a-6755d84cbc10'),bird('Little Cloud','db2a69c5-66e9-4c48-a713-919eaf191fc1'),bird('Tram Bullpen','61b2490be101c00b9c48374f'),shot('Hidden Peak','44cfff4ff2a218a1178dbb105d95846a/medium'),shot('Powder Paradise','48fc223c0ed88474ecc2f884bf39de63/medium')]
}
let group='SR-210',camAt=0,seen=false
function drawCams(fresh){
 camAt=Date.now()
 for(const b of $('tabs').children)b.setAttribute('aria-pressed',b.textContent===group)
 if(fresh)fill('grid',cams[group].map(([name,url])=>{const a=el('a');a.href=url;a.target='_blank';a.rel='noopener';a.append(el('i','Loading…'),el('span',name));return a}))
 cams[group].forEach(([name,url,source],i)=>{
  const a=$('grid').children[i],img=new Image()
  img.alt=name+' webcam';img.referrerPolicy='no-referrer'
  img.onload=()=>a.firstChild.replaceWith(img)
  img.onerror=()=>{if(a.firstChild.tagName==='I'){a.firstChild.textContent='No image. Open the source ↗';a.href=source}}
  img.src=url+(url.includes('?')?'&':'?')+'t='+Math.floor(camAt/60000)
 })
 set($('camTime'),'Loaded '+when(camAt)+'. New images each minute. Check the time in each image.')
}
fill('tabs',Object.keys(cams).map(k=>{const b=el('button',k);b.type='button';b.onclick=()=>{group=k;drawCams(true)};return b}))
new IntersectionObserver(e=>{const now=e[0].isIntersecting;if(now&&!seen){seen=true;drawCams(!camAt)}else seen=now},{rootMargin:'300px'}).observe($('cams'))
// ---- Clock ----
// Every 15 s in view, every 60 s in a background tab so the tab title can still warn.
setInterval(()=>{
 const now=Date.now();age()
 if(now-tried>=(document.hidden?60000:15000))poll();else if(last&&now-last.got>=120000)show()
 if(document.hidden)return
 if(now-gotDetails>=60000)details()
 if(seen&&now-camAt>=60000)drawCams(false)
},1000)
document.addEventListener('visibilitychange',()=>{if(!document.hidden)poll()})
addEventListener('online',poll)
poll();details()
})()
