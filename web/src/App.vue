<script setup lang="ts">
import { computed, ref } from 'vue'
import AppIcon from './components/AppIcon.vue'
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
      <span id="self"><ContactAvatar :person="state.me" /></span><span id="me">{{ state.me.name }}</span><AppIcon name="more" />
    </button>
    <InstallButton v-else />
  </header>
  <div id="notice" role="status">{{ notice }}</div>
  <WelcomeView v-if="state.welcome" />
  <!-- Em telas largas, lista e conversa ficam lado a lado. Nas estreitas, o estilo mostra uma por vez. -->
  <div v-else-if="state.me" class="workspace">
    <ContactList />
    <ChatView v-if="contact" :key="contact.id" :contact="contact" />
    <div v-else class="no-chat empty"><AppIcon name="chat" /><p>Escolha uma pessoa para conversar.</p></div>
  </div>
  <SettingsDialog v-model="settings" />
  <InstallGuide />
  <CallDialog />
</template>
