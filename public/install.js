const button=document.getElementById('install')
const guide=document.getElementById('guide')
const standalone=matchMedia('(display-mode: standalone)')
const installed=()=>standalone.matches||navigator.standalone
let promptEvent
if(!navigator.userAgent.includes('EloNative')&&'serviceWorker' in navigator&&window.isSecureContext){
  navigator.serviceWorker.register('/sw.js').catch(()=>console.warn('Cache offline indisponível.'))
  button.hidden=Boolean(installed())
  window.addEventListener('beforeinstallprompt',event=>{
    event.preventDefault()
    promptEvent=event
    button.hidden=Boolean(installed())
  })
  window.addEventListener('appinstalled',()=>{
    button.hidden=true
    promptEvent=null
    guide.close()
  })
  button.onclick=async()=>{
    if(promptEvent){
      const current=promptEvent
      promptEvent=null
      try{
        await current.prompt()
        await current.userChoice
        return
      }catch{}
    }
    guide.showModal()
  }
}
