/* global process */
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// In dev, /api and /uploads are proxied to the Spring Boot backend so the session cookie is same-origin.
const backend = process.env.VITE_DEV_BACKEND || 'http://localhost:8080'

export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/api': backend,
      '/uploads': backend,
    },
  },
})
