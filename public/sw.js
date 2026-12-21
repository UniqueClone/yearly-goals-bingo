// Goals Bingo service worker: installable app + offline shell only.
// No offline writes in v1. Push handlers are added in Milestone 5.
const VERSION = "v1";
const SHELL_CACHE = `shell-${VERSION}`;
const SHELL = ["/offline", "/goals-bingo-icon.svg", "/icons/icon-192.png"];

self.addEventListener("install", (event) => {
    event.waitUntil(caches.open(SHELL_CACHE).then((cache) => cache.addAll(SHELL)));
    self.skipWaiting();
});

self.addEventListener("activate", (event) => {
    event.waitUntil(
        caches
            .keys()
            .then((keys) => Promise.all(keys.filter((k) => k !== SHELL_CACHE).map((k) => caches.delete(k))))
            .then(() => self.clients.claim()),
    );
});

self.addEventListener("fetch", (event) => {
    const { request } = event;
    if (request.method !== "GET" || new URL(request.url).origin !== self.location.origin) return;

    // Pages: always network (data is live); fall back to the offline page.
    if (request.mode === "navigate") {
        event.respondWith(fetch(request).catch(() => caches.match("/offline")));
        return;
    }

    // Hashed build assets never change: cache first.
    if (new URL(request.url).pathname.startsWith("/_next/static/")) {
        event.respondWith(
            caches.match(request).then(
                (hit) =>
                    hit ||
                    fetch(request).then((res) => {
                        if (res.ok) {
                            const copy = res.clone();
                            caches.open(SHELL_CACHE).then((cache) => cache.put(request, copy));
                        }
                        return res;
                    }),
            ),
        );
    }
});
