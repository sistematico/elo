import { ref } from 'vue'

interface InstallPrompt extends Event {
  prompt(): Promise<void>
  userChoice: Promise<unknown>
}

export const canInstall = ref(false)
export const guideOpen = ref(false)
let promptEvent: InstallPrompt | undefined

const installed = () => matchMedia('(display-mode: standalone)').matches || ('standalone' in navigator && navigator.standalone === true)

export function setupInstall() {
  if (navigator.userAgent.includes('EloNative') || !('serviceWorker' in navigator) || !window.isSecureContext) return
  // No desenvolvimento o Vite serve os arquivos e não há service worker.
  if (import.meta.env.PROD) navigator.serviceWorker.register('/sw.js').catch(() => console.warn('Cache offline indisponível.'))
  canInstall.value = !installed()
  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault()
    promptEvent = event as InstallPrompt
    canInstall.value = !installed()
  })
  window.addEventListener('appinstalled', () => {
    canInstall.value = false
    promptEvent = undefined
    guideOpen.value = false
  })
}

export async function install() {
  if (promptEvent) {
    const current = promptEvent
    promptEvent = undefined
    try {
      await current.prompt()
      await current.userChoice
      return
    } catch {
      // Sem confirmação do navegador, mostra as instruções.
    }
  }
  guideOpen.value = true
}
