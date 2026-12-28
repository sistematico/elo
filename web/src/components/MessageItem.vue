<script setup lang="ts">
import type { EloEvent } from '../../../shared/types.ts'
import AudioPlayer from './AudioPlayer.vue'

const { message } = defineProps<{ message: EloEvent; mine: boolean }>()
defineEmits<{ options: []; enlarge: []; loaded: [] }>()

const date = new Date(message.time)
const today = date.toDateString() === new Date().toDateString()
const stamp = date.toLocaleString('pt-BR', {
  ...(today ? {} : { day: '2-digit', month: '2-digit' }), hour: '2-digit', minute: '2-digit',
})
</script>

<template>
  <article :class="{ mine }">
    <AudioPlayer v-if="message.kind === 'audio'" :src="message.body" />
    <button v-else-if="message.kind === 'image'" class="photo-message" @click="$emit('enlarge')">
      <img :src="message.body" alt="Ampliar imagem" @load="$emit('loaded')">
    </button>
    <template v-else>{{ message.body }}</template>
    <div class="message-meta">
      <time :datetime="date.toISOString()" :title="date.toLocaleString('pt-BR')">{{ stamp }}</time>
      <button class="message-menu" aria-label="Opções da mensagem" @click="$emit('options')">⋯</button>
    </div>
  </article>
</template>
