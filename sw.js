// Kairos: il guscio delle due app resta disponibile offline; i dati li tiene store.js (IndexedDB).
const C = 'kairos-2';
const SHELL = ['/', '/index.html', '/calendario/', '/calendario/index.html', '/icon-192.png', '/calendario/icon-192.png', '/img/aree/montagna-320.png', '/img/aree/albero-320.png'];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(C).then(c => c.addAll(SHELL)).catch(() => {})); });
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== C).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.endsWith('accesso.json')) return;
  // prima la rete (così un aggiornamento arriva subito), la copia se manca la rete
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const copy = r.clone(); caches.open(C).then(c => c.put(e.request, copy)); } return r; })
    .catch(() => caches.match(e.request, {ignoreSearch: true}).then(r => r || caches.match(u.pathname.startsWith('/calendario') ? '/calendario/index.html' : '/index.html'))));
});
// Le notifiche arrivano dal Worker su Cloudflare (worker/src/avvisi.js), anche con l'app chiusa.
// Una call: il tocco (o "Partecipa") apre Meet; "Apri" apre il Calendario. Il resto apre Kairos.
self.addEventListener('push', e => {
  let d = {}; try { d = e.data ? e.data.json() : {}; } catch (x) { d = {title: 'Kairos', body: e.data ? e.data.text() : ''}; }
  const cal = (d.url || '').startsWith('/calendario');
  e.waitUntil(self.registration.showNotification(d.title || 'Kairos', {
    body: d.body || '', tag: d.tag || undefined, renotify: !!d.tag, timestamp: d.ts || Date.now(),
    icon: cal ? '/calendario/icon-192.png' : '/icon-192.png', badge: cal ? '/calendario/icon-192.png' : '/icon-192.png',
    requireInteraction: !!d.stay, data: {url: d.url || '/', join: d.join || ''},
    actions: d.join ? [{action: 'join', title: 'Partecipa'}, {action: 'open', title: 'Apri'}] : []}));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const {url = '/', join = ''} = e.notification.data || {};
  if (join && e.action !== 'open') { e.waitUntil(clients.openWindow(join)); return; }
  e.waitUntil(clients.matchAll({type: 'window', includeUncontrolled: true}).then(ws => {
    const app = url.startsWith('/calendario') ? '/calendario' : '/';
    const w = ws.find(x => { const p = new URL(x.url).pathname; return app === '/' ? !p.startsWith('/calendario') : p.startsWith(app); });
    return w ? w.focus() : clients.openWindow(url);
  }));
});
