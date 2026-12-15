import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  // relative asset paths, so the build also works when hosted under a sub-path
  base: './',
  server: { port: 5174 },
})
