import {handle} from './server.js'
import {Readable} from 'node:stream'
export async function simulate(url,body,cookie='',method='POST',origin='http://127.0.0.1:3977'){
 const host='127.0.0.1:3977'
 const req=Object.assign(Readable.from([Buffer.from(JSON.stringify(body||{}))]),{method,url,socket:{remoteAddress:'local'},headers:{host,origin,cookie,'content-type':'application/json'}})
 const headers=new Headers()
 const res={status:200,setHeader:(k,v)=>headers.set(k,v),writeHead(s,h){this.status=s;new Headers(h).forEach((v,k)=>headers.set(k,v))},end(data){this.data=data}}
 await handle(req,res)
 return new Response(res.data,{headers,status:res.status})
}
