<script setup lang="ts">
import { computed, onBeforeUpdate, onMounted, onUpdated, ref, useTemplateRef } from 'vue'
import type { Contact } from '../../../shared/types.ts'
import { isDemo, latest, openChat, state } from '../composables/elo.ts'
import ContactAvatar from './ContactAvatar.vue'
import InviteDialog from './InviteDialog.vue'

const inviting = ref(false)
const list = useTemplateRef('list')
const title = useTemplateRef('title')

const contacts = computed(() => state.people
  .map(p => ({ ...p, last: latest.value.get(p.id) }))
  .sort((a, b) => (b.last?.id ?? 0) - (a.last?.id ?? 0)))

function status(p: Contact & { last?: ReturnType<typeof latest.value.get> }) {
  if (p.unread) return p.unread === 1 ? 'Nova mensagem' : p.unread + ' novas mensagens'
  if (!p.last) return p.online ? 'Online' : 'Offline'
  const body = p.last.kind === 'audio' ? 'Áudio' : p.last.kind === 'image' ? 'Imagem' : p.last.body
  return (p.last.sender === state.me?.id ? 'Você: ' : '') + body
}
const time = (value: number) => new Date(value).toLocaleTimeString('pt-BR', { timeStyle: 'short' })

function focusContact(id: string | number) {
  const button = list.value?.querySelector<HTMLElement>(`[data-contact="${id}"]`)
  ;(button ?? title.value)?.focus()
}
// Ao voltar da conversa e ao reordenar a lista, quem usa teclado continua no mesmo contato.
onMounted(() => { if (state.previousPeer) focusContact(state.previousPeer) })
let focused: string | undefined
onBeforeUpdate(() => { focused = (document.activeElement as HTMLElement | null)?.dataset.contact })
onUpdated(() => { if (focused && (document.activeElement as HTMLElement | null)?.dataset.contact !== focused) focusContact(focused) })
</script>

<template>
  <section id="family">
    <div class="family-title">
      <h1 ref="title" tabindex="-1">Conversas</h1>
      <button v-if="!isDemo" id="invite" @click="inviting = true">＋ Convidar</button>
    </div>
    <div id="list" ref="list">
      <p v-if="!contacts.length" class="empty-contacts">Quando outra pessoa entrar, ela aparecerá aqui.</p>
      <button v-for="p in contacts" :key="p.id" class="contact" :data-contact="p.id" @click="openChat(p.id)">
        <ContactAvatar :person="p" />
        <span>{{ p.name }} <small :class="p.unread ? 'unread' : p.online ? 'online' : 'offline'">{{ status(p) }}</small></span>
        <time v-if="p.last">{{ time(p.last.time) }}</time>
      </button>
    </div>
    <InviteDialog v-model="inviting" />
  </section>
</template>
