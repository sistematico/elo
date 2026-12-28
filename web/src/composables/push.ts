import { ref, watch } from 'vue'
import { api } from '../lib/api.ts'
import { state } from './elo.ts'
import { note } from './notice.ts'

export const pushReady = ref(false)
export const pushActive = ref(false)
export const pushBusy = ref(false)
let registration: ServiceWorkerRegistration
let subscription: PushSubscription | null = null

const decodeKey = (value: string) => Uint8Array.from(
  atob(value.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(value.length / 4) * 4, '=')), c => c.charCodeAt(0))

const register = async (current: PushSubscription) => Boolean(await api('push/subscribe', { subscription: current.toJSON() }))

watch(() => state.pushKey, async key => {
  if (!key || pushReady.value || !window.isSecureContext) return
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return
  try {
    registration = await navigator.serviceWorker.ready
    subscription = await registration.pushManager.getSubscription()
    pushReady.value = true
    if (subscription && Notification.permission === 'granted') pushActive.value = await register(subscription)
  } catch {
    // O botão mostra que as notificações não estão ativas.
  }
})

export async function togglePush() {
  if (!pushReady.value || !state.pushKey) return
  pushBusy.value = true
  try {
    if (pushActive.value && subscription) {
      await api('push/unsubscribe', { endpoint: subscription.endpoint })
      await subscription.unsubscribe()
      subscription = null
      pushActive.value = false
      note('Notificações desativadas.')
    } else if (Notification.permission === 'denied') {
      note('Autorize as notificações nos Ajustes do aparelho.')
    } else {
      // A assinatura deve ser solicitada diretamente pelo gesto, inclusive no iPhone.
      subscription ??= await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: decodeKey(state.pushKey) })
      pushActive.value = await register(subscription)
      note(pushActive.value ? 'Notificações ativadas.' : 'Não foi possível ativar as notificações.')
    }
  } catch {
    note('Não foi possível ativar as notificações. No iPhone, instale e abra o Elo pela tela inicial e confira a permissão.')
  } finally {
    pushBusy.value = false
  }
}
