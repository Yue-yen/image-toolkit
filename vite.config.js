import { copyFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { defineConfig } from 'vite';
import { toolList } from './src/router.js';

export default defineConfig({
  plugins: [{
    name: 'image-toolkit-static-tool-routes',
    async writeBundle({ dir }) {
      if (!dir) return;
      await Promise.all(toolList.map(async ({ id }) => {
        const routeDir = join(dir, id);
        await mkdir(routeDir, { recursive: true });
        await copyFile(join(dir, 'index.html'), join(routeDir, 'index.html'));
      }));
    },
  }],
  server: {
    port: 5173,
    strictPort: true,
  },
  preview: {
    port: 4173,
    strictPort: true,
  },
  optimizeDeps: {
    exclude: [
      '@jsquash/jpeg',
      '@jsquash/png',
      '@jsquash/webp',
      '@jsquash/oxipng',
      'libimagequant-wasm',
    ],
  },
  worker: {
    format: 'es',
  },
});
