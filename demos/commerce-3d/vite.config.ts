import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/api': {
        target: process.env.VITE_API_URL || 'http://127.0.0.1:4343',
        changeOrigin: true,
      },
    },
  },
  build: {
    target: 'esnext',
    modulePreload: false,
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'react-vendor', test: /node_modules\/(react|react-dom|scheduler)\//, priority: 30 },
            { name: 'three-core', test: /node_modules\/three\//, priority: 20 },
          ],
        },
      },
    },
  },
});
