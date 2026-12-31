// Decides "Is Alta interlodged?" from official text.
// The newest official statement wins. No statement is never reported as a flat "no".
export function plain(s){
 return String(s||'').replace(/<(?:\/p|br\s*\/?|\/li|\/h\d)>/gi,'. ').replace(/<[^>]+>/g,' ')
 .replace(/&#(\d+);/g,(_,n)=>String.fromCodePoint(+n)).replace(/&nbsp;/g,' ').replace(/&amp;/g,'&').replace(/&(?:quot|ldquo|rdquo);/g,'"').replace(/&[a-z]+;/g,' ')
 .replace(/\s+/g,' ').replace(/(?:\s*\.){2,}/g,'.').replace(/\s+\./g,'.').replace(/([:!?])\s*\./g,'$1').trim()
}
export function mountainTime(s){
 // Alta publishes local time without a zone.
 const utc=Date.parse(String(s||'').replace(' ','T')+'Z')
 if(!Number.isFinite(utc))return null
 const shift=t=>Date.parse(new Date(t).toLocaleString('sv-SE',{timeZone:'America/Denver'}).replace(' ','T')+'Z')-t
 return utc-shift(utc-shift(utc))
}
const CLOCK='(\\d{1,2})(?::?(\\d{2}))?\\s*([ap])\\.?m\\b'
function startTime(text,posted){
 const near=text.match(new RegExp('interlodge[^.!?]{0,110}?'+CLOCK,'i'))
 if(!near||!posted)return null
 let hour=+near[1]%12+(near[3].toLowerCase()==='p'?12:0)
 const day=new Date(posted).toLocaleDateString('sv-SE',{timeZone:'America/Denver'})
 const clock=String(hour).padStart(2,'0')+':'+(near[2]||'00')+':00'
 // A date in the text beats the date of the post.
 const date=text.match(/\b(\d{1,2})\/(\d{1,2})(?:\/\d{2,4})?\b/)
 if(date&&+date[1]>=1&&+date[1]<=12&&+date[2]>=1&&+date[2]<=31){
 const year=+day.slice(0,4)
 for(const y of [year,year+1]){
 const t=mountainTime(y+'-'+date[1].padStart(2,'0')+'-'+date[2].padStart(2,'0')+' '+clock)
 if(t>posted-1800000&&t<posted+4*86400000)return t
 }
 }
 let t=mountainTime(day+' '+clock)
 if(t<posted-1800000)t+=86400000
 return t
}
// Returns active, lifted, scheduled, possible or null.
export function classify(text,{altaSource=true}={}){
 const parts=plain(text).split(/(?<=[!?\n])\s+|(?<!\b[ap])\.\s+(?![a-z])|\s+-\s+/i).filter(s=>/inter-?lodg/i.test(s))
 .filter(s=>!/what is interlodge|interlodge (?:info|information|policy|faq|explained)/i.test(s))
 .filter(s=>/town of alta|\balta\b/i.test(s)||!/hellgate|superior|snowbird/i.test(s))
 const found=parts.map(s=>{
 if(/\b(?:no|not|without)\b[^.]{0,28}inter-?lodg/i.test(s)||/interlodge\b[^.]{0,30}\b(?:not in effect|is over|has ended|ended)\b/i.test(s))return 'lifted'
 if(/\b(?:may|might|could|possible|potential|likely|chance|prepare for|anticipate)\b/i.test(s)&&!/in effect|remains?/i.test(s))return 'possible'
 if(/\blift(?:ed|ing)?\b/i.test(s)){
 if(/\b(?:until|once|when|after|will be|to be|expected|estimated|eto|not (?:yet )?(?:been )?lifted)\b/i.test(s))return 'pending'
 return 'lifted'
 }
 if(/\b(?:remains?|still|now|currently|immediately|resumed|was put|has been (?:put|placed|issued)|went into|is in (?:effect|place)|we are|has begun|has started)\b/i.test(s))return 'active'
 if(/\b(?:will|begins?|beginning|starts?|starting|scheduled|planned|tonight|tomorrow|goes into|going into|resumes?|resuming)\b/i.test(s))return 'scheduled'
 if(/in effect|interlodged|in place|stay (?:indoors|inside)|maximum security/i.test(s))return new RegExp('in effect (?:at|from) '+CLOCK,'i').test(s)?'scheduled':'active'
 return altaSource?'active':'possible'
 }).filter(Boolean)
 // One post can hold a full plan ("begins 6am, lifted after 8am"). The start decides it.
 if(found.includes('scheduled')&&!found.includes('active'))return 'scheduled'
 if(found.includes('active'))return 'active'
 if(found.includes('lifted'))return 'lifted'
 if(found.includes('pending'))return 'active'
 return found[0]||null
}
export function roadState(text){
 for(const s of plain(text).split(/(?<=[!?])\s+|\.\s+/)){
 if(!/210|little cottonwood|\blcc\b/i.test(s))continue
 if(/\b(?:may|might|could|possible|if)\b/i.test(s))continue
 if(/\b(?:will|scheduled to|planned)\b[^.]{0,40}\bclos/i.test(s))return 'closing'
 if(/\bre-?open(?:ed)?\b|\b(?:is|now|are) open\b|\bopen\b(?! at)/i.test(s)&&!/will|expected|estimated|not open/i.test(s))return 'open'
 if(/\bclosed\b|closure in effect/i.test(s)&&!/lane|shoulder|trail|superior|hellgate/i.test(s))return 'closed'
 }
 return null
}
export function parseAltaAlerts(raw){
 const at=raw.indexOf('"alerts":[')
 if(at<0)throw Error()
 let i=at+9,n=0,quoted=false,list
 for(let j=i;j<raw.length;j++){
 if(quoted&&raw[j]==='\\'){j++;continue}
 if(raw[j]==='"')quoted=!quoted
 if(quoted)continue
 if(raw[j]==='[')n++
 if(raw[j]===']'&&!--n){list=JSON.parse(raw.slice(i,j+1));break}
 }
 const pick=slug=>list?.find(x=>x.slug===slug)
 const road=pick('road-status'),bar=pick('alert-bar')
 if(!road)throw Error()
 return {
 road:{status:plain(road.status)||'Unknown',message:plain(road.message),time:mountainTime(road.updated_at)},
 bar:bar?.enabled&&bar.message?{message:plain(bar.message),time:mountainTime(bar.updated_at)}:null
 }
}
export function parseUdot(raw){
 const rows=JSON.parse(raw)
 if(!Array.isArray(rows))throw Error()
 return rows.map(x=>({time:Date.parse(x.date_gmt+'Z'),title:plain(x.title?.rendered),text:plain(x.content?.rendered).slice(0,900),url:/^https:\/\/cottonwoodcanyons\.udot\.utah\.gov\//.test(x.link)?x.link:null})).filter(x=>Number.isFinite(x.time))
}
export function parseX(raw){
 const v=JSON.parse(raw),users=Object.fromEntries((v.includes?.users||[]).map(u=>[u.id,u.username]))
 if(!v.data&&v.meta?.result_count!==0)throw Error()
 return (v.data||[]).map(x=>({time:Date.parse(x.created_at),text:plain(x.text),user:users[x.author_id]||'',url:'https://x.com/i/web/status/'+String(x.id).replace(/\D/g,'')}))
}
const HOUR=3600000
export function decide({alta,udot,x,events},now=Date.now()){
 const says=[]
 const add=(source,text,time,url,limit,altaSource)=>{
 if(!text||!time||time>now+600000)return
 const state=classify(text,{altaSource})
 if(!state)return
 says.push({source,state,text:text.slice(0,280),time,url,old:now-time>limit*HOUR,start:state==='scheduled'?startTime(text,time):null})
 }
 if(alta){
 add('Alta Ski Area',[alta.road.status,alta.road.message].filter(Boolean).join('. '),alta.road.time,'https://www.alta.com/weather',72,true)
 if(alta.bar)add('Alta Ski Area',alta.bar.message,alta.bar.time,'https://www.alta.com/weather',72,true)
 }
 for(const p of udot||[])add('UDOT Cottonwoods',p.title+'. '+p.text,p.time,p.url,18,false)
 for(const p of x||[])add('@'+p.user,p.text,p.time,p.url,18,!/udot/i.test(p.user))
 const rank={active:4,scheduled:3,lifted:2,possible:1}
 says.sort((a,b)=>b.time-a.time||rank[b.state]-rank[a.state])
 // A forecast of a possible interlodge must not hide an order that is in effect.
 const last=says.find(s=>s.state!=='possible'&&!(s.old&&s.state!=='active'))||says.find(s=>!s.old)

 const roads=[]
 if(alta)roads.push({state:/clos/i.test(alta.road.status)?'closed':/open/i.test(alta.road.status)?'open':'other',time:alta.road.time||0,source:'Alta Ski Area'})
 for(const p of udot||[]){const s=roadState(p.title+'. '+p.text);if(s&&now-p.time<12*HOUR)roads.push({state:s,time:p.time,source:'UDOT Cottonwoods'})}
 for(const p of x||[]){const s=roadState(p.text);if(s&&now-p.time<12*HOUR)roads.push({state:s,time:p.time,source:'@'+p.user})}
 // UDOT Traffic lists an event only while it is current.
 for(const e of events||[])if(e.closed&&e.time)roads.push({state:'closed',time:e.time,source:'UDOT Traffic'})
 roads.sort((a,b)=>b.time-a.time)
 const road=roads[0]||null

 let verdict
 if(last?.state==='active')verdict=last.old?'unconfirmed':'yes'
 else if(last?.state==='scheduled'){
 if(last.start&&now>=last.start)verdict=now-last.start>12*HOUR?null:'started'
 else verdict='scheduled'
 }
 else if(last?.state==='lifted')verdict='lifted'
 else if(last?.state==='possible')verdict='possible'
 const evidence=verdict?last:null
 // A road closure after the last lifted order, or with no order, is an early warning.
 if((!verdict||verdict==='possible'||verdict==='lifted'&&road?.time>last.time)&&road?.state==='closed')verdict='road'
 if(!verdict)verdict=alta||udot||x?'none':'unknown'
 return {verdict,evidence,road}
}
