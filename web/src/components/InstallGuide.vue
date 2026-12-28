<script setup lang="ts">
import { guideOpen } from '../composables/install.ts'
import ModalDialog from './ModalDialog.vue'
</script>

<template>
  <ModalDialog id="guide" v-model="guideOpen" aria-labelledby="guide-title">
    <h2 id="guide-title">Instalar o Elo</h2>
    <p class="step"><strong>iPhone e iPad</strong><br>No Safari, toque em Compartilhar e depois em Adicionar à Tela de Início. Se aparecer, ative Abrir como App.</p>
    <p class="step"><strong>Android</strong><br>No Chrome, toque no menu ⋮ e escolha Adicionar à tela inicial ou Instalar aplicativo.</p>
    <p class="step"><strong>Computador</strong><br>No Chrome ou Edge, procure o ícone de instalação na barra de endereço ou a opção de instalar no menu. No Safari do Mac, use Arquivo → Adicionar ao Dock.</p>
    <p>Abra o Elo pelo novo ícone antes de usar seu convite.</p>
    <form method="dialog"><button>Entendi</button></form>
  </ModalDialog>
</template>
