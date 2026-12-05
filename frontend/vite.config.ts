import { fileURLToPath, URL } from 'node:url'
import process from 'node:process'
import { defineConfig, loadEnv, type ProxyOptions } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_')
  const target = env.VITE_API_TARGET || 'http://127.0.0.1:5242'
  const httpProxy: ProxyOptions = {
    target,
    changeOrigin: true,
    configure(proxy) {
      proxy.on('error', (error, _request, response) => {
        const code = (error as NodeJS.ErrnoException).code ?? ''
        if ('writeHead' in response && !response.headersSent &&
          ['ECONNREFUSED', 'ENOTFOUND', 'EHOSTUNREACH', 'ENETUNREACH'].includes(code)) {
          response.writeHead(503, { 'Content-Type': 'application/json', 'X-BOOM-API-Unreachable': '1' })
          response.end(JSON.stringify({ message: 'The configured API target is unreachable.' }))
        }
      })
    },
  }
  const proxy = {
    '/api': httpProxy,
    '/Parts': httpProxy,
    '/ws': { target, changeOrigin: true, ws: true },
  }

  return {
    plugins: [react(), tailwindcss()],
    resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
    server: { proxy },
    preview: { proxy },
  }
})
