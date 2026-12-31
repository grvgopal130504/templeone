import { fileURLToPath, URL } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// Override when another program already uses the default port.
const port = Number(process.env.WEB_PORT || 5173);
const proxy = { '/api': process.env.API_URL || 'http://localhost:4000' };

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  server: { port, strictPort: true, proxy },
  preview: { port, strictPort: true, proxy },
  test: { environment: 'jsdom', setupFiles: './tests/setup.js' },
});
