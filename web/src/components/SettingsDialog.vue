<script setup lang="ts">
import { ref, useTemplateRef } from 'vue'
import { isDemo, state } from '../composables/elo.ts'
import { note } from '../composables/notice.ts'
import { pushActive, pushBusy, pushReady, togglePush } from '../composables/push.ts'
import { api } from '../lib/api.ts'
import { avatarPixels, IMAGE_ACCEPT } from '../lib/images.ts'
import InstallButton from './InstallButton.vue'
import ModalDialog from './ModalDialog.vue'

const open = defineModel<boolean>({ required: true })
const picker = useTemplateRef('picker')
const busy = ref(false)

async function savePhoto(file?: File) {
  busy.value = true
  try {
    if (await api('avatar', { body: file ? await avatarPixels(file) : null })) {
      open.value = false
      note(file ? 'Foto de perfil atualizada.' : 'Foto removida.')
    }
  } catch {
    alert('Não foi possível atualizar a foto. Confira a conexão e use JPG, PNG ou WebP de até 12 MB.')
  } finally {
    busy.value = false
  }
}
function chosen(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (file) savePhoto(file)
  input.value = ''
}
async function notifications() {
  await togglePush()
  open.value = false
}
async function deleteAccount() {
  if (!confirm('Excluir sua conta e todas as suas conversas para ambos os participantes? Esta ação é permanente.')) return
  try {
    if (await api('delete', {})) location.replace('/')
  } catch {
    note('Falha ao excluir a conta. Tente novamente.')
  }
}
</script>

<template>
  <ModalDialog id="settings" v-model="open" aria-labelledby="settings-title">
    <form method="dialog"><button aria-label="Fechar">×</button></form>
    <h2 id="settings-title">Minha conta</h2>
    <div v-if="!isDemo" id="profile">
      <p>Foto de perfil visível para seus contatos.</p>
      <input id="file" ref="picker" hidden type="file" :accept="IMAGE_ACCEPT" @change="chosen">
      <button id="choose" :disabled="busy" @click="picker?.click()">Escolher foto</button>
      <button v-if="state.me?.photoVersion" id="remove" :disabled="busy" @click="savePhoto()">Remover foto</button>
    </div>
    <button v-if="pushReady" id="notifications" :disabled="pushBusy" @click="notifications">{{ pushActive ? 'Desativar notificações' : 'Ativar notificações' }}</button>
    <div id="options"><InstallButton /></div>
    <a href="/admin">Área do administrador</a>
    <a href="/privacidade">Privacidade e suporte</a>
    <button v-if="!isDemo" id="delete" @click="deleteAccount">Excluir minha conta</button>
  </ModalDialog>
</template>
