<script setup lang="ts">
import { onMounted, useTemplateRef, watch } from 'vue'

// O <dialog> nativo prende o foco, fecha com Esc e devolve o foco a quem abriu.
const open = defineModel<boolean>({ required: true })
const dialog = useTemplateRef('dialog')

function apply() {
  const element = dialog.value
  if (!element || element.open === open.value) return
  if (open.value) element.showModal()
  else element.close()
}
watch(open, apply, { flush: 'post' })
onMounted(apply)
</script>

<template>
  <dialog ref="dialog" @close="open = false"><slot /></dialog>
</template>
