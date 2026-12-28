<script setup lang="ts">
import { computed, onBeforeUnmount, ref, useTemplateRef } from 'vue'
import { note } from '../composables/notice.ts'
import AppIcon from './AppIcon.vue'

defineProps<{ src: string }>()
const audio = useTemplateRef('audio')
const duration = ref(0)
const position = ref(0)
const paused = ref(true)
const clock = computed(() => {
  const seconds = Math.floor(position.value || duration.value)
  return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0')
})

function refresh() {
  const element = audio.value
  if (!element) return
  // Gravações do navegador podem começar com duração infinita.
  duration.value = Number.isFinite(element.duration) ? element.duration : 0
  position.value = element.currentTime
  paused.value = element.paused
}
async function toggle() {
  const element = audio.value
  if (!element) return
  if (!element.paused) return element.pause()
  for (const other of document.querySelectorAll('audio')) if (other !== element) other.pause()
  try {
    await element.play()
  } catch {
    note('Não foi possível reproduzir este áudio.')
  }
}
function seek(event: Event) {
  if (audio.value) audio.value.currentTime = Number((event.target as HTMLInputElement).value)
}
onBeforeUnmount(() => audio.value?.pause())
</script>

<template>
  <div class="player">
    <audio ref="audio" preload="metadata" :src="src" @play="refresh" @pause="refresh" @timeupdate="refresh" @durationchange="refresh"></audio>
    <button :aria-label="paused ? 'Reproduzir áudio' : 'Pausar áudio'" @click="toggle"><AppIcon :name="paused ? 'play' : 'pause'" /></button>
    <input type="range" min="0" step="0.1" :max="duration" :value="position" :style="{ '--played': duration ? position / duration * 100 + '%' : '0%' }" :disabled="!duration" aria-label="Posição do áudio" @input="seek">
    <span>{{ clock }}</span>
  </div>
</template>
