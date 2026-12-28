import { createApp } from 'vue'
import App from './App.vue'
import { receiveSignal } from './composables/call.ts'
import { invitation, startSync } from './composables/elo.ts'
import { setupInstall } from './composables/install.ts'

if (location.hash) {
  invitation.value = location.hash.slice(1)
  // O convite não deve ficar no endereço nem no histórico.
  history.replaceState(null, '', '/')
}
createApp(App).mount('main')
setupInstall()
startSync(receiveSignal)
