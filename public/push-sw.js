// Push dos avisos internos. Carregado pelo service worker do PWA (workbox importScripts
// em vite.config.ts). A mensagem vem da Edge Function send-push:
//   { title, body, url, tag, notificationId }

self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { body: event.data ? event.data.text() : '' };
  }

  const title = data.title || 'Planner Musical';
  event.waitUntil(
    self.registration.showNotification(title, {
      body: data.body || 'Você tem um novo aviso.',
      icon: '/logo.png',
      badge: '/logo.png',
      // Mesmo assunto substitui o aviso anterior em vez de empilhar.
      tag: data.tag || undefined,
      renotify: Boolean(data.tag),
      data: { url: data.url || '/' },
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = new URL(event.notification.data?.url || '/', self.location.origin).href;

  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      // Reaproveita uma aba do app já aberta.
      for (const client of windows) {
        if (new URL(client.url).origin === self.location.origin && 'focus' in client) {
          await client.focus();
          if ('navigate' in client) {
            await client.navigate(url);
          }
          return;
        }
      }
      await self.clients.openWindow(url);
    })(),
  );
});
