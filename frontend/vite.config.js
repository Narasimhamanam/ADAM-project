import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import earlyFiles from './build/early-files.js'

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react(), earlyFiles()],
  server: {
    host: '0.0.0.0',
    port: 5173,
    proxy: {
      '/api': {
        target: process.env.VITE_API_URL || 'http://127.0.0.1:8000',
        changeOrigin: true,
      },
    },
  },
  preview: {
    host: '0.0.0.0',
    port: 3000,
    proxy: {
      '/api': {
        target: process.env.VITE_API_URL || 'http://backend:8000',
        changeOrigin: true,
      },
    },
  },
  build: {
    outDir: 'dist',
    sourcemap: false,
    rollupOptions: {
      output: {
        manualChunks: {
          vendor: ['react', 'react-dom', 'react-router', '@tanstack/react-query'],
          icons: ['lucide-react'],
        },
      },
    },
  },
})
