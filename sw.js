// Kairos: il guscio resta disponibile offline; i dati li tiene store.js (IndexedDB).
const C = 'kairos-5-kai', ME = 'kai', OTHER = "https://calendar.francescogrisoni.com/";   // OTHER: l'indirizzo dell'altra app
const SHELL = ['/', '/index.html', '/icon-192.png', '/img/aree/montagna-320.png', '/img/aree/albero-320.png'];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(C).then(c => c.addAll(SHELL)).catch(() => {})); });
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== C).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.endsWith('accesso.json')) return;
  // prima la rete (così un aggiornamento arriva subito), la copia se manca la rete
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const copy = r.clone(); caches.open(C).then(c => c.put(e.request, copy)); } return r; })
    .catch(() => caches.match(e.request, {ignoreSearch: true}).then(r => r || caches.match('/index.html'))));
});
// Le notifiche arrivano dal Worker su Cloudflare (worker/src/avvisi.js), anche con l'app chiusa.
// d.app dice di quale app è: gli eventi del Calendario, il resto di Kairos. Una call: il tocco (o "Partecipa") apre Meet.
const appOf = d => d.app || ((d.url || '').startsWith('/calendario') ? 'cal' : 'kai');
self.addEventListener('push', e => {
  let d = {}; try { d = e.data ? e.data.json() : {}; } catch (x) { d = {title: 'Kairos', body: e.data ? e.data.text() : ''}; }
  const mine = appOf(d) === ME, icon = mine ? '/icon-192.png' : OTHER + 'icon-192.png';
  e.waitUntil(self.registration.showNotification(d.title || 'Kairos', {
    body: d.body || '', tag: d.tag || undefined, renotify: !!d.tag, timestamp: d.ts || Date.now(), icon, badge: icon,
    requireInteraction: !!d.stay, data: {url: mine ? '/' : OTHER, join: d.join || ''},
    actions: d.join ? [{action: 'join', title: 'Partecipa'}, {action: 'open', title: 'Apri'}] : []}));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const {url = '/', join = ''} = e.notification.data || {};
  if (join && e.action !== 'open') { e.waitUntil(clients.openWindow(join)); return; }
  const to = new URL(url, location.origin);
  e.waitUntil(clients.matchAll({type: 'window', includeUncontrolled: true}).then(ws => {
    const w = ws.find(x => new URL(x.url).origin === to.origin);
    return w ? w.focus() : clients.openWindow(to.href);
  }));
});
