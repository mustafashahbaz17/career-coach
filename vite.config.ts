import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { resolve } from 'node:path'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  build: {
    // the app, plus the walk-through-it landing page preview at /walk/
    rollupOptions: { input: { main: resolve(__dirname, 'index.html'), walk: resolve(__dirname, 'walk/index.html') } },
  },
})
