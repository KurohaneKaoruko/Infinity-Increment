/* INFINITY // terminal — the production game lives entirely in one document.
 * One cache per mount point. Bump the version when changing offline assets. */
const ROOT = self.registration.scope;
const ENTRY = new URL("index.html", ROOT).href;
const PREFIX = "infinity-shell:" + ROOT + ":";
const CACHE = PREFIX + "v3";
const ASSETS = new Set([
  "manifest.webmanifest", "icon-192.png", "icon-512.png", "icon-maskable-512.png", "apple-touch-icon.png",
].map(name => new URL(name, ROOT).href));

// A host may redirect /index.html to the directory URL. A cached redirect
// response cannot be replayed as the answer to a manual-redirect navigation.
function asDocument(response) {
  return response.redirected ? new Response(response.body, {
    status: response.status, statusText: response.statusText, headers: response.headers,
  }) : response;
}

self.addEventListener("install", event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    const page = await fetch(ENTRY, { cache: "reload" });
    if (!page.ok) throw new Error("Game document unavailable");
    await cache.put(ENTRY, asDocument(page));
    // An optional icon missing from the host must not block offline play.
    await Promise.allSettled([...ASSETS].map(url => cache.add(new Request(url, { cache: "reload" }))));
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      const legacy = new URL(ROOT).pathname === "/" && ["infinity-shell-v1", "infinity-shell-v2"].includes(key);
      if (legacy || (key.startsWith(PREFIX) && key !== CACHE)) await caches.delete(key);
    }
    await self.clients.claim();
  })());
});

async function navigate(request) {
  let response;
  try {
    response = await fetch(request);
  } catch {
    // A disconnected network and a temporary server failure use the same fallback.
  }
  if (response?.ok && response.headers.get("content-type")?.includes("text/html")) {
    try {
      const cache = await caches.open(CACHE);
      await cache.put(ENTRY, asDocument(response.clone()));
    } catch {
      // Quota errors must not turn a successful online launch into a failure.
    }
  }
  if (response && response.status < 500) return response;
  return (await caches.match(ENTRY, { cacheName: CACHE })) ?? response ?? new Response("offline", { status: 503 });
}

self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  url.search = "";
  // Only handle this game's two launch URLs and its own asset list.
  // API requests and other applications on the origin always go to the network.
  if (request.mode === "navigate" && (url.href === ROOT || url.href === ENTRY)) {
    event.respondWith(navigate(request));
  } else if (ASSETS.has(url.href)) {
    event.respondWith(caches.match(url.href, { cacheName: CACHE }).then(hit => hit ?? fetch(request)));
  }
});
