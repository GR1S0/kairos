// Kairos Goals: il guscio resta disponibile offline; i dati li tiene store.js (IndexedDB).
const C = 'kairos-13-kai', ME = 'kai', OTHER = "https://calendar.francescogrisoni.com/";   // OTHER: l'indirizzo dell'altra app
const SHELL = ['/', '/index.html', '/icon-192.png'];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(C).then(c => c.addAll(SHELL)).catch(() => {})); });
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== C).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.endsWith('accesso.json')) return;
  // prima la rete (così un aggiornamento arriva subito), la copia se manca la rete
  // 7 dicembre 2026: GitHub Pages dice "tienila 10 minuti" (max-age=600) e il telefono teneva la pagina vecchia dopo una pubblicazione.
  // La pagina si chiede sempre al sito (no-cache: se non è cambiata torna solo un 304, quasi niente)
  const net = fetch(e.request, e.request.mode === 'navigate' ? {cache: 'no-cache'} : undefined).then(r => { if (r.ok) { const copy = r.clone(); caches.open(C).then(c => c.put(e.request, copy)); } return r; });
  const copy = () => caches.match(e.request, {ignoreSearch: true}).then(r => r || caches.match('/index.html'));
  if (e.request.mode !== 'navigate') { e.respondWith(net.catch(copy)); return; }
  // 6 dicembre 2026: la pagina non aspetta la rete più di 3 secondi (rete lenta o a singhiozzo: schermo nero). Se c'è una copia si apre
  // quella; la rete intanto finisce e aggiorna la copia per la prossima volta
  e.respondWith(new Promise(res => { let done = false; const out = r => { if (!done && r) { done = true; res(r); } };
    const t = setTimeout(() => copy().then(out), 3000);
    net.then(r => { clearTimeout(t); out(r); }, () => { clearTimeout(t); copy().then(r => { out(r); if (!done) { done = true; res(Response.error()); } }); }); }));
});
// Le notifiche arrivano dal Worker su Cloudflare (worker/src/avvisi.js), anche con l'app chiusa.
// d.app dice di quale app è: dal 10 dicembre 2026 il Worker la manda solo all'app giusta. Una call: il tocco (o "Partecipa") apre Meet.
// 10 dicembre 2026 (mockup/notifiche-app.html): niente icon, cioè niente immagine grande a destra. Su Android l'app la dice già
// l'icona a sinistra, che è quella dell'app che consegna la notifica
const appOf = d => d.app || ((d.url || '').startsWith('/calendario') ? 'cal' : 'kai');
self.addEventListener('push', e => {
  let d = {}; try { d = e.data ? e.data.json() : {}; } catch (x) { d = {title: 'Kairos', body: e.data ? e.data.text() : ''}; }
  const mine = appOf(d) === ME;
  e.waitUntil(self.registration.showNotification(d.title || 'Kairos Goals', {
    body: d.body || '', tag: d.tag || undefined, renotify: !!d.tag, timestamp: d.ts || Date.now(), badge: '/icon-192.png',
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
