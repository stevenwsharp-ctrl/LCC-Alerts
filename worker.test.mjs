import test from 'node:test'
import assert from 'node:assert/strict'
import worker,{parseAlta,parseBird,status} from './src/worker.js'
const page='<script>window.Alta = {"DST":false,"alerts":[{"slug":"road-status","status":"Open","message":null,"enabled":true,"updated_at":"2026-12-23 09:59:25"}],"conditions":{"dated_at":"2026-12-30 19:00:00","last12":"0.0","last24":"0.0","base_depth":"57.0","year_to_date":"162.0","base_temp":33.6,"mid_temp":26,"top_temp":22.7,"wind_speed_text":"Strong","wind_direction_text":"SE","sky_cover":"Partly Cloudy"},"forecast":{"meta":{},"days":[{"dated_at":"2026-12-31 00:00:00","sky_cover":"Snow & Wind","high_temp":26,"low_temp":24,"expected_snowfall":19,"day":"Thursday 31<sup>st<\\/sup>"}]},"liftStatus":{}}'
test('Alta page',()=>{
 const a=parseAlta(page)
 assert.equal(a.road.status,'Open');assert.equal(a.weather.base,57);assert.equal(a.weather.wind,'Strong SE')
 assert.deepEqual(a.days[0],{date:'2026-12-31',sky:'Snow & Wind',high:26,low:24,snow:19})
})
test('Alta weather change does not stop interlodge',()=>assert.equal(parseAlta(page.replace('"conditions":{','"conditions":{,')).road.status,'Open'))
test('Snowbird report',()=>{
 const b=parseBird('Published Date: 2026-12-30 05:30:00\nBase Depth: 61\n24 Hour Total: 0 inches\n48 Hour Total: 0 inches\nSeason Total: 162 inches')
 assert.equal(b.base,61);assert.equal(b.new24,0);assert.equal(new Date(b.time).toISOString(),'2026-12-30T12:30:00.000Z')
})
test('all sources down gives unknown, not no',async()=>{
 const real=globalThis.fetch,warn=console.warn
 globalThis.fetch=async()=>{throw Error('down')};console.warn=()=>{}
 try{
  assert.equal((await status({})).verdict,'unknown')
  const r=await worker.fetch(new Request('https://x.test/api/details'),{})
  assert.equal(r.status,200);assert.equal((await r.json()).nws,null)
  assert.equal((await worker.fetch(new Request('https://x.test/api/other'),{})).status,404)
 }finally{globalThis.fetch=real;console.warn=warn}
})
