// Executado no Actions com o Chrome do runner e um servidor temporário.
const assert=require('node:assert/strict')
const {chromium}=require('playwright-core')
async function run(){
  const browser=await chromium.launch({channel:'chrome'})
  try{
    const context=await browser.newContext({viewport:{width:360,height:740}})
    const page=await context.newPage()
    page.setDefaultTimeout(15000)
    const errors=[]
    page.on('pageerror',error=>errors.push(error.message))
    await page.goto('http://127.0.0.1:3188/')
    await page.waitForSelector('#welcome')
    await page.waitForFunction(()=>navigator.serviceWorker.controller!==null)
    const cdp=await context.newCDPSession(page)
    await cdp.send('Page.enable')
    const manifest=await cdp.send('Page.getAppManifest')
    assert.equal(JSON.parse(manifest.data).display,'standalone')
    assert.equal(manifest.errors.filter(e=>e.critical).length,0)
    assert.ok(await page.isVisible('#install'))
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
    await context.setOffline(true)
    await page.reload()
    await page.waitForSelector('#notice:not(:empty)')
    assert.match(await page.textContent('#notice'),/Reconectando/)
    const paths=await page.evaluate(async()=>{
      const cache=await caches.open('elo-interface-v1')
      return (await cache.keys()).map(r=>new URL(r.url).pathname).sort()
    })
    assert.deepEqual(paths,['/','/app.js','/icon.png','/install.js','/manifest.webmanifest','/small.png','/style.css'])
    await context.setOffline(false)
    await page.setViewportSize({width:1280,height:800})
    await page.waitForSelector('#welcome')
    assert.ok(await page.isVisible('#install'))
    assert.deepEqual(errors,[])
  }finally{await browser.close()}
}
run().catch(error=>{console.error(error);process.exitCode=1})
