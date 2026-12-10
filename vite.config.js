import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Static build: no server, no secrets in the bundle. Data ships as encrypted
// bundles under /secure and is decrypted in the browser after sign-in.
export default defineConfig({
  base: './',
  plugins: [react()],
  build: {
    outDir: 'dist',
    sourcemap: false,
    chunkSizeWarningLimit: 1600,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules')) {
            if (id.includes('lucide-react')) return 'icons'
            if (id.includes('react-router')) return 'router'
            return 'vendor'
          }
          return undefined
        },
      },
    },
  },
})
