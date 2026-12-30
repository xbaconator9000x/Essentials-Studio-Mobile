// Keeps a copy of the web app so it opens without a connection. The build fills in the
// version and file list. A new version takes over once every tab of the old one is closed, or
// when the person taps Update, so an open editor never has its files swapped underneath it.
const CACHE = "essentials-studio-__VERSION__";
const FILES = "__FILES__";

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(
    // Skip the browser's own cache, which may still hold files from the version before.
    ["./", ...FILES].map((file) => new Request(file, { cache: "reload" })))));
});

self.addEventListener("message", ({ data }) => { if (data === "take over") void self.skipWaiting(); });

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    for (const name of await caches.keys()) {
      if (name.startsWith("essentials-studio-") && name !== CACHE) await caches.delete(name);
    }
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET" || !request.url.startsWith(self.registration.scope)) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const saved = await cache.match(request.mode === "navigate" ? "./" : request, { ignoreSearch: true, ignoreVary: true });
    return saved ?? fetch(request);
  })());
});
