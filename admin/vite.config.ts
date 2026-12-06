import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import path from 'path'

const serveLandingAtRoot: Plugin = {
  name: 'serve-landing-at-root',
  configureServer(server) {
    server.middlewares.use((req, _res, next) => {
      if (req.url === '/' || req.url?.startsWith('/?')) {
        req.url = '/admin/' + req.url.slice(1);
      }
      next();
    });
  },
  configurePreviewServer(server) {
    server.middlewares.use((req, _res, next) => {
      if (req.url === '/' || req.url?.startsWith('/?')) {
        req.url = '/admin/' + req.url.slice(1);
      }
      next();
    });
  },
};
export default defineConfig({
  base: '/admin/',
  plugins: [serveLandingAtRoot, react(), tailwindcss()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  preview: { proxy: { '/portal/': 'http://127.0.0.1:5184' } },
  server: {
    proxy: { '/portal/': { target: 'http://127.0.0.1:5184', ws: true } },
    host: '0.0.0.0',
    port: 5183,
    strictPort: true,
  },
})
