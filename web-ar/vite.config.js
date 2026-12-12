import { defineConfig } from 'vite';
import basicSsl from '@vitejs/plugin-basic-ssl';

export default defineConfig({
  base: './',
  plugins: [basicSsl()],
  server: {
    host: true,
    port: 5173,
    https: true,
  },
  preview: {
    host: true,
    port: 4173,
    https: true,
  },
  build: {
    rollupOptions: {
      input: {
        main: 'index.html',
        compiler: 'compiler.html',
      },
    },
  },
});
