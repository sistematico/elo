<script setup lang="ts">
const paths = {
  install: 'M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5',
  enter: 'M4 12h16m-7-7 7 7-7 7',
  person: 'M12 3a4 4 0 1 0 0 8 4 4 0 1 0 0-8M4 21a8 8 0 0 1 16 0',
  shield: 'M12 2l9 4v5q0 7-9 11-9-4-9-11V6zM8 12l3 3 5-6',
  back: 'M20 12H4m8-8-8 8 8 8',
  phone: 'M4 3h5l2 5-3 2q2 4 6 6l2-3 5 2v5q-1 2-5 1Q5 18 3 7q-1-3 1-4Z',
  camera: 'M3 5h12v14H3zM15 10l6-4v12l-6-4',
  smile: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M8 14q4 5 8 0M9 9v1m6-1v1',
  image: 'M7 3h10a4 4 0 0 1 4 4v10a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V7a4 4 0 0 1 4-4ZM11 9a2 2 0 1 1-4 0 2 2 0 1 1 4 0M4 18l5-5 3 3 4-5 5 6',
  send: 'M3 3l19 9-19 9 3-9zM6 12h16',
  microphone: 'M9 6a3 3 0 0 1 6 0v5a3 3 0 0 1-6 0zM5 11a7 7 0 0 0 14 0M12 18v4',
}
defineProps<{ name: keyof typeof paths }>()
</script>

<template>
  <svg class="icon" aria-hidden="true" viewBox="0 0 24 24"><path :d="paths[name]" /></svg>
</template>
