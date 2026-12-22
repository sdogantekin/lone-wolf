import { defineConfig } from 'vite';
export default defineConfig({
  base: './', // relative, so the build can be dropped into any folder of a site
  server: { port: 5199, strictPort: true, hmr: false },
  build: { target: 'es2022', chunkSizeWarningLimit: 2000 },
});
