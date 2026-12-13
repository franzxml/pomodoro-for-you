const SHELL_CACHE = "pomodoro-for-you-shell-v1";
const ORIGIN = self.location.origin;
const isAsset = (url) => url.origin === ORIGIN &&
  (url.pathname.startsWith("/_next/static/"));

async function storeShell(response) {
  if (!response.ok || response.redirected ||
      !response.headers.get("content-type")?.includes("text/html")) return;

  const cache = await caches.open(SHELL_CACHE);
  const html = await response.clone().text();
  const assets = new Set([]);

  for (const match of html.matchAll(/(?:src|href)="([^"]+)"/g)) {
    const url = new URL(match[1], ORIGIN);
    if (isAsset(url)) assets.add(url.href);
  }

  const missing = [];
  for (const asset of assets) {
    if (!await cache.match(asset)) missing.push(asset);
  }

  if (missing.length > 0) await cache.addAll(missing);
  await cache.put("/", response);
}

self.addEventListener("install", (event) => {
  event.waitUntil(fetch("/", { cache: "reload" }).then(storeShell).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(Promise.all([
    self.clients.claim(),
    caches.keys().then((keys) => Promise.all(
      keys.filter((key) => key.startsWith("pomodoro-for-you-shell-") && key !== SHELL_CACHE)
        .map((key) => caches.delete(key)),
    )),
  ]));
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (url.origin !== ORIGIN || request.method !== "GET") return;

  if (request.mode === "navigate" && url.pathname === "/") {
    const network = fetch(request);
    event.waitUntil(network.then((response) => storeShell(response.clone())).catch(() => {}));
    event.respondWith(network.catch(async () => await caches.match("/") ?? Response.error()));
  } else if (isAsset(url)) {
    event.respondWith((async () => {
      const cache = await caches.open(SHELL_CACHE);
      const cached = await cache.match(request);
      if (cached) return cached;
      const response = await fetch(request);
      if (response.ok) await cache.put(request, response.clone());
      return response;
    })());
  }
});
