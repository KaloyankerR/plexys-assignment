import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

// Dev server config. The key part is the proxy: it mirrors what the production
// Nginx reverse-proxy does, so the browser only ever talks to its OWN origin
// (localhost:5173) and we never hit CORS in development.
//   - /api  -> Corteza REST API
//   - /auth -> Corteza auth service (login UI + OAuth2 token endpoint)
// Corteza runs on host port 80 (see docker-compose.yml at repo root).
export default defineConfig({
  plugins: [vue()],
  server: {
    port: 5173,          // must match the registered redirect_uri (http://localhost:5173/callback)
    strictPort: true,    // fail loudly if 5173 is taken rather than silently moving to 5174 (which would break auth)
    proxy: {
      '/api':  { target: 'http://localhost', changeOrigin: true },
      '/auth': { target: 'http://localhost', changeOrigin: true },
    },
  },
})
