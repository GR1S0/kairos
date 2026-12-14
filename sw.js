// Kairos Goals: il guscio resta disponibile offline; i dati li tiene store.js (IndexedDB).
const C = 'kairos-13-kai', ME = 'kai', OTHER = "https://calendar.francescogrisoni.com/";   // OTHER: l'indirizzo dell'altra app
const SHELL = ['/', '/index.html', '/icon-192.png'];
const PUSH = 'kairos-push';   // 13 dicembre 2026: quello che serve a rinnovare l'iscrizione alle notifiche (più sotto): resta anche quando cambia la versione
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(C).then(c => c.addAll(SHELL)).catch(() => {})); });
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== C && x !== PUSH).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.endsWith('accesso.json')) return;
  // prima la rete (così un aggiornamento arriva subito), la copia se manca la rete
  // 7 dicembre 2026: GitHub Pages dice "tienila 10 minuti" (max-age=600) e il telefono teneva la pagina vecchia dopo una pubblicazione.
  // La pagina si chiede sempre al sito (no-cache: se non è cambiata torna solo un 304, quasi niente)
  // 14 dicembre 2026: la pagina aperta da una notifica (/?apri=<tag>, notificationclick più sotto) si tiene come '/': ogni tag è diverso
  // e ognuna avrebbe lasciato un'altra copia intera della pagina
  const dove = e.request.mode === 'navigate' && u.searchParams.has('apri') ? '/' : e.request;
  const net = fetch(e.request, e.request.mode === 'navigate' ? {cache: 'no-cache'} : undefined).then(r => { if (r.ok) { const copy = r.clone(); caches.open(C).then(c => c.put(dove, copy)); } return r; });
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
/* 14 dicembre 2026 (Francesco): il tocco apre la cosa di cui parla la notifica, non solo l'app. Quale sia lo dice il tag che il Worker
   manda già (rem-<id> un'azione con «Ricordamelo», rem-<id>-<giorno> un promemoria, bl-<evento> un blocco con la campanella, ripianifica):
   l'app lo riceve come ?apri=<tag> se si apre adesso, o con un messaggio se era già aperta, e lo risolve lei (apriNotifica in
   app/index.html). Vale anche per le notifiche già sul telefono: il tag è della notifica, non dei dati. Il Worker non cambia */
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const {url = '/', join = ''} = e.notification.data || {}, tag = e.notification.tag || '';
  if (join && /^https:\/\//i.test(join) && e.action !== 'open') { e.waitUntil(clients.openWindow(join)); return; }   // 14 dicembre 2026: il link della call si apre solo se è https
  const to = new URL(url, location.origin), qui = to.origin === location.origin && !!tag;   // il tag vale solo per quest'app
  if (qui) to.searchParams.set('apri', tag);
  e.waitUntil(clients.matchAll({type: 'window', includeUncontrolled: true}).then(async ws => {
    const w = ws.find(x => new URL(x.url).origin === to.origin);
    if (w) { if (qui) w.postMessage({kairos: 'apri', tag}); try { return await w.focus(); } catch (x) {} }   // se non si lascia portare davanti, se ne apre una
    return clients.openWindow(to.href);
  }));
});
// 13 dicembre 2026: il browser ogni tanto cambia da solo l'iscrizione alle notifiche, anche ad app chiusa, e quella di prima smette di
// ricevere. Quando succede lo dice qui: la nuova va al Worker al posto della vecchia (POST /push/rinnova, che non vuole la chiave
// dell'app: vale l'indirizzo dell'iscrizione di prima). L'indirizzo del Worker, la chiave pubblica delle notifiche e l'iscrizione attiva
// li lascia l'app quando attivi le notifiche (google.js, pushAcceso), nella cache PUSH: se non ci sono, le notifiche qui non sono
// attive e non si fa niente. Se il Worker non risponde, ci pensa l'app alla prossima apertura (pushCura)
const unb64u = s => { s = s.replace(/-/g, '+').replace(/_/g, '/'); while (s.length & 3) s += '='; return Uint8Array.from(atob(s), c => c.charCodeAt(0)); };
self.addEventListener('pushsubscriptionchange', e => e.waitUntil((async () => {
  const c = await caches.open(PUSH), r = await c.match('/push-info'), info = r ? await r.json().catch(() => null) : null;
  if (!info || !info.worker) return;
  const vecchio = (e.oldSubscription && e.oldSubscription.endpoint) || info.endpoint;
  if (!vecchio) return;
  let sub = e.newSubscription || await self.registration.pushManager.getSubscription();
  if (!sub && info.key) sub = await self.registration.pushManager.subscribe({userVisibleOnly: true, applicationServerKey: unb64u(info.key)});
  if (!sub || sub.endpoint === vecchio) return;
  const a = await fetch(info.worker + '/push/rinnova', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({vecchio, sub: sub.toJSON()})});
  if (a.ok) await c.put('/push-info', new Response(JSON.stringify({...info, endpoint: sub.endpoint})));
})().catch(() => {})));
