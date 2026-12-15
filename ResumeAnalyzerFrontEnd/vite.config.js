import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    // Local dev: relative /v1 calls are proxied to the Spring Boot backend.
    proxy: {
      '/v1': 'http://localhost:8080',
    },
  },
})
