// Local server for testing. Cloudflare does not use this file.
import http from 'node:http'
import fs from 'node:fs'
import worker from './src/worker.js'
const types={html:'text/html; charset=utf-8',js:'text/javascript; charset=utf-8',css:'text/css; charset=utf-8',svg:'image/svg+xml'}
const files=Object.fromEntries(fs.readdirSync('public').map(f=>['/'+f,f]))
const ASSETS={async fetch(req){
 const p=new URL(req.url).pathname,f=files[p==='/'?'/index.html':p]
 return f?new Response(fs.readFileSync('public/'+f),{headers:{'Content-Type':types[f.split('.').pop()]||'text/plain'}}):new Response('Not found',{status:404})
}}
const port=+process.env.PORT||8787
http.createServer(async(q,r)=>{
 const a=await worker.fetch(new Request('http://localhost:'+port+q.url,{method:q.method}),{...process.env,ASSETS})
 r.writeHead(a.status,Object.fromEntries(a.headers));r.end(Buffer.from(await a.arrayBuffer()))
}).listen(port,'127.0.0.1',()=>console.log('http://127.0.0.1:'+port))
