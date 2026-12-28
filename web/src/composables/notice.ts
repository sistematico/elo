import { readonly, ref } from 'vue'

const RECONNECTING = 'Reconectando… Confira a rede. As conversas precisam do servidor do Elo.'
const text = ref('')
let timer: ReturnType<typeof setTimeout> | undefined

export const notice = readonly(text)

export function note(message: string) {
  clearTimeout(timer)
  text.value = message
  timer = setTimeout(() => { text.value = '' }, 5000)
}

/** O aviso de reconexão permanece até o servidor responder. */
export function setConnected(connected: boolean) {
  if (!connected) {
    clearTimeout(timer)
    text.value = RECONNECTING
  } else if (text.value === RECONNECTING) text.value = ''
}
