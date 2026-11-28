import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined;
          if (id.includes('lucide-react')) return 'icons';
          if (id.includes('react') || id.includes('scheduler')) return 'react-vendor';
          if (id.includes('canvas-confetti')) return 'celebrations';
          if (id.includes('clsx') || id.includes('tailwind-merge')) return 'ui-utils';
          return undefined;
        },
      },
    },
  },
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:3001',
        changeOrigin: true,
        // Forward the browser's real IP in X-Forwarded-For so the backend
        // rate-limits each client individually instead of every device
        // sharing the proxy's own 127.0.0.1 bucket.
        xfwd: true,
      },
    },
  },
});
