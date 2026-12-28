import { resolve } from 'node:path'
import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vite'

const page = (name: string) => resolve(import.meta.dirname, 'web', name)
const server = `http://127.0.0.1:${process.env.PORT ?? 3000}`

export default defineConfig({
  root: 'web',
  appType: 'mpa',
  plugins: [vue()],
  define: { __VUE_OPTIONS_API__: false },
  build: {
    outDir: '../dist',
    emptyOutDir: true,
    // O aplicativo iOS aceita o sistema 16.0, abaixo do padrão do Vite.
    target: ['es2022', 'safari16'],
    // A CSP só permite imagens data: e nada de fontes ou scripts embutidos.
    assetsInlineLimit: 0,
    rolldownOptions: {
      input: [page('index.html'), page('admin.html'), page('privacidade.html')],
    },
  },
  server: {
    host: '127.0.0.1',
    proxy: {
      // A API usa POST nos mesmos caminhos das páginas. GET continua com o Vite.
      '^/(admin|login|sync|send|read|remove|photo|avatar|block|invite|delete|push/(un)?subscribe)$': {
        target: server,
        bypass: req => req.method === 'POST' ? undefined : req.url,
      },
    },
  },
})
