/* RoutAN service worker: test amaçlı PWA. Uygulama kabuğu çevrimdışı açılır.
   Sayfa önce ağdan alınır (yeni sürüm hemen gelir), ağ yoksa önbellekten.
   Harita karoları, yol bulma ve adres arama önbelleğe alınmaz. */
const V = 'routan-v9';   /* ad: RoutAN */
const SHELL = ['./', './index.html', './manifest.webmanifest', './icons/icon-192.png', './icons/icon-512.png', './icons/apple-touch-icon.png', './icons/favicon-64.png', './icons/favicon.ico', './icons/logo-mavi.png', './icons/logo-mor.png', './icons/logo-tek-renk.png', './icons/favicon-64-mor.png', './icons/apple-touch-icon-mor.png'];
const LIBS = /^https:\/\/(cdnjs\.cloudflare\.com|fonts\.googleapis\.com|fonts\.gstatic\.com|cdn\.jsdelivr\.net|unpkg\.com)\//;

self.addEventListener('install', e => {
  e.waitUntil(caches.open(V).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET') return;
  const u = new URL(r.url);
  if (r.mode === 'navigate' || (u.origin === location.origin && /\/(index\.html)?$/.test(u.pathname))){
    e.respondWith(fetch(r).then(res => {
      if (res.ok && /\/(index\.html)?$/.test(u.pathname)){ const cp = res.clone(); caches.open(V).then(c => c.put('./index.html', cp)); }
      return res;
    }).catch(() => caches.match('./index.html').then(m => m || caches.match('./'))));
    return;
  }
  if (u.origin === location.origin || LIBS.test(r.url)){
    e.respondWith(caches.open(V).then(c => c.match(r).then(hit => {
      const net = fetch(r).then(res => { if (res.ok || res.type === 'opaque') c.put(r, res.clone()); return res; });
      /* güvenlik (SRI): parmak izli kütüphane isteği CORS ister; eski önbellekteki opak kopya kullanılamaz, ağdan alınır */
      if (hit && !(hit.type === 'opaque' && r.mode === 'cors')){ net.catch(() => {}); return hit; }
      return net;
    })));
  }
});

/* Canlı kayıt bildirimleri: "Ekle / Yoksay" düğmesi ya da bildirime dokunma uygulamayı öne getirir ve cevabı iletir */
self.addEventListener('notificationclick', e => {
  const n = e.notification, d = n.data || {};
  n.close();
  e.waitUntil(self.clients.matchAll({type:'window', includeUncontrolled:true}).then(cs => {
    const c = cs[0];
    const msg = d.kind === 'routan-stay' && (e.action === 'add' || e.action === 'skip') ? {type:'routan-stay', action:e.action, t0:d.t0} : null;
    if (c){ if (msg) c.postMessage(msg); return c.focus ? c.focus() : null; }
    return self.clients.openWindow ? self.clients.openWindow('./') : null;
  }));
});
