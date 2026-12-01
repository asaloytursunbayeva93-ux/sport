/* SportTop service worker — oflayn rejim va tez yuklanish (PWA) */
const CACHE = "sporttop-7beebdbb94";
const ASSETS = [
  "./",
  "404.html",
  "admin.html",
  "css/style.css",
  "game-form.html",
  "game.html",
  "games.html",
  "help.html",
  "img/icon-192.png",
  "img/icon-512.png",
  "img/icon.svg",
  "img/og-image.png",
  "index.html",
  "js/api-http.js",
  "js/app.js",
  "js/config.js",
  "js/data.js",
  "js/i18n.js",
  "js/map.js",
  "js/pages/404.js",
  "js/pages/admin.js",
  "js/pages/game-form.js",
  "js/pages/game.js",
  "js/pages/games.js",
  "js/pages/help.js",
  "js/pages/home.js",
  "js/pages/leaderboard.js",
  "js/pages/login.js",
  "js/pages/messages.js",
  "js/pages/notifications.js",
  "js/pages/organizer.js",
  "js/pages/player.js",
  "js/pages/players.js",
  "js/pages/profile.js",
  "js/pages/register.js",
  "js/pages/reports.js",
  "js/pages/reset-password.js",
  "js/pages/settings.js",
  "js/passkey.js",
  "js/store.js",
  "leaderboard.html",
  "login.html",
  "manifest.json",
  "messages.html",
  "notifications.html",
  "organizer.html",
  "player.html",
  "players.html",
  "profile.html",
  "register.html",
  "reports.html",
  "reset-password.html",
  "settings.html",
  "vendor/bootstrap-icons/bootstrap-icons.min.css",
  "vendor/bootstrap-icons/fonts/bootstrap-icons.woff",
  "vendor/bootstrap-icons/fonts/bootstrap-icons.woff2",
  "vendor/bootstrap/bootstrap.bundle.min.js",
  "vendor/bootstrap/bootstrap.min.css",
  "vendor/chartjs/chart.umd.js",
  "vendor/leaflet/images/layers-2x.png",
  "vendor/leaflet/images/layers.png",
  "vendor/leaflet/images/marker-icon-2x.png",
  "vendor/leaflet/images/marker-icon.png",
  "vendor/leaflet/images/marker-shadow.png",
  "vendor/leaflet/leaflet.css",
  "vendor/leaflet/leaflet.js",
  "vendor/qrcode/qrcode.min.js"
];
// Versiya build paytida (fayllar xeshidan) avtomatik o'zgaradi — eski kesh o'chiriladi.
self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS)));
});
self.addEventListener("message", (e) => { if (e.data === "skipWaiting") self.skipWaiting(); });
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET") return;
  // Xarita plitkalari (CARTO / OSM): tarmoq, bo'lmasa kesh
  if (url.hostname.endsWith("arcgisonline.com") || url.pathname.startsWith("/api/tiles/")) {
    e.respondWith(caches.open(CACHE + "-tiles").then(async c => {
      try { const r = await fetch(e.request); c.put(e.request, r.clone()); return r; }
      catch { return (await c.match(e.request)) || Response.error(); }
    }));
    return;
  }
  if (url.origin !== location.origin) return;
  // API so'rovlari va config.js keshlanmaydi — har doim serverdan
  if (url.pathname.startsWith("/api/") || url.pathname.endsWith("/config.js")) return;
  // Sahifalar: avval tarmoq (yangilik uchun), keyin kesh; statik fayllar: avval kesh
  if (e.request.mode === "navigate") {
    e.respondWith(fetch(e.request).then(r => { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); return r; })
      .catch(async () => (await caches.match(e.request, { ignoreSearch: true })) || caches.match("index.html")));
    return;
  }
  // Statik fayllar: keshdan tez beriladi, fonda yangilanadi (stale-while-revalidate)
  e.respondWith(caches.open(CACHE).then(async c => {
    const cached = await c.match(e.request);
    const net = fetch(e.request).then(r => { if (r.ok) c.put(e.request, r.clone()); return r; }).catch(() => cached);
    return cached || net;
  }));
});
