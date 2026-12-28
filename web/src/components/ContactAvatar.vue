<script setup lang="ts">
import { computed, shallowRef, useTemplateRef, watch } from 'vue'
import { photoOf } from '../composables/photos.ts'

const props = defineProps<{
  person: { id: number; name: string; photoVersion: number }
  /** Mostra o símbolo do Elo, em vez da inicial, para quem não tem foto. */
  logo?: boolean
}>()
const image = shallowRef<ImageData>()
const canvas = useTemplateRef('canvas')
const initial = computed(() => Array.from(props.person.name.trim())[0]?.toLocaleUpperCase('pt-BR') ?? '?')

watch(() => [props.person.id, props.person.photoVersion] as const, async ([id, version], _, onCleanup) => {
  let stale = false
  onCleanup(() => { stale = true })
  const loaded = version ? await photoOf(id, version) : undefined
  if (!stale) image.value = loaded
}, { immediate: true })
watch([image, canvas], () => {
  if (image.value) canvas.value?.getContext('2d')?.putImageData(image.value, 0, 0)
}, { flush: 'post' })
</script>

<template>
  <span class="contact-avatar" aria-hidden="true">
    <canvas v-if="image" ref="canvas" width="96" height="96"></canvas>
    <img v-else-if="logo" src="/icon.png" alt="">
    <template v-else>{{ initial }}</template>
  </span>
</template>
