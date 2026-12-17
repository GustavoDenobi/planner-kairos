/// <reference types="vitest/config" />
import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { inviteOgPlugin } from './src/og/inviteOgPlugin';
import { pdfjsAssetsPlugin } from './vite.pdfjs-assets';
import { landingEntryPlugin } from './vite.landing';
import { mcpDevServerPlugin, mcpRequestClientPlugin } from './vite.mcp';

/** Grava `version.json` com o horário do build: o aviso de atualização mostra de quando é a versão nova. */
const builtAt = new Date().toISOString();

function buildVersionPlugin(): Plugin {
  return {
    name: 'build-version',
    apply: 'build',
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ builtAt }) });
    },
  };
}

const pwaManifest = JSON.parse(
  readFileSync(path.resolve(__dirname, 'public/manifest.webmanifest'), 'utf-8'),
);

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  // `vite build --mode native`: bundle embutido no app Capacitor (sem service worker,
  // sem middleware de prévia de convite).
  const isNative = mode === 'native';

  return {
    plugins: [
      react(),
      tailwindcss(),
      ...(isNative ? [] : [inviteOgPlugin(env)]),
      // Servidor MCP local em /mcp (fora do app nativo e dos testes).
      ...(isNative || process.env.VITEST ? [] : [mcpRequestClientPlugin(), mcpDevServerPlugin(env)]),
      pdfjsAssetsPlugin(),
      ...(isNative ? [] : [buildVersionPlugin()]),
      ...(isNative ? [] : [landingEntryPlugin()]),
      VitePWA({
        // No app nativo o código vem embutido e é atualizado pela loja.
        // `disable` mantém o módulo virtual `virtual:pwa-register` (vira no-op).
        disable: isNative,
        registerType: 'prompt',
        includeAssets: [
          'logo.svg',
          'logo.png',
          'fonts/BravuraText-smufl.woff2',
          'fonts/BravuraText-smufl.woff',
        ],
        manifest: pwaManifest,
        workbox: {
          globPatterns: ['**/*.{js,mjs,css,html,ico,png,svg,woff,woff2,webmanifest,wasm}'],
          maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
          // No build web o app é `app.html`; `index.html` é a landing pública (site/index.html).
          navigateFallback: 'app.html',
          navigateFallbackDenylist: [/^\/api\//, /^\/pdfjs\//, /^\/$/, /^\/site\//, /^\/mcp(\/|$)/, /^\/\.well-known\//],
          // Push dos avisos internos (public/push-sw.js).
          importScripts: ['push-sw.js'],
          // Todo deploy muda o service worker (mesmo sem mudança de código) e dispara o aviso.
          additionalManifestEntries: [{ url: 'version.json', revision: builtAt }],
        },
      }),
    ],
    build: {
      rollupOptions: {
        // A landing pública só existe na web; o bundle nativo leva apenas o app.
        input: {
          app: path.resolve(__dirname, 'index.html'),
          ...(isNative ? {} : { site: path.resolve(__dirname, 'site/index.html') }),
        } as Record<string, string>,
      },
    },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, 'src'),
      },
    },
    test: {
      environment: 'jsdom',
      globals: true,
    },
  };
});
