const CACHE_NAME = 'tarjuman-offline-v5';
const ASSETS = [
  './',
  './index.html',
  './plus.js',
  './manifest.json',
  'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js',
  'https://fonts.googleapis.com/css2?family=Lora:ital,wght@0,400;0,600;1,400&display=swap'
];

self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS)).catch(() => {}));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  
  // استراتيجية: ابحث في الكاش أولاً (للتطبيق)، وإذا لم يوجد اطلب من الإنترنت
  e.respondWith(
    caches.match(e.request).then((cached) => {
      if (cached) return cached;
      return fetch(e.request).then((res) => {
        // لا تحفظ طلبات الترجمة في الكاش لتجنب المشاكل
        if (e.request.url.includes('translate') || e.request.url.includes('mymemory')) return res;
        return caches.open(CACHE_NAME).then((cache) => {
          cache.put(e.request, res.clone());
          return res;
        });
      }).catch(() => {
        // في حال فشل الاتصال وعدم وجود الملف في الكاش
        if (e.request.mode === 'navigate') return caches.match('./index.html');
      });
    })
  );
});