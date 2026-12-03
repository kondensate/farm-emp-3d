import { defineConfig } from 'vite';

export default defineConfig({
  base: process.env.GITHUB_ACTIONS ? '/farm-emp-3d/' : '/',
  build: { target: 'es2020', sourcemap: false },
  server: { host: '0.0.0.0' }
});