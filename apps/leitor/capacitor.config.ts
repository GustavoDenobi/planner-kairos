import type { CapacitorConfig } from '@capacitor/cli';

/**
 * App nativo do Leitor Musical (Android agora, iOS depois).
 * O ID não pode mudar depois de publicado.
 * Build: `npm run leitor:sync` na raiz do repositório.
 */
const config: CapacitorConfig = {
  appId: 'com.d9digital.leitormusical',
  appName: 'Leitor Musical',
  webDir: 'dist',
  android: { allowMixedContent: false },
  ios: { contentInset: 'never' },
  plugins: {
    CapacitorSQLite: {
      androidIsEncryption: false,
      iosIsEncryption: false,
      iosDatabaseLocation: 'Library/CapacitorDatabase',
    },
  },
};

export default config;
