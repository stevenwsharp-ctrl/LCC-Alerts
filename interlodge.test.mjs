import test from 'node:test'
import assert from 'node:assert/strict'
import {classify,decide,roadState,parseAltaAlerts,parseUdot,mountainTime} from './src/interlodge.js'
const H=3600000,now=mountainTime('2026-12-31 07:00:00')
const alta=(status='Open',message=null,time=now-90*H,bar=null)=>({road:{status,message:message||'',time},bar})
const post=(text,ago)=>({title:'12/31 1',text,time:now-ago*H,url:null})
test('wording',()=>{
 for(const [text,want] of [
 ['The Town of Alta Interlodge restriction has been lifted.','lifted'],
 ['Interlodge was put into effect. (Outdoor travel restrictions)','active'],
 ['The Town of Alta remains interlodged. The new ETO for the road is 11 AM!','active'],
 ['Interlodge is still in effect. Please stay indoors.','active'],
 ['The town is now in Maximum Security Interlodge','active'],
 ['STAY INSIDE. We are still INTERLODGED. We will notify when you can go out.','active'],
 ['Interlodge travel restrictions for the Town of Alta will go into effect at 6:00 am.','scheduled'],
 ['Interlodge orders begin at 6am - Highway 210 is expected to open at 8am - Interlodge will be lifted shortly thereafter','scheduled'],
 ['Interlodge in effect at 6 am. SR-210 closed.','scheduled'],
 ['Interlodge will remain in effect until 8 a.m. today.','active'],
 ['Interlodge is expected to be lifted at 8:30am.','active'],
 ['Interlodge has not been lifted.','active'],
 ['Interlodge is possible Friday morning.','possible'],
 ['No interlodge tonight.','lifted'],
 ['The Interlodge restriction for Hellgate residents has been lifted.',null],
 ['Snowbird interlodge is in effect.',null],
 ['Traction Law IN EFFECT: SR-190 & SR-210',null]
 ])assert.equal(classify(text),want,text)
})
test('road wording',()=>{
 assert.equal(roadState('SR-210 is closed for avalanche mitigation.'),'closed')
 assert.equal(roadState('SR-210 is open. The Superior section is closed.'),'open')
 assert.equal(roadState('UDOT will close SR-210 at 12:30 am on 12/01/26.'),'closing')
 assert.equal(roadState('Traction Law IN EFFECT: SR-190 & SR-210. Expect delays.'),null)
})
test('verdicts',()=>{
 const v=(a,u,x)=>decide({alta:a,udot:u,x},now).verdict
 assert.equal(v(alta(),[]),'none')
 assert.equal(v(null,null),'unknown')
 assert.equal(v(alta('Closed',null,now-H),[]),'road')
 assert.equal(v(alta('Closed','Interlodge is in effect.',now-H),[]),'yes')
 assert.equal(v(alta('Closed','Interlodge is in effect.',now-3*H),[post('Town of Alta interlodge has been lifted.',1)]),'lifted')
 assert.equal(v(alta(),[post('Interlodge is in effect for the Town of Alta.',30)]),'unconfirmed')
 assert.equal(v(alta(),[post('Interlodge is possible Friday.',1),post('Interlodge is in effect.',2)]),'yes')
 assert.equal(v(alta(),[],[{user:'AltaCentral',text:'Interlodge effective immediately.',time:now-60000}]),'yes')
 assert.equal(v(alta('Closed',null,now-H),[post('Interlodge for the Town of Alta has been lifted.',9)]),'road')
})
test('UDOT Traffic closure is an early warning, but does not hide a later lift',()=>{
 const events=[{closed:true,time:now-2*H}]
 assert.equal(decide({alta:alta(),udot:[],events},now).verdict,'road')
 assert.equal(decide({alta:alta(),udot:[post('Interlodge for the Town of Alta has been lifted.',1)],events},now).verdict,'lifted')
})
test('scheduled start becomes yes',()=>{
 const text='Interlodge travel restrictions for the Town of Alta will go into effect at 6:00 am.'
 const made=mountainTime('2026-12-30 20:00:00'),u=[{title:'',text,time:made}]
 assert.equal(decide({alta:alta(),udot:u},mountainTime('2026-12-31 05:59:00')).verdict,'scheduled')
 assert.equal(decide({alta:alta(),udot:u},mountainTime('2026-12-31 06:01:00')).verdict,'started')
 assert.equal(decide({alta:alta(),udot:u},mountainTime('2026-12-31 19:00:00')).verdict,'none')
 const dec1=[{title:'',text:'UDOT will close SR-210 at 12:30 am on 12/01/26. Interlodge travel restrictions for the Town of Alta will go into effect at 6:00 am.',time:mountainTime('2026-11-30 18:19:00')}]
 assert.equal(decide({alta:alta(),udot:dec1},mountainTime('2026-12-01 05:00:00')).evidence.start,mountainTime('2026-12-01 06:00:00'))
})
test('the date stamp of a post is not the start date',()=>{
 const posted=mountainTime('2026-12-30 15:40:00')
 const d=decide({udot:[{title:'12/30 2',text:'3:35pm 12/30. Interlodge for the Town of Alta begins at 6am tomorrow.',time:posted}]},posted+60000)
 assert.equal(d.verdict,'scheduled')
 assert.equal(d.evidence.start,mountainTime('2026-12-31 06:00:00'))
})
test('source formats and time zones',()=>{
 const a=parseAltaAlerts('<script>window.Alta = {"DST":false,"alerts":[{"slug":"road-status","status":"Open","message":null,"enabled":true,"updated_at":"2026-12-23 09:59:25"},{"slug":"alert-bar","status":"Warning","message":"<p>The [annual] \\"parade\\"<\\/p>","enabled":true,"updated_at":"2026-12-30 16:52:34"}],"conditions":{}}')
 assert.equal(a.road.status,'Open')
 assert.equal(new Date(a.road.time).toISOString(),'2026-12-23T16:59:25.000Z')
 assert.match(a.bar.message,/annual/)
 assert.equal(new Date(mountainTime('2026-07-01 12:00:00')).toISOString(),'2026-07-01T18:00:00.000Z')
 const u=parseUdot(JSON.stringify([{date_gmt:'2026-12-31T03:26:09',link:'https://cottonwoodcanyons.udot.utah.gov/12-30-4/',title:{rendered:'12/30 4'},content:{rendered:'<p><strong>8:15pm 12/30</strong></p>\n<p>\u{1F6A8} Traction Law IN EFFECT: SR-190 &amp; SR-210&nbsp;</p><p>Don&#8217;t drive distracted</p>'}}]))
 assert.match(u[0].text,/SR-190 & SR-210/)
 assert.equal(decide({alta:a,udot:u},Date.parse('2026-12-31T03:30:00Z')).verdict,'none')
})
