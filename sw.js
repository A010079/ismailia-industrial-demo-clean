/* sw.js — service worker لنظام متابعة الموجهين الفنيين
   بيخزّن هيكل التطبيق (الملفات الأساسية) عشان يفتح أوفلاين،
   وبيحدّث نفسه بأمان: النسخة الجديدة بتستنى لحد ما المستخدم يوافق. */
const VERSION = 'v2-2026-12-30';
const CACHE = 'ismailia-guidance-' + VERSION;

const SHELL = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icon-192.png',
  './icon-512.png',
  './icon-maskable.png',
  './apple-touch-icon.png',
  './xlsx.full.min.js'
];

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    // كل ملف لوحده: لو واحد فشل (مثلاً xlsx) الباقي يكمل
    await Promise.all(SHELL.map((u) => c.add(new Request(u, { cache: 'reload' })).catch(() => {})));
  })());
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k.startsWith('ismailia-guidance-') && k !== CACHE).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', (e) => {
  if (e.data && e.data.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  const sameOrigin = url.origin === self.location.origin;

  // التنقل بين صفحات التطبيق: نجرب الشبكة الأول، ولو مفيش نت نرجّع النسخة المحفوظة
  if (req.mode === 'navigate') {
    e.respondWith((async () => {
      try {
        const fresh = await fetch(req);
        const c = await caches.open(CACHE);
        c.put('./index.html', fresh.clone()).catch(() => {});
        return fresh;
      } catch (err) {
        const c = await caches.open(CACHE);
        return (await c.match('./index.html')) || (await c.match('./')) || Response.error();
      }
    })());
    return;
  }

  if (!sameOrigin) return; // Firebase و Google Fonts: سايبها على الشبكة

  // ملفات الموقع: هات المحفوظ بسرعة وحدّثه في الخلفية
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    const cached = await c.match(req);
    const network = fetch(req).then((res) => {
      if (res && res.ok) c.put(req, res.clone()).catch(() => {});
      return res;
    }).catch(() => null);
    return cached || (await network) || Response.error();
  })());
});
