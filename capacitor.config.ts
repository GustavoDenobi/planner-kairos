import type { CapacitorConfig } from '@capacitor/cli';

/**
 * App nativo (Android agora, iOS preparado).
 * O ID não pode mudar depois de publicado; o nome exibido pode (rebranding).
 * Build: `npm run build:native` (gera `dist/` sem service worker e roda `cap sync`).
 */
const config: CapacitorConfig = {
  appId: 'com.d9digital.plannermusical',
  appName: process.env.APP_DISPLAY_NAME ?? 'Planner Musical',
  webDir: 'dist',
  // O log do Capacitor mostra o que passa pelos plugins, inclusive a sessão de login.
  loggingBehavior: 'none',
  android: {
    // Gravações e PDFs grandes são lidos via blob/IndexedDB; não precisamos de conteúdo misto.
    allowMixedContent: false,
  },
  ios: {
    contentInset: 'never',
  },
};

export default config;
