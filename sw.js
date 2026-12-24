// خدمة التطبيق: بيخلي ورد الصلاة يفتح من غير نت، وبيحدّث نفسه لما الملفات تتغير.
const CACHE = 'quran-v2';
const SHELL = ['./', './index.html', './styles.css', './app.js', './data/surahs.json', './data/state.json',
    './manifest.webmanifest', './icon-192.png', './icon-512.png', './icon-maskable-512.png', './apple-touch-icon.png'];

self.addEventListener('install', (event) => {
    event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys()
            .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
            .then(() => self.clients.claim())
    );
});

self.addEventListener('fetch', (event) => {
    const request = event.request;
    if (request.method !== 'GET') return;
    const url = new URL(request.url);
    const sameSite = url.origin === self.location.origin;

    // الصفحة نفسها: من الشبكة الأول عشان التحديث يوصل، ومن الكاش لو النت قطع.
    if (request.mode === 'navigate') {
        event.respondWith(
            fetch(request, { cache: 'no-store' })
                .then((response) => {
                    const copy = response.clone();
                    caches.open(CACHE).then((cache) => cache.put(request, copy)).catch(() => {});
                    return response;
                })
                .catch(() => caches.match(request).then((hit) => hit || caches.match('./index.html')))
        );
        return;
    }

    // ملفات التطبيق والبيانات: من الكاش فورًا، وبنحدّثها في الخلفية.
    if (sameSite) {
        event.respondWith(
            caches.match(request).then((hit) => {
                const network = fetch(request)
                    .then((response) => {
                        const copy = response.clone();
                        caches.open(CACHE).then((cache) => cache.put(request, copy)).catch(() => {});
                        return response;
                    })
                    .catch(() => hit);
                return hit || network;
            })
        );
        return;
    }

    // الخطوط من جوجل: كاش لو موجود، وإلا الشبكة.
    if (url.hostname.indexOf('fonts.') === 0 || url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
        event.respondWith(
            caches.match(request).then((hit) => hit || fetch(request).then((response) => {
                const copy = response.clone();
                caches.open(CACHE).then((cache) => cache.put(request, copy)).catch(() => {});
                return response;
            }).catch(() => hit))
        );
    }
});
