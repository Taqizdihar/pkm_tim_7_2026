import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import {defineConfig} from 'vite';
import {pwaBuild} from './scripts/pwa-build.ts';

const apiProxy = { '/api': 'http://127.0.0.1:3001' };

export default defineConfig(() => {
  return {
    plugins: [react(), tailwindcss(), pwaBuild()],
    resolve: {
      alias: {
        '@': import.meta.dirname,
      },
    },
    server: {
      proxy: apiProxy,
      hmr: process.env.DISABLE_HMR !== 'true',
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
    preview: { proxy: apiProxy },
  };
});
