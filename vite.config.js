import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  define: { __DEV_HOOKS__: 'false' },   // the shipped app has no test handles
  build: { outDir: 'dist', assetsInlineLimit: 0, chunkSizeWarningLimit: 4000, target: 'es2019' }
});
