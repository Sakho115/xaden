import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

const apiTarget = process.env.XADEN_API_URL || 'http://127.0.0.1:4242'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/api': {
        target: apiTarget,
        changeOrigin: true,
      },
    },
  },
  build: {
    target: 'esnext',
    cssCodeSplit: true,
    modulePreload: false,
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              name: 'react-vendor',
              test: /node_modules\/(react|react-dom|scheduler)\//,
              priority: 30,
            },
            {
              name: 'three-core',
              test: /node_modules\/three\/build\//,
              priority: 29,
            },
            {
              name: 'three-loaders',
              test: /node_modules\/three\/examples\/jsm\/loaders\//,
              priority: 27,
            },
            {
              name: 'r3f-drei',
              test: /node_modules\/(@react-three\/(fiber|drei)|three-stdlib|suspend-react|troika-)/,
              priority: 20,
            },
            {
              name: 'postprocessing-fx',
              test: /node_modules\/(@react-three\/postprocessing|postprocessing|n8ao)/,
              priority: 15,
            },
          ],
        },
      },
    },
  },
})
