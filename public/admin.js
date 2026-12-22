const $=id=>document.getElementById(id)
let adminSession='',timer
function reset(){
 clearTimeout(timer)
 adminSession=''
 $('panel').hidden=true
 $('people').replaceChildren()
 $('link').value=''
 $('code').value=''
 $('access').hidden=false
}
async function request(action,extra={}){
 $('notice').textContent=''
 try{
  const response=await fetch('/admin',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({adminSession,action,...extra})})
  if(!response.ok){
   if(response.status===403)reset()
   $('notice').textContent=response.status===403?(action==='unlock'?'Código inválido ou vencido.':'Sessão encerrada. Entre novamente.'): 'Confira os dados e tente novamente.'
   return
  }
  if(action==='logout')return location.replace('/')
  if(action==='unlock'){
   adminSession=(await response.json()).adminSession
   timer=setTimeout(()=>{reset();$('notice').textContent='Sessão encerrada.'},900000)
   return request('list')
  }
  const {people,invite}=await response.json()
  if(!adminSession)return
  $('access').hidden=true
  $('panel').hidden=false
  $('result').hidden=!invite
  $('link').value=invite?location.origin+'/#'+invite:''
  if(invite){
   $('instructions').textContent='Envie apenas para '+extra.name+'. Vale por 15 minutos e funciona uma vez.'+
    (['127.0.0.1','localhost'].includes(location.hostname)?' Este link só abre neste computador. Para celulares, use o endereço HTTPS da família.':'')
   $('name').value=''
   $('copy').textContent='Copiar link'
  }
  $('people').replaceChildren()
  for(const p of people){
   const row=document.createElement('article')
   row.textContent=p.name+' • '+p.family+' • '+(p.active?'Ativo':!p.pending?'Revogado':p.expires>Date.now()?'Convite pendente':'Convite vencido')
   const button=document.createElement('button')
   button.textContent=p.active?'Remover acesso':'Cancelar convite'
   button.onclick=()=>{if(confirm(button.textContent+' de '+p.name+'?'))request('remove',{to:p.id})}
   if(p.active||p.pending)row.append(button)
   const erase=document.createElement("button")
   erase.textContent="Excluir dados"
   erase.onclick=()=>{if(confirm("Apagar permanentemente o perfil e as conversas de "+p.name+"?"))request("erase",{to:p.id})}
   row.append(erase)
   $('people').append(row)
  }
 }catch{$('notice').textContent='Sem resposta do servidor. Confira a conexão.'}
}
$('unlock').onsubmit=e=>{e.preventDefault();request('unlock',{code:$('code').value});$('code').value=''}
$('create').onsubmit=async e=>{
 e.preventDefault()
 const button=e.submitter||$('create').querySelector('button')
 button.disabled=true
 await request('invite',{name:$('name').value.trim(),family:$('family').value.trim()})
 button.disabled=false
}
$('copy').onclick=async()=>{
 try{await navigator.clipboard.writeText($('link').value);$('copy').textContent='Link copiado'}
 catch{$('link').select();$('notice').textContent='Copie o texto selecionado.'}
}
$('lock').onclick=()=>{request('logout');reset()}
addEventListener('pagehide',reset)
