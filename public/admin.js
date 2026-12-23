const $=id=>document.getElementById(id)
let adminSession='',timer
function reset(){
 clearTimeout(timer)
 adminSession=''
 $('panel').hidden=true
 $('people').replaceChildren()
 $('link').value=''
 $('code').value=''
 $('password').value=''
 $('new-password').value=''
 $('confirm-password').value=''
 $('access').hidden=false
}
async function request(action,extra={}){
 $('notice').textContent=''
 try{
  const response=await fetch('/admin',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({adminSession,action,...extra})})
  if(!response.ok){
   if(response.status===403)reset()
   $('notice').textContent=response.status===403?(action==='unlock'?'Código inválido ou vencido.':action==='password-login'?'Usuário ou senha inválidos.':'Sessão encerrada. Entre novamente.'): response.status===429?'Muitas tentativas. Aguarde um minuto.':'Confira os dados e tente novamente.'
   return
  }
  if(action==='logout')return location.replace('/')
  if(action==='change-password'){reset();$('notice').textContent='Senha alterada. Entre com a nova senha.';return}
  if(action==='unlock'||action==='password-login'){
   adminSession=(await response.json()).adminSession
   timer=setTimeout(()=>{reset();$('notice').textContent='Sessão encerrada.'},900000)
   return request('list')
  }
  const {people,invite}=await response.json()
  if(!adminSession)return
  const opening=$('panel').hidden
  $('access').hidden=true
  $('panel').hidden=false
  if(opening)$('family').focus()
  $('result').hidden=!invite
  $('link').value=invite?location.origin+'/#'+invite:''
  if(invite){
   $('instructions').textContent='Envie apenas para '+extra.name+'. Vale por 15 minutos e funciona uma vez.'+
    (['127.0.0.1','localhost'].includes(location.hostname)?' Este link só abre neste computador. Para celulares, use o endereço HTTPS da família.':'')
   $('name').value=''
   $('copy').textContent='Copiar link'
   $('result').scrollIntoView({block:'nearest'})
  }
  $('people').replaceChildren()
  for(const p of people){
   const row=document.createElement('article')
   const name=document.createElement('strong')
   name.textContent=p.name
   const status=document.createElement('small')
   status.textContent=p.family+' • '+(p.active?'Ativo':!p.pending?'Revogado':p.expires>Date.now()?'Convite pendente':'Convite vencido')
   const actions=document.createElement('div')
   actions.className='person-actions'
   row.append(name,status,actions)
   const button=document.createElement('button')
   button.textContent=p.active?'Remover acesso':'Cancelar convite'
   button.onclick=()=>{if(confirm(button.textContent+' de '+p.name+'?'))request('remove',{to:p.id})}
   if(p.active){
    const relink=document.createElement('button')
    relink.className='relink'
    relink.textContent='Vincular aparelho'
    relink.onclick=()=>{if(confirm('Gerar novo acesso de '+p.name+'? O acesso anterior será encerrado quando o convite for usado, mas as conversas serão preservadas.'))request('relink',{to:p.id,name:p.name})}
    actions.append(relink)
   }
   if(p.active||p.pending)actions.append(button)
   const erase=document.createElement("button")
   erase.textContent="Excluir dados"
   erase.onclick=()=>{if(confirm("Apagar permanentemente o perfil e as conversas de "+p.name+"?"))request("erase",{to:p.id})}
   actions.append(erase)
   $('people').append(row)
  }
 }catch{$('notice').textContent='Sem resposta do servidor. Confira a conexão.'}
}
$('password-login').onsubmit=async e=>{
 e.preventDefault()
 const button=e.submitter||$('password-login').querySelector('button')
 button.disabled=true
 const password=$('password').value
 $('password').value=''
 await request('password-login',{username:$('username').value.trim(),password})
 button.disabled=false
}
$('change-password').onsubmit=async e=>{
 e.preventDefault()
 const newPassword=$('new-password').value
 if(newPassword!==$('confirm-password').value){$('notice').textContent='As senhas não coincidem.';return}
 const button=e.submitter||$('change-password').querySelector('button')
 button.disabled=true
 await request('change-password',{newPassword})
 button.disabled=false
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
