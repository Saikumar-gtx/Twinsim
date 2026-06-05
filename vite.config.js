import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Proxies /groq/* → https://api.groq.com during local dev to avoid CORS.
// For production, deploy api/proxy.js on Vercel and set VITE_API_BASE=/api/proxy

export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/groq': {
        target: 'https://api.groq.com',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/groq/, ''),
      }
    }
  }
})
