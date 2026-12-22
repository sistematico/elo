import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync} from 'node:fs'
test('HTTPS via Nginx, origem e cookie',async t=>{
 const origin='https://elo.paxa.dev'
 const data=mkdtempSync('/tmp/elo-proxy-')
 Object.assign(process.env,{PUBLIC_ORIGIN:origin,DATA:data,ELO_TEST:'1',CERT:'',RELEASE:'teste'})
 t.after(()=>rmSync(data,{recursive:true}))
 const {simulate}=await import('./simulate.js')
 const {cli}=await import('./server.js')
 const code=cli('convidar','Ana')
 assert.equal((await simulate('/login',{code})).status,403)
 const response=await simulate('/login',{code},'','POST',origin)
 assert.match(response.headers.get('set-cookie'),/; Secure/)
 const get=path=>simulate(path,{},'','GET')
 assert.deepEqual(await (await get('/health')).json(),{ok:true,version:'teste'})
 assert.equal((await get('/privacidade')).status,200)
 const manifest=await (await get('/manifest.webmanifest')).json()
 assert.equal(manifest.start_url,'/')
 for(const icon of manifest.icons){
  const bytes=Buffer.from(await (await get(icon.src)).arrayBuffer())
  assert.equal(bytes.readUInt32BE(16)+'x'+bytes.readUInt32BE(20),icon.sizes)
 }
 for(const file of ['/sw.js','/install.js']){
  assert.equal((await get(file)).headers.get('content-type'),'text/javascript')
 }
})
