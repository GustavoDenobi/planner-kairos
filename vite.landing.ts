import type { Plugin } from 'vite';

/**
 * Build web: a landing estática (`site/index.html`) vira `dist/index.html`, servida em `/`
 * direto do filesystem (melhor para SEO e prévias de link), e o shell do app vira
 * `dist/app.html` (fallback da SPA na Vercel e no service worker).
 *
 * Em `vite dev` nada muda: `/` é o app e a landing fica em `/site/`.
 */
export function landingEntryPlugin(): Plugin {
  return {
    name: 'landing-entry',
    apply: 'build',
    enforce: 'post',
    generateBundle(_options, bundle) {
      const app = bundle['index.html'];
      const site = bundle['site/index.html'];
      if (!app || !site) return;
      delete bundle['index.html'];
      delete bundle['site/index.html'];
      app.fileName = 'app.html';
      site.fileName = 'index.html';
      bundle['app.html'] = app;
      bundle['index.html'] = site;
    },
  };
}
