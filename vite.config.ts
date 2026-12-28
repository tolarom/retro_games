import { fileURLToPath, URL } from 'node:url'

import { defineConfig } from 'vite'
import { roomApi } from './server/rooms.ts'
import vue from '@vitejs/plugin-vue'
import vueDevTools from 'vite-plugin-vue-devtools'

// https://vite.dev/config/
export default defineConfig({
  server: { host: true },
  preview: { host: true },
  plugins: [
    {
      name: 'tic-tac-toe-rooms',
      configureServer(server) {
        server.middlewares.use(roomApi)
      },
      configurePreviewServer(server) {
        server.middlewares.use(roomApi)
      },
    },
    vue(),
    vueDevTools(),
  ],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
})


