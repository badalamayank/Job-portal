import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    strictPort: true,
    // The browser sees one address, so the login cookie works the same as in production.
    proxy: { '/api': 'http://localhost:4000' },
  },
});
