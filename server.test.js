import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync,readFileSync} from 'node:fs'
test('convites, privacidade e revogação',async t=>{
 const env={...process.env,DATA:mkdtempSync('/tmp/elo-'),PORT:'3978',CERT:''}
 Object.assign(process.env,env,{ELO_TEST:"1"})
 const {simulate}=await import("./simulate.js")
 const {cli}=await import("./server.js")
 t.after(()=>rmSync(env.DATA,{recursive:true}))
 const post=(path,body,cookie)=>simulate("/"+path,body,cookie)
 assert.equal((await post('sync')).status,401)
 async function join(name){
  const code=cli('convidar',name)
  const res=await post('login',{code})
  assert.equal((await post('login',{code})).status,401)
  return res.headers.get('set-cookie').split(';')[0]
 }
 const a=await join('Ana'),b=await join('Bia'),c=await join('Carlos')
 const password=readFileSync(env.DATA+"/admin.txt","utf8").trim()
 assert.equal((await post("admin",{action:"invite",name:"Eva",password:"errada"},a)).status,403)
 const admin=async data=>(await post("admin",{password,...data})).json()
 const {invite,people}=await admin({action:"invite",name:"Maria"})
 assert.equal(people[0].name,"Maria")
 assert.equal((await post("login",{code:invite})).status,200)
 const pending=await admin({action:"invite",name:"José"})
 await admin({action:"remove",to:pending.people[0].id})
 assert.equal((await post("login",{code:pending.invite})).status,401)
 assert.equal((await post('send',{to:2,kind:'text',body:'Oi'},a)).status,200)
 for(const [cookie,count] of [[b,1],[c,0]])assert.equal((await (await post('sync',{},cookie)).json()).events.length,count)
 await admin({action:'remove',to:1})
 assert.equal((await post('sync',{},a)).status,401)
 assert.equal((await simulate('/admin',{},'','GET')).status,200)
 assert.equal((await simulate('/admin.js',{},'','GET')).status,200)
 assert.equal((await simulate('/data/admin.txt',{},'','GET')).status,403)
})
