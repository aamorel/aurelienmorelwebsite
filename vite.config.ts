import { defineConfig } from 'vitest/config'
import type { Connect } from 'vite'
import react from '@vitejs/plugin-react'

const pagePaths = ['/lab/packing', '/roue-libre']

const pageEntry: Connect.NextHandleFunction = (req, _res, next) => {
  const request = req as { url?: string }
  const path = request.url?.split('?')[0]
  if (path && pagePaths.includes(path)) {
    request.url = request.url?.replace(path, path + '/index.html')
  }
  next()
}

export default defineConfig({
  plugins: [
    react(),
    {
      name: 'page-entries',
      configureServer(server) {
        server.middlewares.use(pageEntry)
      },
      configurePreviewServer(server) {
        server.middlewares.use(pageEntry)
      },
    },
  ],
  build: {
    rollupOptions: {
      input: ['index.html', ...pagePaths.map((path) => path.slice(1) + '/index.html')],
    },
  },
  test: { environment: 'jsdom', include: ['src/**/*.test.{ts,tsx}'] },
})
