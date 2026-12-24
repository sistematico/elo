const $=id=>document.getElementById(id)
const show=(id,yes)=>$(id).hidden=!yes
let noticeTimer
function note(s){
 clearTimeout(noticeTimer)
 $('notice').textContent=s
 if(!s.startsWith('Reconectando'))noticeTimer=setTimeout(()=>$('notice').textContent='',5000)
}
const make=(tag,s='')=>Object.assign(document.createElement(tag),{textContent:s})
let me,people=[],peer,after=0,recording,call
const historyItems=[]
let pushKey,reg,subscription,pushReady=false,registered=false,readPending=false,lastRead=new Map()
const person=id=>people.find(p=>p.id===id)
async function api(path,data){
 const r=await fetch('/'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)})
 if(r.status===401){
  if(me)location.replace('/')
  show('welcome',true)
  return
 }
 if(!r.ok)throw Error()
 return r.json()
}
async function send(to,kind,body){
 try{return await api('send',{to,kind,body})}
 catch{note('Não foi enviado. Confira sua conexão.')}
}
function badge(){
 const count=people.reduce((sum,p)=>sum+(p.unread||0),0)
 document.title=count?'('+count+') Elo • Minha família':'Elo • Minha família'
 if('setAppBadge' in navigator){
  const result=count?navigator.setAppBadge(count):navigator.clearAppBadge()
  result?.catch(()=>{})
 }
}
async function markRead(){
 if(!peer||document.hidden||readPending)return
 const id=peer,last=historyItems.reduce((n,m)=>m.sender===id?Math.max(n,m.id):n,0)
 if(last<=(lastRead.get(id)||0))return
 readPending=true
 try{if(await api('read',{to:id,through:last}))lastRead.set(id,last)}catch{}
 finally{readPending=false}
}
document.addEventListener('visibilitychange',()=>{if(!document.hidden)markRead()})
const decodeKey=value=>Uint8Array.from(atob(value.replace(/-/g,'+').replace(/_/g,'/').padEnd(Math.ceil(value.length/4)*4,'=')),c=>c.charCodeAt(0))
function pushLabel(){
 const button=$('notifications')
 button.textContent=registered?'Desativar notificações':'Ativar notificações'
 button.disabled=!pushReady
}
async function setupPush(){
 if(!pushKey||pushReady||!window.isSecureContext||!('serviceWorker' in navigator)||!('PushManager' in window)||!('Notification' in window))return
 try{
  reg=await navigator.serviceWorker.ready
  subscription=await reg.pushManager.getSubscription()
  pushReady=true
  show('notifications',true)
  if(subscription&&Notification.permission==='granted'){
   registered=Boolean(await api('push/subscribe',{subscription:subscription.toJSON()}))
  }
  pushLabel()
 }catch{}
}
$('notifications').onclick=async()=>{
 if(!pushReady)return
 const button=$('notifications')
 button.disabled=true
 try{
  if(registered&&subscription){
   await api('push/unsubscribe',{endpoint:subscription.endpoint})
   await subscription.unsubscribe()
   subscription=null
   registered=false
   note('Notificações desativadas.')
  }else{
   if(Notification.permission==='denied'){note('Autorize as notificações nos Ajustes do aparelho.');return}
   // A assinatura deve ser solicitada diretamente pelo gesto, inclusive no iPhone.
   subscription=subscription||await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:decodeKey(pushKey)})
   registered=Boolean(await api('push/subscribe',{subscription:subscription.toJSON()}))
   note(registered?'Notificações ativadas.':'Não foi possível ativar as notificações.')
  }
 }catch{note('Não foi possível ativar as notificações. No iPhone, instale e abra o Elo pela tela inicial e confira a permissão.')}
 finally{pushLabel();$('settings').close()}
}
const photos=new Map(),latest=new Map(),drafts=new Map()
function avatar(p,logo=false){
 const node=make('span')
 node.className='contact-avatar'
 node.setAttribute('aria-hidden','true')
 if(logo)node.append(Object.assign(make('img'),{src:'/icon.png',alt:''}))
 else node.textContent=Array.from(p.name.trim())[0]?.toLocaleUpperCase('pt-BR')||'?'
 if(!p.photoVersion)return node
 let entry=photos.get(p.id)
 if(entry?.version!==p.photoVersion){
  const pending=api('photo',{to:p.id}).then(result=>result?.avatar).catch(()=>{
   photos.delete(p.id)
  })
  entry={version:p.photoVersion,pending}
  photos.set(p.id,entry)
 }
 entry.pending.then(data=>{
  if(!data)return
  const canvas=make('canvas')
  canvas.width=canvas.height=96
  const pixels=Uint8ClampedArray.from(atob(data),c=>c.charCodeAt(0))
  canvas.getContext('2d').putImageData(new ImageData(pixels,96),0,0)
  node.replaceChildren(canvas)
 })
 return node
}
function heading(){
 const p=person(peer)
 $('name').textContent=p.name
 $('portrait').replaceChildren(avatar(p,true))
 $('presence').textContent=p.online?'Online':'Offline'
}
$('account').onclick=()=>$('settings').showModal()
$('more').onclick=()=>$('contact-options').showModal()
$('choose').onclick=()=>$('file').click()
$('file').onchange=()=>{
 const file=$('file').files[0]
 if(file)savePhoto(file)
 $('file').value=''
}
$('remove').onclick=()=>savePhoto(null)
async function savePhoto(file){
 $('choose').disabled=$('remove').disabled=true
 try{
  let body=null
  if(file){
   if(file.size>12582912||!['image/jpeg','image/png','image/webp'].includes(file.type))throw Error()
   const img=await createImageBitmap(file)
   const size=Math.min(img.width,img.height)
   const canvas=make('canvas')
   canvas.width=canvas.height=96
   const ctx=canvas.getContext('2d')
   ctx.drawImage(img,(img.width-size)/2,(img.height-size)/2,size,size,0,0,96,96)
   img.close()
   body=btoa(String.fromCharCode(...ctx.getImageData(0,0,96,96).data))
  }
  if(await api('avatar',{body})){
   $('settings').close()
   note(file?'Foto de perfil atualizada.':'Foto removida.')
  }
 }catch{alert('Não foi possível atualizar a foto. Confira a conexão e use JPG, PNG ou WebP de até 12 MB.')}
 finally{$('choose').disabled=$('remove').disabled=false}
}
function composer(){
 const typing=!!$('msg').value.trim()
 show('record',!typing||!!recording)
 show('send',typing&&!recording)
 show('compose',!recording)
}
$('msg').oninput=composer
function list(focusContact=document.activeElement?.dataset.contact){
 const box=$('list')
 box.replaceChildren()
 if(!people.length){
  const empty=make('p','Quando outra pessoa entrar, ela aparecerá aqui.')
  empty.className='empty-contacts'
  box.append(empty)
 }
 let nextFocus
 const sorted=[...people].sort((a,b)=>(latest.get(b.id)?.id||0)-(latest.get(a.id)?.id||0))
 for(const p of sorted){
  const btn=make('button')
  btn.className='contact'
  btn.dataset.contact=p.id
  const last=latest.get(p.id)
  const preview=last&&(last.sender===me.id?'Você: ':'')+(last.kind==='audio'?'Áudio':last.kind==='image'?'Imagem':last.body)
  const status=make('small',p.unread?(p.unread===1?'Nova mensagem':p.unread+' novas mensagens'):preview||(p.online?'Online':'Offline'))
  status.className=p.unread?'unread':p.online?'online':'offline'
  const info=make('span',p.name)
  info.append(' ',status)
  btn.append(avatar(p),info)
  if(last)btn.append(make('time',new Date(last.time).toLocaleTimeString('pt-BR',{timeStyle:'short'})))
  btn.onclick=()=>chat(p.id)
  box.append(btn)
  if(btn.dataset.contact===focusContact)nextFocus=btn
 }
 if(focusContact)(nextFocus||$('family').querySelector('h1')).focus()
}
$('invite').onclick=()=>{
 $('family-name').textContent='Família '+me.family
 $('guest').value=$('invite-link').value=$('invite-status').textContent=''
 show('generate',true)
 show('generated',false)
 $('invitation').showModal()
}
$('generate').onsubmit=async e=>{
 e.preventDefault()
 const name=$('guest').value.trim()
 if(!name)return $('invite-status').textContent='Informe o nome da pessoa.'
 const submit=$('generate').querySelector('button')
 submit.disabled=true
 try{
  const {invite}=await api('invite',{name})
  $('guest-name').textContent=name
  $('invite-link').value=location.origin+'/#'+invite
  $('invite-status').textContent=['localhost','127.0.0.1'].includes(location.hostname)?'Este endereço só funciona neste computador. Em outro aparelho, cole o convite no Elo da família.':''
  show('generate',false)
  show('generated',true)
  show('share',!!navigator.share)
  $('copy-link').focus()
 }catch{$('invite-status').textContent='Não foi possível gerar o convite. Tente novamente.'}
 finally{submit.disabled=false}
}
$('copy-link').onclick=async()=>{
 try{
  await navigator.clipboard.writeText($('invite-link').value)
  $('invite-status').textContent='Link copiado.'
 }catch{
  $('invite-link').select()
  $('invite-status').textContent='Copie o link selecionado.'
 }
}
$('share').onclick=async()=>{
 try{await navigator.share({title:'Convite para o Elo',url:$('invite-link').value})}
 catch(error){if(error.name!=='AbortError')$('invite-status').textContent='Use Copiar link para enviar o convite.'}
}
$('attach').onclick=()=>$('image-file').click()
$('image-file').onchange=async()=>{
 const id=peer,file=$('image-file').files[0]
 $('image-file').value=''
 if(!id||!file)return
 $('attach').disabled=true
 try{
  if(file.size>20*1024*1024||!['image/jpeg','image/png','image/webp'].includes(file.type))throw Error()
  const img=await createImageBitmap(file)
  const scale=Math.min(1,1440/Math.max(img.width,img.height))
  const canvas=make('canvas')
  canvas.width=Math.max(1,Math.round(img.width*scale))
  canvas.height=Math.max(1,Math.round(img.height*scale))
  const ctx=canvas.getContext('2d')
  ctx.fillStyle='#fff'
  ctx.fillRect(0,0,canvas.width,canvas.height)
  ctx.drawImage(img,0,0,canvas.width,canvas.height)
  img.close()
  if(id!==peer)return
  $('preview-name').textContent='Enviar para '+person(id).name+'?'
  $('preview-image').src=canvas.toDataURL('image/jpeg',.82)
  $('preview').showModal()
 }catch{note('Escolha uma imagem JPG, PNG ou WebP de até 20 MB.')}
 finally{$('attach').disabled=false}
}
$('preview').onclose=()=>$('preview-image').removeAttribute('src')
$('confirm-image').onclick=()=>{
 const src=$('preview-image').src
 $('preview').close()
 send(peer,'image',src)
}
function player(src){
 const wrap=make('div'),audio=make('audio'),play=make('button','▶'),seek=make('input'),time=make('span')
 wrap.className='player'
 audio.preload='metadata'
 audio.src=src
 seek.type='range'
 seek.min=0
 seek.step=.1
 seek.value=0
 seek.disabled=true
 seek.setAttribute('aria-label','Posição do áudio')
 function refresh(){
  const duration=Number.isFinite(audio.duration)?audio.duration:0
  seek.disabled=!duration
  seek.max=duration
  seek.value=audio.currentTime
  const seconds=Math.floor(audio.currentTime||duration)
  time.textContent=Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0')
  play.textContent=audio.paused?'▶':'Ⅱ'
  play.setAttribute('aria-label',audio.paused?'Reproduzir áudio':'Pausar áudio')
 }
 play.onclick=async()=>{
  if(!audio.paused)return audio.pause()
  for(const other of document.querySelectorAll('audio'))if(other!==audio)other.pause()
  try{await audio.play()}catch{note('Não foi possível reproduzir este áudio.')}
 }
 seek.oninput=()=>{audio.currentTime=Number(seek.value)}
 audio.onplay=audio.onpause=audio.ontimeupdate=audio.ondurationchange=refresh
 refresh()
 wrap.append(audio,play,seek,time)
 return wrap
}
let removedAfter=0,selected
function forget(id){
 const index=historyItems.findIndex(m=>m.id===id)
 if(index<0)return
 const [m]=historyItems.splice(index,1)
 const contact=m.sender===me.id?m.recipient:m.sender
 if(latest.get(contact)===m)
  latest.set(contact,historyItems.findLast(x=>x.sender===contact||x.recipient===contact))
 const item=$('history').querySelector('[data-message="'+id+'"]')
 item?.querySelector('audio')?.pause()
 item?.remove()
 if(selected===m)$('message-options').close()
 if($('picture').dataset.message===String(id))$('picture').close()
}
async function removeMessage(action){
 const m=selected
 $('message-options').close()
 try{
  if(await api('remove',{message:m.id,to:peer,action})){
   forget(m.id)
   list()
   $('history').focus()
  }
 }catch{note('Não foi possível apagar a mensagem.')}
}
$('only-me').onclick=()=>removeMessage('self')
$('both').onclick=()=>removeMessage('both')
$('message-options').onclose=()=>{selected=null}
$('picture').onclose=()=>$('picture').querySelector('img').removeAttribute('src')
function display(m){
 const item=make('article')
 item.dataset.message=m.id
 if(m.sender===me.id)item.className='mine'
 if(m.kind==='audio')item.append(player(m.body))
 else if(m.kind==='image'){
  const button=make('button'),img=make('img')
  button.className='photo-message'
  img.src=m.body
  img.alt='Ampliar imagem'
  button.append(img)
  button.onclick=()=>{
   $('picture').dataset.message=m.id
   $('picture').querySelector('img').src=m.body
   $('picture').showModal()
  }
  item.append(button)
 }else item.textContent=m.body
 const date=new Date(m.time)
 const options=make('button','⋯')
 options.className='message-menu'
 options.setAttribute('aria-label','Opções da mensagem')
 options.onclick=()=>{
  selected=m
  show('both',m.sender===me.id)
  $('message-options').showModal()
 }
 const meta=make('div')
 meta.className='message-meta'
 const stamp=make('time',date.toLocaleString('pt-BR',{...(date.toDateString()===new Date().toDateString()?{}:{day:'2-digit',month:'2-digit'}),hour:'2-digit',minute:'2-digit'}))
 stamp.dateTime=date.toISOString()
 stamp.title=date.toLocaleString('pt-BR')
 meta.append(stamp,options)
 item.append(meta)
 const box=$('history')
 const photo=item.querySelector('.photo-message img')
 if(photo)photo.onload=()=>{
  if(item===box.lastElementChild)box.scrollTop=box.scrollHeight
 }
 box.append(item)
 box.scrollTop=box.scrollHeight
}
function chat(id){
 const previous=peer
 if(peer)drafts.set(peer,$('msg').value)
 $('contact-options').close()
 $('message-options').close()
 $('picture').close()
 $('preview').close()
 for(const audio of document.querySelectorAll('#history audio'))audio.pause()
 stopAudio(false)
 peer=id
 show('family',!id)
 show('chat',!!id)
 show('faces',false)
 $('emoji').setAttribute('aria-expanded','false')
 $('msg').value=drafts.get(id)||''
 composer()
 $('history').replaceChildren()
 if(!id)return list(String(previous))
 heading()
 historyItems.filter(m=>m.sender===id||m.recipient===id).forEach(display)
 $('name').focus()
 markRead()
}
$('back').onclick=()=>chat()
$('compose').onsubmit=async e=>{
 e.preventDefault()
 const input=$('msg'),text=input.value,id=peer
 if(!text.trim()||$('send').disabled)return
 $('send').disabled=true
 if(await send(id,'text',text)){
  if(peer===id&&input.value===text){input.value='';composer();input.focus()}
  if(drafts.get(id)===text)drafts.delete(id)
 }
 $('send').disabled=false
}
$('emoji').onclick=()=>{
 const open=$('faces').hidden
 show('faces',open)
 $('emoji').setAttribute('aria-expanded',String(open))
 if(open)$('faces').firstElementChild.focus()
}
for(const face of ['😊','❤️','👍','🙏','😂','😘','🥰','👏','😢','🌷']){
 const btn=make('button',face)
 btn.onclick=()=>{
  const input=$('msg')
  if(input.value.length+face.length<=input.maxLength)input.value+=face
  composer()
  show('faces',false)
  $('emoji').setAttribute('aria-expanded','false')
  $('msg').focus()
 }
 $('faces').append(btn)
}
const release=stream=>stream?.getTracks().forEach(t=>t.stop())
function stopAudio(save){
 if(!recording)return
 const r=recording
 recording=null
 clearTimeout(r.timer)
 r.save=save
 r.stop()
 release(r.stream)
 composer()
 show('cancel',false)
 $('record').querySelector('span').textContent='Gravar áudio'
}
$('cancel').onclick=()=>stopAudio(false)
$('record').onclick=async()=>{
 if(recording)return stopAudio(true)
 const id=peer
 let stream
 try{
  stream=await navigator.mediaDevices.getUserMedia({audio:true})
  if(id!==peer||recording||call)return release(stream)
  const r=new MediaRecorder(stream,{audioBitsPerSecond:48000})
  const chunks=[]
  r.ondataavailable=e=>chunks.push(e.data)
  r.onstop=()=>{
   if(!r.save)return
   const reader=new FileReader()
   reader.onload=()=>send(id,'audio',reader.result)
   reader.readAsDataURL(new Blob(chunks,{type:r.mimeType.split(';')[0]}))
  }
  r.start()
  recording=r
  composer()
  show('cancel',true)
  $('record').querySelector('span').textContent='Enviar áudio'
  r.timer=setTimeout(()=>stopAudio(true),60000)
 }catch{release(stream);note('Confira a permissão do microfone.')}
}
function signal(c,kind,data){
 return send(c.id,kind,JSON.stringify({key:c.key,video:c.video,data}))
}
function end(tell=true){
 if(!call)return
 const c=call
 call=null
 clearTimeout(c.timer)
 if(tell)signal(c,'end')
 c.pc.close()
 release(c.stream)
 $('local').srcObject=$('remote').srcObject=null
 $('call').close()
}
function begin(id,video,key=crypto.randomUUID(),offer){
 stopAudio(false)
 const pc=new RTCPeerConnection()
 const c=call={id,video,key,offer,pc}
 c.timer=setTimeout(()=>{end();note('Chamada sem conexão.')},40000)
 $('caller').textContent=person(id).name+(video?' • Vídeo':' • Áudio')+(offer?' chamando…':' • Ligando…')
 show('accept',!!offer)
 show('local',video)
 show('remote',video)
 $('call').showModal()
 pc.ontrack=e=>{$('remote').srcObject=e.streams[0];$('remote').play().catch(()=>{$('remote').controls=true;show('remote',true)})}
 pc.onconnectionstatechange=()=>{
  if(call!==c)return
  if(pc.connectionState==='connected'){clearTimeout(c.timer);$('caller').textContent='Em chamada • '+person(id)?.name}
  if(pc.connectionState==='failed')end()
 }
 if(!offer)connect(c)
}
async function connect(c){
 show('accept',false)
 try{
  const stream=await navigator.mediaDevices.getUserMedia({audio:true,video:c.video})
  if(call!==c)return release(stream)
  c.stream=stream
  $('local').srcObject=stream
  const pc=c.pc
  stream.getTracks().forEach(t=>pc.addTrack(t,stream))
  if(c.offer)await pc.setRemoteDescription(c.offer)
  await pc.setLocalDescription()
  if(pc.iceGatheringState!=='complete')await new Promise(resolve=>{
   pc.onicegatheringstatechange=()=>{if(pc.iceGatheringState==='complete')resolve()}
   setTimeout(resolve,3500)
  })
  if(call===c)await signal(c,pc.localDescription.type,pc.localDescription)
 }catch{if(call===c){end();note('Confira a conexão e as permissões de câmera e microfone.')}}
}
async function receive(m){
 const {key,video,data}=JSON.parse(m.body)
 if(m.kind==='offer'&&!call&&typeof video==='boolean'&&data?.type==='offer')begin(m.sender,video,key,data)
 else if(call&&call.key===key&&call.id===m.sender){
  if(m.kind==='end')end(false)
  if(m.kind==='answer')await call.pc.setRemoteDescription(data)
 }
}
$('accept').onclick=()=>connect(call)
$('end').onclick=()=>end()
$('call').oncancel=()=>end()
for(const id of ['phone','camera'])$(id).onclick=()=>person(peer)?.online?begin(peer,id==='camera'):note('A pessoa precisa estar com o Elo aberto para atender.')
async function sync(){
 let delay=1100
 try{
  const result=await api('sync',{after,removedAfter})
  if(!result){
   note('')
   return
  }
  if(!me&&$('code').value){
   $('code').value=''
   note('Você já está no Elo. Envie o convite à pessoa que vai entrar.')
  }
  const changed=!me||JSON.stringify(people)!==JSON.stringify(result.people)
  if(!me||me.photoVersion!==result.user.photoVersion){
   $('self').replaceChildren(avatar(result.user))
   $('options').append($('install'))
   show('account',true)
   show('profile',result.user.family!=='@review')
   show('remove',!!result.user.photoVersion)
  }
  me=result.user
  if(!pushKey&&result.pushKey){pushKey=result.pushKey;setupPush()}
  show('invite',me.family!=='@review')
  show("delete",me.family!=="@review")
  show("more",me.family!=="@review")
  $('me').textContent=me.name
  if(changed){
   people=result.people
   if(peer&&!person(peer))chat()
   if(call&&!person(call.id))end(false)
   if(peer)heading()
   badge()
  }
  show('welcome',false)
  show('family',!peer)
  if($('notice').textContent.startsWith('Reconectando'))note('')
  let updated=false
  for(const m of result.events){
   after=m.id
   if(!person(m.sender===me.id?m.recipient:m.sender))continue
   if(['text','audio','image'].includes(m.kind)){
    historyItems.push(m)
    latest.set(m.sender===me.id?m.recipient:m.sender,m)
    updated=true
    if(peer===m.sender||peer===m.recipient)display(m)

   }else try{await receive(m)}catch{note('Falha na chamada.')}
  }
  for(const removal of result.removals||[]){
   forget(removal.message)
   removedAfter=removal.seq
   updated=true
  }
  if(changed||updated)list()
  markRead()
  if(result.events.length===10||result.removals?.length===100)delay=50
 }catch{note('Reconectando… Confira a rede. As conversas precisam do servidor do Elo.')}
 setTimeout(sync,delay)
}
$('login').onsubmit=async e=>{
 e.preventDefault()
 try{
  if(await api('login',{code:$('code').value.trim().split('#').pop()}))location.replace('/')
  else note('Este convite é inválido, já foi usado ou venceu. Peça outro à sua família.')
 }catch{note('Não foi possível entrar.')}
}
if(location.hash){
 $('code').value=location.hash.slice(1)
 history.replaceState(null,'','/')
}
sync()

$('delete').onclick=async()=>{
 if(!confirm('Excluir sua conta e todas as suas conversas para ambos os participantes? Esta ação é permanente.'))return
 try{if(await api('delete',{}))location.replace('/')}
 catch{note('Falha ao excluir a conta. Tente novamente.')}
}
$('block').onclick=async()=>{
 if(!confirm('Bloquear este contato? Vocês deixarão de se ver. Para voltar a conversar será necessário um novo convite.'))return
 try{if(await api('block',{to:peer}))location.reload()}
 catch{note('Falha ao bloquear. Tente novamente.')}
}
