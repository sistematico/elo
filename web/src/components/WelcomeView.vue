<script setup lang="ts">
import { invitation } from '../composables/elo.ts'
import { note } from '../composables/notice.ts'
import { api } from '../lib/api.ts'
import { inviteCode } from '../lib/links.ts'
import AppIcon from './AppIcon.vue'
import WelcomeArt from './WelcomeArt.vue'

async function login() {
  try {
    if (await api('login', { code: inviteCode(invitation.value) })) location.replace('/')
    else note('Este convite é inválido, já foi usado ou venceu. Peça outro à sua família.')
  } catch {
    note('Não foi possível entrar.')
  }
}
</script>

<template>
  <section id="welcome">
    <div class="welcome-card">
      <WelcomeArt />
      <div class="welcome-content">
        <h1>Sua família, <em>mais perto.</em></h1>
        <p>Abra o link que recebeu da sua família ou cole o convite aqui.</p>
        <form id="login" @submit.prevent="login">
          <label for="code">Convite</label>
          <input id="code" v-model="invitation" placeholder="Cole seu convite" autocomplete="off" autocapitalize="none" spellcheck="false" required>
          <button>Entrar<AppIcon name="enter" /></button>
        </form>
      </div>
    </div>
    <footer class="page-links">
      <a href="/admin"><AppIcon name="person" />Área do administrador</a>
      <a href="/privacidade"><AppIcon name="shield" />Privacidade e suporte</a>
    </footer>
  </section>
</template>
