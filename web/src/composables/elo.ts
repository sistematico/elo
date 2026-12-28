import { computed, reactive, ref, shallowRef } from 'vue'
import { isMessageKind, REVIEW_FAMILY } from '../../../shared/types.ts'
import type { CallKind, Contact, EloEvent, Me, MessageKind } from '../../../shared/types.ts'
import { api, onUnauthorized } from '../lib/api.ts'
import { note, setConnected } from './notice.ts'

/** Estado único da interface. Nada daqui é gravado no aparelho. */
export const state = reactive({
  welcome: false,
  me: undefined as Me | undefined,
  people: [] as Contact[],
  peer: undefined as number | undefined,
  /** Última conversa aberta, para devolver o foco à lista. */
  previousPeer: undefined as number | undefined,
  pushKey: null as string | null,
})
// Referências rasas: os corpos podem ter megabytes de áudio ou imagem.
export const messages = shallowRef<EloEvent[]>([])
/** Convite recebido pelo link ou colado na entrada. */
export const invitation = ref('')
export const drafts = new Map<number, string>()

export const isDemo = computed(() => state.me?.family === REVIEW_FAMILY)
export const person = (id: number | undefined) => state.people.find(p => p.id === id)
export const contactOf = (event: EloEvent) => event.sender === state.me?.id ? event.recipient : event.sender
export const latest = computed(() => new Map(messages.value.map(m => [contactOf(m), m])))

onUnauthorized(() => {
  if (state.me) location.replace('/')
  state.welcome = true
})

export async function send(to: number, kind: MessageKind | CallKind, body: string) {
  try {
    return await api('send', { to, kind, body })
  } catch {
    note('Não foi enviado. Confira sua conexão.')
  }
}

export function openChat(id: number) {
  state.peer = id
  markRead()
}

export function closeChat() {
  state.previousPeer = state.peer
  state.peer = undefined
}

function updateBadge() {
  const count = state.people.reduce((sum, p) => sum + p.unread, 0)
  document.title = (count ? `(${count}) ` : '') + 'Elo • Minha família'
  if ('setAppBadge' in navigator) (count ? navigator.setAppBadge(count) : navigator.clearAppBadge()).catch(() => { })
}

const lastRead = new Map<number, number>()
let readPending = false
async function markRead() {
  const id = state.peer
  if (!id || document.hidden || readPending) return
  const last = messages.value.findLast(m => m.sender === id)?.id ?? 0
  if (last <= (lastRead.get(id) ?? 0)) return
  readPending = true
  try {
    if (await api('read', { to: id, through: last })) lastRead.set(id, last)
  } catch {
    // Tenta de novo na próxima sincronização.
  } finally {
    readPending = false
  }
}

export async function removeMessage(message: EloEvent, action: 'self' | 'both') {
  try {
    if (await api('remove', { message: message.id, to: contactOf(message), action })) forget([message.id])
  } catch {
    note('Não foi possível apagar a mensagem.')
  }
}
const forget = (ids: number[]) => { messages.value = messages.value.filter(m => !ids.includes(m.id)) }

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
let after = 0
let removedAfter = 0

/** Consulta o servidor continuamente. Os sinais de chamada são entregues a onSignal. */
export function startSync(onSignal: (event: EloEvent) => Promise<void>) {
  document.addEventListener('visibilitychange', () => { if (!document.hidden) markRead() })
  async function sync() {
    let delay = 1100
    try {
      const result = await api('sync', { after, removedAfter })
      if (!result) return setConnected(true)
      if (!state.me && invitation.value) {
        invitation.value = ''
        note('Você já está no Elo. Envie o convite à pessoa que vai entrar.')
      }
      if (!same(state.people, result.people) || !state.me) {
        state.people = result.people
        if (state.peer && !person(state.peer)) closeChat()
        updateBadge()
      }
      if (!same(state.me, result.user)) state.me = result.user
      state.pushKey = result.pushKey
      state.welcome = false
      setConnected(true)

      const received: EloEvent[] = []
      for (const event of result.events) {
        after = event.id
        if (!person(contactOf(event))) continue
        if (isMessageKind(event.kind)) received.push(event)
        else try { await onSignal(event) } catch { note('Falha na chamada.') }
      }
      if (received.length) messages.value = [...messages.value, ...received]
      if (result.removals.length) {
        forget(result.removals.map(r => r.message))
        removedAfter = result.removals.at(-1)!.seq
      }
      markRead()
      if (result.events.length === 10 || result.removals.length === 100) delay = 50
    } catch {
      setConnected(false)
    }
    setTimeout(sync, delay)
  }
  sync()
}
