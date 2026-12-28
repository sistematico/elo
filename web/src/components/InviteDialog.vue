<script setup lang="ts">
import { nextTick, ref, useTemplateRef, watch } from 'vue'
import { state } from '../composables/elo.ts'
import { api } from '../lib/api.ts'
import { inviteLink, localOnly } from '../lib/links.ts'
import AppIcon from './AppIcon.vue'
import CloseButton from './CloseButton.vue'
import ModalDialog from './ModalDialog.vue'

const open = defineModel<boolean>({ required: true })
const name = ref('')
const link = ref('')
const status = ref('')
const busy = ref(false)
const linkInput = useTemplateRef('linkInput')
const copyButton = useTemplateRef('copyButton')
const canShare = 'share' in navigator

watch(open, value => { if (value) name.value = link.value = status.value = '' })

async function generate() {
  name.value = name.value.trim()
  if (!name.value) return status.value = 'Informe o nome da pessoa.'
  busy.value = true
  try {
    const result = await api('invite', { name: name.value })
    if (!result) return
    link.value = inviteLink(result.invite)
    status.value = localOnly() ? 'Este endereço só funciona neste computador. Em outro aparelho, cole o convite no Elo da família.' : ''
    await nextTick()
    copyButton.value?.focus()
  } catch {
    status.value = 'Não foi possível gerar o convite. Tente novamente.'
  } finally {
    busy.value = false
  }
}
async function copy() {
  try {
    await navigator.clipboard.writeText(link.value)
    status.value = 'Link copiado.'
  } catch {
    linkInput.value?.select()
    status.value = 'Copie o link selecionado.'
  }
}
async function share() {
  try {
    await navigator.share({ title: 'Convite para o Elo', url: link.value })
  } catch (error) {
    if ((error as Error).name !== 'AbortError') status.value = 'Use Copiar link para enviar o convite.'
  }
}
</script>

<template>
  <ModalDialog id="invitation" v-model="open" aria-labelledby="invite-title">
    <CloseButton />
    <h2 id="invite-title">Convidar para a família</h2>
    <p id="family-name">Família {{ state.me?.family }}</p>
    <form v-if="!link" id="generate" @submit.prevent="generate">
      <label>Nome da pessoa<input id="guest" v-model="name" maxlength="40" required autocomplete="off"></label>
      <button :disabled="busy">Gerar convite</button>
    </form>
    <div v-else id="generated">
      <p>Envie este link só para <strong id="guest-name">{{ name }}</strong>. Ele vale por 15 minutos e funciona uma vez.</p>
      <input id="invite-link" ref="linkInput" readonly :value="link" aria-label="Link do convite">
      <button v-if="canShare" id="share" @click="share"><AppIcon name="share" />Compartilhar</button>
      <button id="copy-link" ref="copyButton" :class="{ secondary: canShare }" @click="copy"><AppIcon name="copy" />Copiar link</button>
    </div>
    <p id="invite-status" role="status">{{ status }}</p>
  </ModalDialog>
</template>
