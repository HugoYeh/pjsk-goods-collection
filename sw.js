/* 離線使用：安裝時把整個網頁存下來，之後都從存下的版本開啟。
   上線時 __BUILD__ 會換成版本，內容一變瀏覽器就會在背景下載新版，下載齊全才切換。
   圖庫和收藏在 IndexedDB，不經過這裡。 */
const NAME = 'goods-__BUILD__', FILES = ['./', 'css/style.css', 'js/engine.js', 'js/library.js', 'js/data.js', 'js/store.js', 'js/saleimg.js', 'js/app.js', 'manifest.webmanifest', 'icon.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(NAME).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('goods-') && k !== NAME).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  const key = e.request.mode === 'navigate' ? new URL('./', self.registration.scope).href : u.origin + u.pathname;
  e.respondWith(caches.open(NAME).then(c => c.match(key)).then(r => r || fetch(e.request)));
});
