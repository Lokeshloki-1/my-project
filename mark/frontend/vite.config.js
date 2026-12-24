import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// In development the backend is reached through this proxy, so there is one origin.
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: { proxy: { '/api': { target: process.env.BACKEND_URL || 'http://localhost:8000', ws: true } } },
})
