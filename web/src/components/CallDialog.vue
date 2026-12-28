<script setup lang="ts">
import { ref, useTemplateRef, watch } from 'vue'
import { acceptCall, callView, endCall, localStream, remoteStream } from '../composables/call.ts'
import ModalDialog from './ModalDialog.vue'

const local = useTemplateRef('local')
const remote = useTemplateRef('remote')
/** O navegador recusou a reprodução automática: mostra os controles. */
const manual = ref(false)

watch(localStream, stream => { if (local.value) local.value.srcObject = stream ?? null }, { flush: 'post' })
watch(remoteStream, async stream => {
  const video = remote.value
  if (!video) return
  manual.value = false
  video.srcObject = stream ?? null
  if (!stream) return
  try {
    await video.play()
  } catch {
    if (remoteStream.value === stream) manual.value = true
  }
}, { flush: 'post' })
</script>

<template>
  <ModalDialog id="call" v-model="callView.open" aria-labelledby="caller" @cancel="endCall()">
    <h2 id="caller">{{ callView.title }}</h2>
    <video id="remote" ref="remote" autoplay playsinline :hidden="!callView.video && !manual" :controls="manual"></video>
    <video id="local" ref="local" autoplay playsinline muted :hidden="!callView.video"></video>
    <div class="call-actions">
      <button v-if="callView.canAccept" id="accept" @click="acceptCall">Atender</button>
      <button id="end" @click="endCall()">Desligar</button>
    </div>
  </ModalDialog>
</template>
