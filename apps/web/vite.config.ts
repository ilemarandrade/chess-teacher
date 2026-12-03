/// <reference types="vitest/config" />
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { resolve } from 'node:path'
import { defineConfig } from 'vite'

// In dev the web app talks to the API through this proxy (no CORS needed locally).
export default defineConfig({
  plugins: [react(), tailwindcss()],
  // live.html is the Gemini Live experiment page, built next to the real app.
  build: { rollupOptions: { input: { main: resolve(__dirname, 'index.html'), live: resolve(__dirname, 'live.html') } } },
  server: { proxy: { '/api': 'http://localhost:3001' } },
  test: { environment: 'jsdom', globals: true, setupFiles: ['./src/test-setup.ts'] },
})
