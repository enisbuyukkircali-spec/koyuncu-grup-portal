// Replaces the WindyHub worker registered at the root of koyuncuport.com.
// Deliberately no fetch handler: every request must reach the portal.
'use strict';
self.addEventListener('install', event => event.waitUntil(self.skipWaiting()));
self.addEventListener('activate', event => event.waitUntil(retireWindyHub()));

async function retireWindyHub() {
  try {
    const names = await self.caches.keys();
    await Promise.all(names.filter(name => name.startsWith('windy-offline-'))
      .map(name => self.caches.delete(name)));
    await self.clients.claim();
    for (const client of await self.clients.matchAll({type: 'window'})) {
      // Only the old report UI listens for this reload message.
      if (['/', '/index.html', '/offline-shell.html'].includes(new URL(client.url).pathname)) {
        client.postMessage({type: 'WINDY_OFFLINE_UPDATED'});
      }
    }
  } finally {
    await self.registration.unregister();
  }
}
