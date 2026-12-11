import { defineConfig } from 'vite'
import { resolve } from 'node:path'

// Two pages: the walk (/) and the plain printable résumé (/resume), so /resume works on static hosting.
export default defineConfig({
  build: {
    rollupOptions: {
      input: { main: resolve(__dirname, 'index.html'), resume: resolve(__dirname, 'resume/index.html') },
    },
  },
})
