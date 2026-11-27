import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'PORT')
  // scripts/dev.mjs memilih port backend bebas lalu meneruskannya lewat env ini,
  // supaya proxy tetap benar walau port 5000 sedang dipakai.
  const backendPort = process.env.DEV_BACKEND_PORT || process.env.PORT || env.PORT || 5000

  return {
    base: './',
    plugins: [
      react(),
      tailwindcss(),
    ],
    server: {
      proxy: {
        '/api': {
          target: `http://localhost:${backendPort}`,
          changeOrigin: true,
        }
      }
    }
  }
})
