import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import fs from 'node:fs';

const pkg = JSON.parse(fs.readFileSync(new URL('./package.json', import.meta.url), 'utf-8'));
const buildDate = new Date().toISOString().slice(0, 10);

export default defineConfig({
  base: './',
  plugins: [react()],
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version || '1.2.0'),
    __BUILD_DATE__: JSON.stringify(buildDate),
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/react') || id.includes('node_modules/react-dom')) {
            return 'react-vendor';
          }
          if (id.includes('src/data/studyData.json')) {
            return 'study-data';
          }
          return undefined;
        },
      },
    },
  },
  server: {
    port: 5181,
    strictPort: true,
    watch: {
      ignored: ['**/public/materials/**'],
    },
  },
});
