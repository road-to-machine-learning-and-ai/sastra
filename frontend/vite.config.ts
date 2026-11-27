import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// `npm run dev` / `npm run preview`: forward API calls to the backend so the app
// always uses relative URLs, exactly like behind nginx in Docker.
const API_TARGET = process.env.API_PROXY_TARGET || 'http://127.0.0.1:8001'
const apiProxy = {
  '/api': { target: API_TARGET, changeOrigin: true },
  '/health': { target: API_TARGET, changeOrigin: true },
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    host: '0.0.0.0',
    port: 5173,
    proxy: apiProxy,
  },
  preview: { proxy: apiProxy },
})
