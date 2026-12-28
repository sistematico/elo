<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, useTemplateRef, watch } from 'vue'
import type { Contact, EloEvent } from '../../../shared/types.ts'
import { startCall } from '../composables/call.ts'
import { closeChat, contactOf, drafts, isDemo, messages, removeMessage, send, state } from '../composables/elo.ts'
import { note } from '../composables/notice.ts'
import { recorded, recording, startRecording, stopRecording } from '../composables/recorder.ts'
import { api } from '../lib/api.ts'
import { IMAGE_ACCEPT, messageJpeg } from '../lib/images.ts'
import AppIcon from './AppIcon.vue'
import CloseButton from './CloseButton.vue'
import ContactAvatar from './ContactAvatar.vue'
import MessageItem from './MessageItem.vue'
import ModalDialog from './ModalDialog.vue'

// Uma instância por conversa: App.vue usa o contato como key.
const props = defineProps<{ contact: Contact }>()
const id = props.contact.id
const FACES = ['😊', '❤️', '👍', '🙏', '😂', '😘', '🥰', '👏', '😢', '🌷']
const MAX_TEXT = 2000

const title = useTemplateRef('title')
const history = useTemplateRef('history')
const input = useTemplateRef('input')
const faces = useTemplateRef('faces')
const picker = useTemplateRef('picker')

const conversation = computed(() => messages.value.filter(m => contactOf(m) === id))
/** Mensagens com o dia que as antecede e a indicação de sequência da mesma pessoa. */
const timeline = computed(() => conversation.value.map((message, i, list) => {
  const before = list[i - 1]
  const day = new Date(message.time).toDateString()
  const newDay = !before || new Date(before.time).toDateString() !== day
  return { message, day: newDay ? dayLabel(message.time) : '', follows: !newDay && before.sender === message.sender }
}))
function dayLabel(time: number) {
  const date = new Date(time), today = new Date(), yesterday = new Date()
  yesterday.setDate(today.getDate() - 1)
  if (date.toDateString() === today.toDateString()) return 'Hoje'
  if (date.toDateString() === yesterday.toDateString()) return 'Ontem'
  const year = date.getFullYear() === today.getFullYear() ? {} : { year: 'numeric' } as const
  return date.toLocaleDateString('pt-BR', { day: 'numeric', month: 'long', ...year })
}
const clock = computed(() => `${Math.floor(recorded.value / 60)}:${String(recorded.value % 60).padStart(2, '0')}`)
const lastId = computed(() => conversation.value.at(-1)?.id ?? 0)
const toBottom = () => history.value?.scrollTo({ top: history.value.scrollHeight })
watch(lastId, (now, before) => { if (now > before) toBottom() }, { flush: 'post' })
onMounted(() => {
  toBottom()
  title.value?.focus()
})
onBeforeUnmount(() => stopRecording(false))

// Texto e carinhas
const text = ref(drafts.get(id) ?? '')
const typing = computed(() => text.value.trim() !== '')
const sending = ref(false)
const facesOpen = ref(false)
watch(text, value => drafts.set(id, value), { flush: 'sync' })

async function submit() {
  const body = text.value
  if (!body.trim() || sending.value) return
  sending.value = true
  // O rascunho pode mudar, ou a conversa fechar, enquanto o envio termina.
  if (await send(id, 'text', body) && drafts.get(id) === body) {
    text.value = ''
    drafts.delete(id)
    input.value?.focus()
  }
  sending.value = false
}
async function toggleFaces() {
  facesOpen.value = !facesOpen.value
  await nextTick()
  if (facesOpen.value) faces.value?.querySelector('button')?.focus()
}
function addFace(face: string) {
  if (text.value.length + face.length <= MAX_TEXT) text.value += face
  facesOpen.value = false
  input.value?.focus()
}

// Imagens
const preview = ref('')
const previewOpen = ref(false)
const attaching = ref(false)
async function attach(event: Event) {
  const field = event.target as HTMLInputElement
  const file = field.files?.[0]
  field.value = ''
  if (!file) return
  attaching.value = true
  try {
    preview.value = await messageJpeg(file)
    previewOpen.value = true
  } catch {
    note('Escolha uma imagem JPG, PNG ou WebP de até 20 MB.')
  } finally {
    attaching.value = false
  }
}
function sendImage() {
  send(id, 'image', preview.value)
  previewOpen.value = false
}

// Opções de uma mensagem e imagem ampliada
const selected = shallowRef<EloEvent>()
const optionsOpen = ref(false)
const enlarged = shallowRef<EloEvent>()
const pictureOpen = ref(false)
function options(message: EloEvent) {
  selected.value = message
  optionsOpen.value = true
}
function enlarge(message: EloEvent) {
  enlarged.value = message
  pictureOpen.value = true
}
async function remove(action: 'self' | 'both') {
  optionsOpen.value = false
  if (!selected.value) return
  await removeMessage(selected.value, action)
  history.value?.focus()
}
// A outra pessoa pode apagar a mensagem enquanto ela está aberta aqui.
watch(conversation, list => {
  if (selected.value && !list.includes(selected.value)) optionsOpen.value = false
  if (enlarged.value && !list.includes(enlarged.value)) pictureOpen.value = false
})

const contactOptions = ref(false)
async function block() {
  if (!confirm('Bloquear este contato? Vocês deixarão de se ver. Para voltar a conversar será necessário um novo convite.')) return
  try {
    if (await api('block', { to: id })) location.reload()
  } catch {
    note('Falha ao bloquear. Tente novamente.')
  }
}
</script>

<template>
  <section id="chat">
    <div class="chat-heading">
      <button id="back" aria-label="Voltar para conversas" @click="closeChat"><AppIcon name="back" /></button>
      <div id="identity">
        <span id="portrait"><ContactAvatar :person="contact" logo /></span>
        <div>
          <h1 id="name" ref="title" tabindex="-1">{{ contact.name }}</h1>
          <small id="presence" :class="{ online: contact.online }">{{ contact.online ? 'Online' : 'Offline' }}</small>
        </div>
      </div>
      <div class="chat-actions">
        <button id="phone" title="Ligar" aria-label="Ligar" @click="startCall(id, false)"><AppIcon name="phone" /></button>
        <button id="camera" title="Vídeo" aria-label="Vídeo" @click="startCall(id, true)"><AppIcon name="camera" /></button>
        <button v-if="!isDemo" id="more" aria-label="Opções da conversa" @click="contactOptions = true"><AppIcon name="more" /></button>
      </div>
    </div>

    <div id="history" ref="history" role="log" aria-label="Histórico da conversa" tabindex="0">
      <div v-if="!conversation.length" class="empty">
        <AppIcon name="chat" />
        <p>Envie a primeira mensagem para {{ contact.name }}.</p>
      </div>
      <template v-for="{ message: m, day, follows } in timeline" :key="m.id">
        <p v-if="day" class="day"><span>{{ day }}</span></p>
        <MessageItem
          :class="{ follows }" :message="m" :mine="m.sender === state.me?.id"
          @options="options(m)" @enlarge="enlarge(m)" @loaded="m.id === lastId && toBottom()"
        />
      </template>
    </div>

    <div v-show="facesOpen" id="faces" ref="faces">
      <button v-for="face in FACES" :key="face" @click="addFace(face)">{{ face }}</button>
    </div>
    <div class="writer" :class="{ recording }">
      <form id="compose" :hidden="recording" @submit.prevent="submit">
        <button id="emoji" type="button" aria-label="Carinhas" aria-controls="faces" :aria-expanded="facesOpen" @click="toggleFaces"><AppIcon name="smile" /></button>
        <button id="attach" type="button" aria-label="Enviar imagem" :disabled="attaching" @click="picker?.click()"><AppIcon name="image" /></button>
        <input id="image-file" ref="picker" type="file" hidden :accept="IMAGE_ACCEPT" @change="attach">
        <input id="msg" ref="input" v-model="text" aria-label="Mensagem" placeholder="Mensagem" :maxlength="MAX_TEXT">
        <button id="send" aria-label="Enviar" :hidden="!typing" :disabled="sending"><AppIcon name="send" /></button>
      </form>
      <div class="record-actions">
        <template v-if="recording">
          <span class="recording-time"><span class="visually-hidden">Gravando </span>{{ clock }}</span>
          <button id="cancel" class="secondary" @click="stopRecording(false)"><AppIcon name="trash" />Cancelar</button>
        </template>
        <button id="record" :hidden="typing && !recording" @click="recording ? stopRecording(true) : startRecording(id)">
          <AppIcon :name="recording ? 'send' : 'microphone'" /><span>{{ recording ? 'Enviar áudio' : 'Gravar áudio' }}</span>
        </button>
      </div>
    </div>

    <ModalDialog id="contact-options" v-model="contactOptions" aria-label="Opções da conversa">
      <CloseButton />
      <h2>{{ contact.name }}</h2>
      <button id="block" class="danger" @click="block"><AppIcon name="block" />Bloquear contato</button>
      <p>Para denunciar abuso, procure o administrador da família.</p>
    </ModalDialog>
    <ModalDialog id="message-options" v-model="optionsOpen" aria-label="Apagar mensagem">
      <h2>Apagar mensagem?</h2>
      <button id="only-me" @click="remove('self')">Apagar para mim</button>
      <button v-if="selected?.sender === state.me?.id" id="both" class="danger" @click="remove('both')">Apagar para ambos</button>
      <form method="dialog"><button class="secondary">Cancelar</button></form>
    </ModalDialog>
    <ModalDialog id="preview" v-model="previewOpen" aria-labelledby="preview-name">
      <h2 id="preview-name">Enviar para {{ contact.name }}?</h2>
      <img v-if="previewOpen" id="preview-image" :src="preview" alt="Prévia da imagem">
      <form method="dialog" class="pair"><button class="secondary">Cancelar</button><button id="confirm-image" type="button" @click="sendImage"><AppIcon name="send" />Enviar</button></form>
    </ModalDialog>
    <ModalDialog id="picture" v-model="pictureOpen" aria-label="Imagem da conversa">
      <CloseButton />
      <img v-if="pictureOpen" :src="enlarged?.body" alt="Imagem da conversa">
    </ModalDialog>
  </section>
</template>
