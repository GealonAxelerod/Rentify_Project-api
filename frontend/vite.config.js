import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react()],
  server: {
    host: '0.0.0.0',
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:5285',
        changeOrigin: true,
        secure: false,
      },
      // Listing image uploads are stored on the backend's web root
      // (wwwroot/uploads/listings/...) and served by it — forward the
      // absolute /uploads paths so the dev storefront can render them.
      '/uploads': {
        target: 'http://localhost:5285',
        changeOrigin: true,
        secure: false,
      },
    },
  },
  preview: {
    host: '0.0.0.0',
    port: 5173,
    strictPort: true,
    proxy: {
      '/api': {
        target: 'http://localhost:5285',
        changeOrigin: true,
        secure: false,
      },
      '/uploads': {
        target: 'http://localhost:5285',
        changeOrigin: true,
        secure: false,
      },
    },
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          // Node modules → vendor chunk
          if (id.includes('node_modules')) {
            if (id.includes('react') || id.includes('react-dom') || id.includes('react-router')) {
              return 'vendor.react'
            }
            return 'vendor.libs'
          }
          // App entry points → route-specific chunks
          if (id.includes('/src/pages/adminpages/')) return 'chunk.admin'
          if (id.includes('/src/components/AdminLayout.jsx')) return 'chunk.admin-layout'
          if (id.includes('/src/pages/customerpages/Home.jsx')) return 'chunk.home'
          if (id.includes('/src/pages/customerpages/Search.jsx')) return 'chunk.search'
          if (id.includes('/src/pages/customerpages/ItemDetails.jsx')) return 'chunk.item-details'
          if (id.includes('/src/pages/customerpages/Checkout.jsx')) return 'chunk.checkout'
          if (id.includes('/src/pages/customerpages/Reserve.jsx')) return 'chunk.reserve'
          if (id.includes('/src/pages/customerpages/Profile.jsx')) return 'chunk.profile'
          if (id.includes('/src/contexts/AppContext.jsx')) return 'chunk.app-context'
          if (id.includes('/src/lib/')) return 'chunk.lib'
        },
      },
    },
    // Minimize terser overhead — Vite uses esbuild by default which is fast
    cssCodeSplit: true,
    sourcemap: false,
  },
})
