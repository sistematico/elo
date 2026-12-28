<script setup lang="ts">
import { canInstall, install } from '../composables/install.ts'
import AppIcon from './AppIcon.vue'
</script>

<template>
  <button v-if="canInstall" id="install" @click="install"><AppIcon name="install" />Instalar Elo</button>
</template>
