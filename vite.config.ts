import { defineConfig } from 'vitest/config'
import type { Connect } from 'vite'
import react from '@vitejs/plugin-react'

const packingEntry: Connect.NextHandleFunction = (req, _res, next) => {
  const request = req as { url?: string }
  if (request.url?.split('?')[0] === '/lab/packing') {
    request.url = request.url.replace('/lab/packing', '/lab/packing/index.html')
  }
  next()
}

export default defineConfig({
  plugins: [
    react(),
    {
      name: 'packing-entry',
      configureServer(server) {
        server.middlewares.use(packingEntry)
      },
      configurePreviewServer(server) {
        server.middlewares.use(packingEntry)
      },
    },
  ],
  build: { rollupOptions: { input: ['index.html', 'lab/packing/index.html'] } },
  test: { environment: 'jsdom', include: ['src/**/*.test.{ts,tsx}'] },
})
