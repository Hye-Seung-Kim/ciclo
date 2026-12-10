import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// The Ask API (watsonx.ai) runs in server/ on :8787; the dev server proxies /api to it.
export default defineConfig({
  plugins: [react()],
  server: { port: 5180, proxy: { '/api': 'http://localhost:8787' } },
  // MapLibre 6 loads its worker relative to its own module; pre-bundling breaks that path.
  optimizeDeps: { exclude: ['maplibre-gl'] },
})
