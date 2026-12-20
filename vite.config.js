import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// base './' lets the built panel work from any folder, e.g. FastAPI serves it at /admin/
export default defineConfig({
  base: './',
  plugins: [react()],
  server: {
    port: 5174,
    // in development, API calls and photos go to the FastAPI server
    proxy: {
      '/api': 'http://localhost:8000',
      '/media': 'http://localhost:8000',
    },
  },
});
