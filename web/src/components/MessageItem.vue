<script setup lang="ts">
import type { EloEvent } from '../../../shared/types.ts'
import AppIcon from './AppIcon.vue'
import AudioPlayer from './AudioPlayer.vue'

const { message } = defineProps<{ message: EloEvent; mine: boolean }>()
defineEmits<{ options: []; enlarge: []; loaded: [] }>()

const date = new Date(message.time)
const stamp = date.toLocaleTimeString('pt-BR', { timeStyle: 'short' })
</script>

<template>
  <article :class="{ mine }">
    <AudioPlayer v-if="message.kind === 'audio'" :src="message.body" />
    <button v-else-if="message.kind === 'image'" class="photo-message" @click="$emit('enlarge')">
      <img :src="message.body" alt="Ampliar imagem" @load="$emit('loaded')">
    </button>
    <p v-else class="message-text">{{ message.body }}</p>
    <div class="message-meta">
      <time :datetime="date.toISOString()" :title="date.toLocaleString('pt-BR')">{{ stamp }}</time>
      <button class="message-menu" aria-label="Opções da mensagem" @click="$emit('options')"><AppIcon name="dots" /></button>
    </div>
  </article>
</template>
