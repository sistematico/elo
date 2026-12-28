<script setup lang="ts">
import { ref, useTemplateRef, watch } from 'vue'
import { acceptCall, callView, endCall, localStream, remoteStream } from '../composables/call.ts'
import AppIcon from './AppIcon.vue'
import ContactAvatar from './ContactAvatar.vue'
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
    <div class="caller" :class="{ compact: callView.video && callView.connected }">
      <ContactAvatar v-if="callView.person" :person="callView.person" />
      <h2 id="caller">{{ callView.person?.name }} <small>{{ callView.status }}</small></h2>
    </div>
    <video id="remote" ref="remote" autoplay playsinline :hidden="!callView.video && !manual" :controls="manual"></video>
    <video id="local" ref="local" autoplay playsinline muted :hidden="!callView.video"></video>
    <div class="call-actions">
      <button v-if="callView.canAccept" id="accept" @click="acceptCall"><AppIcon :name="callView.video ? 'camera' : 'phone'" />Atender</button>
      <button id="end" @click="endCall()"><AppIcon name="hangup" />{{ callView.canAccept ? 'Recusar' : 'Desligar' }}</button>
    </div>
  </ModalDialog>
</template>
