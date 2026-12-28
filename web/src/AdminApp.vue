<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, reactive, ref, useTemplateRef } from 'vue'
import type { AdminPerson, AdminResult } from '../../shared/types.ts'
import AppIcon from './components/AppIcon.vue'
import { inviteLink, localOnly } from './lib/links.ts'

type Action = 'password-login' | 'unlock' | 'list' | 'invite' | 'relink' | 'remove' | 'erase' | 'change-password' | 'logout'

const SESSION_MS = 15 * 60000
const notice = ref('')
const busy = ref(false)
const open = ref(false)
const people = ref<AdminPerson[]>([])
const invite = ref({ link: '', name: '' })
const copied = ref(false)
const login = reactive({ username: 'admin', password: '', code: '' })
const guest = reactive({ family: 'Principal', name: '' })
const change = reactive({ password: '', confirmation: '' })
const familyInput = useTemplateRef('familyInput')
const linkInput = useTemplateRef('linkInput')
const result = useTemplateRef('result')

// A sessão administrativa fica só na memória desta página.
let adminSession = ''
let timer: ReturnType<typeof setTimeout> | undefined

function reset() {
  clearTimeout(timer)
  adminSession = ''
  open.value = false
  people.value = []
  invite.value = { link: '', name: '' }
  login.password = login.code = change.password = change.confirmation = ''
}

function failure(action: Action, status: number) {
  if (status === 429) return 'Muitas tentativas. Aguarde um minuto.'
  if (status !== 403) return 'Confira os dados e tente novamente.'
  if (action === 'unlock') return 'Código inválido ou vencido.'
  return action === 'password-login' ? 'Usuário ou senha inválidos.' : 'Sessão encerrada. Entre novamente.'
}

/** Envia a ação e devolve a resposta, ou undefined depois de avisar sobre a falha. */
async function request<T>(action: Action, extra: object = {}): Promise<T | undefined> {
  notice.value = ''
  busy.value = true
  try {
    const response = await fetch('/admin', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ adminSession, action, ...extra }),
    })
    if (response.ok) return await response.json() as T
    if (response.status === 403) reset()
    notice.value = failure(action, response.status)
  } catch {
    notice.value = 'Sem resposta do servidor. Confira a conexão.'
  } finally {
    busy.value = false
  }
}

async function manage(action: Action, extra: { to?: number; name?: string; family?: string } = {}) {
  const data = await request<AdminResult>(action, extra)
  if (!data || !adminSession) return
  const opening = !open.value
  open.value = true
  people.value = data.people
  invite.value = data.invite ? { link: inviteLink(data.invite), name: extra.name ?? '' } : { link: '', name: '' }
  copied.value = false
  await nextTick()
  if (opening) familyInput.value?.focus()
  if (data.invite) {
    guest.name = ''
    result.value?.scrollIntoView({ block: 'nearest' })
  }
}

async function enter(action: 'password-login' | 'unlock', extra: object) {
  const data = await request<{ adminSession: string }>(action, extra)
  if (!data) return
  adminSession = data.adminSession
  timer = setTimeout(() => {
    reset()
    notice.value = 'Sessão encerrada.'
  }, SESSION_MS)
  await manage('list')
}
function passwordLogin() {
  const { username, password } = login
  login.password = ''
  return enter('password-login', { username: username.trim(), password })
}
function unlock() {
  const { code } = login
  login.code = ''
  return enter('unlock', { code })
}
async function changePassword() {
  if (change.password !== change.confirmation) {
    notice.value = 'As senhas não coincidem.'
    return
  }
  if (!await request('change-password', { newPassword: change.password })) return
  reset()
  notice.value = 'Senha alterada. Entre com a nova senha.'
}
async function logout() {
  if (await request('logout')) location.replace('/')
  reset()
}
async function copy() {
  try {
    await navigator.clipboard.writeText(invite.value.link)
    copied.value = true
  } catch {
    linkInput.value?.select()
    notice.value = 'Copie o texto selecionado.'
  }
}

function status(p: AdminPerson) {
  if (p.active) return { text: 'Ativo', tone: 'good' }
  if (!p.pending) return { text: 'Revogado', tone: '' }
  return p.expires > Date.now() ? { text: 'Convite pendente', tone: 'wait' } : { text: 'Convite vencido', tone: '' }
}
const removeLabel = (p: AdminPerson) => p.active ? 'Remover acesso' : 'Cancelar convite'

function relink(p: AdminPerson) {
  if (confirm(`Gerar novo acesso de ${p.name}? O acesso anterior será encerrado quando o convite for usado, mas as conversas serão preservadas.`)) manage('relink', { to: p.id, name: p.name })
}
function remove(p: AdminPerson) {
  if (confirm(`${removeLabel(p)} de ${p.name}?`)) manage('remove', { to: p.id })
}
function erase(p: AdminPerson) {
  if (confirm(`Apagar permanentemente o perfil e as conversas de ${p.name}?`)) manage('erase', { to: p.id })
}

onMounted(() => addEventListener('pagehide', reset))
onBeforeUnmount(() => removeEventListener('pagehide', reset))
</script>

<template>
  <header><img src="/icon.png" width="48" height="48" alt=""><span class="brand">Elo</span><small>Administração</small></header>
  <section class="content-page admin-page">
    <a class="back-link" href="/"><AppIcon name="back" />Voltar ao Elo</a>
    <h1>Área do administrador</h1>
    <div id="notice" role="alert">{{ notice }}</div>

    <div v-if="!open" id="access">
      <p>Já faz parte de uma família? <a href="/">Volte ao Elo</a> e toque em Convidar. Para entrar, abra o link recebido.</p>
      <form id="password-login" class="admin-form" @submit.prevent="passwordLogin">
        <label>Usuário<input id="username" v-model="login.username" autocomplete="username" required></label>
        <label>Senha<input id="password" v-model="login.password" type="password" autocomplete="current-password" required maxlength="128"></label>
        <button :disabled="busy">Entrar</button>
      </form>
      <details>
        <summary>Primeiro acesso ou recuperar senha</summary>
        <p>Peça ao responsável pelo servidor um código de administração. Vale por 5 minutos e funciona uma vez.</p>
        <form id="unlock" @submit.prevent="unlock">
          <label>Código de administração<input id="code" v-model="login.code" type="text" inputmode="numeric" autocomplete="one-time-code" required pattern="[0-9]{8}" maxlength="8" placeholder="8 dígitos"></label>
          <button :disabled="busy">Entrar com código</button>
        </form>
      </details>
    </div>

    <div v-else id="panel">
      <form id="create" @submit.prevent="manage('invite', { name: guest.name.trim(), family: guest.family.trim() })">
        <label>Família<input id="family" ref="familyInput" v-model="guest.family" maxlength="40" aria-describedby="family-help"></label>
        <p id="family-help">Use o mesmo nome para reunir parentes.</p>
        <label>Nome do familiar<input id="name" v-model="guest.name" maxlength="40" required></label>
        <button :disabled="busy">Gerar convite</button>
      </form>
      <div v-if="invite.link" id="result" ref="result">
        <p id="instructions">
          Envie apenas para {{ invite.name }}. Vale por 15 minutos e funciona uma vez.
          <template v-if="localOnly()">Este link só abre neste computador. Para celulares, use o endereço HTTPS da família.</template>
        </p>
        <input id="link" ref="linkInput" readonly :value="invite.link" aria-label="Convite gerado">
        <button id="copy" @click="copy"><AppIcon name="copy" />{{ copied ? 'Link copiado' : 'Copiar link' }}</button>
      </div>
      <h2>Pessoas e convites</h2>
      <div id="people">
        <article v-for="p in people" :key="p.id">
          <div class="person-info">
            <div><strong>{{ p.name }}</strong><small>Família {{ p.family }}</small></div>
            <span class="badge" :class="status(p).tone">{{ status(p).text }}</span>
          </div>
          <div class="person-actions">
            <button v-if="p.active" class="secondary" @click="relink(p)">Vincular aparelho</button>
            <button v-if="p.active || p.pending" class="secondary" @click="remove(p)">{{ removeLabel(p) }}</button>
            <button class="danger-text" @click="erase(p)">Excluir dados</button>
          </div>
        </article>
      </div>
      <details>
        <summary>Alterar senha de administração</summary>
        <form id="change-password" class="admin-form" @submit.prevent="changePassword">
          <label>Nova senha<input id="new-password" v-model="change.password" type="password" autocomplete="new-password" minlength="12" maxlength="128" required></label>
          <label>Confirme a nova senha<input id="confirm-password" v-model="change.confirmation" type="password" autocomplete="new-password" minlength="12" maxlength="128" required></label>
          <button :disabled="busy">Salvar nova senha</button>
        </form>
      </details>
      <button id="lock" class="secondary" @click="logout"><AppIcon name="leave" />Sair da administração</button>
    </div>
  </section>
</template>
