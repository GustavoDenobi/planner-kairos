import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { pdfjsAssetsPlugin } from '../../vite.pdfjs-assets';
import { version } from './package.json';

export default defineConfig({
  root: __dirname,
  plugins: [react(), tailwindcss(), pdfjsAssetsPlugin()],
  define: { __APP_VERSION__: JSON.stringify(version) },
  server: { port: 5174, strictPort: true },
  build: { outDir: 'dist', emptyOutDir: true },
});
