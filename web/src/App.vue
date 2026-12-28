<script setup lang="ts">
import { computed, ref } from 'vue'
import CallDialog from './components/CallDialog.vue'
import ChatView from './components/ChatView.vue'
import ContactAvatar from './components/ContactAvatar.vue'
import ContactList from './components/ContactList.vue'
import InstallButton from './components/InstallButton.vue'
import InstallGuide from './components/InstallGuide.vue'
import SettingsDialog from './components/SettingsDialog.vue'
import WelcomeView from './components/WelcomeView.vue'
import { person, state } from './composables/elo.ts'
import { notice } from './composables/notice.ts'

const settings = ref(false)
const contact = computed(() => person(state.peer))
</script>

<template>
  <header>
    <img src="/icon.png" width="48" height="48" alt=""><span class="brand">Elo</span>
    <button v-if="state.me" id="account" aria-label="Minha conta" @click="settings = true">
      <span id="self"><ContactAvatar :person="state.me" /></span><span id="me">{{ state.me.name }}</span> ⋮
    </button>
    <InstallButton v-else />
  </header>
  <div id="notice" role="status">{{ notice }}</div>
  <WelcomeView v-if="state.welcome" />
  <template v-else-if="state.me">
    <ChatView v-if="contact" :key="contact.id" :contact="contact" />
    <ContactList v-else />
  </template>
  <SettingsDialog v-model="settings" />
  <InstallGuide />
  <CallDialog />
</template>
