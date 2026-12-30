// These constants are supplied by build-sw.mjs. All optional URLs include
// content hashes, so an unchanged URL identifies an unchanged file.
const SHELL = "naf-shell-" + BUILD_ID,
  EXTRA = "naf-assets-" + BUILD_ID,
  SCOPE = self.registration.scope;
const urls = (paths) => paths.map((p) => new URL(p, SCOPE).href);
const core = urls(CORE_PATHS),
  extras = urls(OPTIONAL_PATHS);
const indexURL = new URL("index.html", SCOPE).href;
// The HTML has a stable URL across releases. Revalidate it when installing
// a new shell so its script and stylesheet always match the cached assets.
self.oninstall = (e) => e.waitUntil(install());
async function install() {
  const previous = self.registration.active ? await caches.keys() : [];
  try {
    if (previous.length) await upgrade(previous);
    const shell = await caches.open(SHELL);
    await Promise.all([
      shell.addAll(core.filter((url) => url !== indexURL)),
      cacheDocument(shell),
    ]);
  } catch (error) {
    // WebKit can reopen an empty cache after an interrupted installation.
    // Roll back only the caches created by this attempt. A new worker
    // script can legitimately share the active version's content hashes.
    for (const key of [SHELL, EXTRA])
      if (!previous.includes(key)) await caches.delete(key);
    throw error;
  }
}
// The visit to the Pages root already downloaded index.html. Reuse that
// response only if the browser verifies the exact digest for this release.
async function cacheDocument(shell) {
  const integrity = DOCUMENT_HASH;
  const doc = await fetch(SCOPE, {
    mode: "same-origin",
    cache: "only-if-cached",
    integrity,
  }).catch(() => null);
  if (doc?.ok) return shell.put(indexURL, doc);
  await shell.add(new Request(indexURL, { cache: "reload", integrity }));
}
async function fill(cache) {
  const have = new Set((await cache.keys()).map((request) => request.url));
  const missing = extras.filter((url) => !have.has(url));
  if (missing.length) await cache.addAll(missing);
}
async function upgrade(keys) {
  const name = keys.find((k) => k.startsWith("naf-assets-") && k !== EXTRA);
  if (!name) return;
  const previous = await caches.open(name);
  const current = await caches.open(EXTRA);
  const entries = await previous.keys();
  const urls = new Set(
    entries.map((r) => r.url).filter((url) => url.startsWith(SCOPE)),
  );
  // The previous release has the same number of fonts and a dictionary.
  // Finish replacement downloads before copying any old responses. A
  // partial cache must never trigger an automatic dictionary download.
  const complete =
    urls.size === extras.length && entries.some((r) => r.url.endsWith(".bin"));
  if (complete) {
    const changed = extras.filter((url) => !urls.has(url));
    if (changed.length) await current.addAll(changed);
  }
  await Promise.all(
    extras
      .filter((url) => urls.has(url))
      .map(async (url) => {
        const response = await previous.match(url, { ignoreVary: true });
        if (response) await current.put(url, response);
        else if (complete) await current.add(url);
      }),
  );
}
self.onactivate = (e) =>
  e.waitUntil(
    Promise.all([
      self.clients.claim(),
      caches
        .keys()
        .then((keys) =>
          Promise.all(
            keys
              .filter(
                (k) =>
                  (k.startsWith("naf-shell-") || k.startsWith("naf-assets-")) &&
                  k !== SHELL &&
                  k !== EXTRA,
              )
              .map((k) => caches.delete(k)),
          ),
        ),
    ]),
  );
async function asset(request, cacheName) {
  const hit = await caches.match(request, { cacheName, ignoreVary: true });
  if (hit) return hit;
  // A font may be absent without the optional pack. Let the browser use
  // its fallback face instead of rejecting the service worker fetch event.
  if (cacheName === EXTRA && self.navigator.onLine === false)
    return new Response(null, { status: 503 });
  const response = await fetch(request).catch(
    () => new Response(null, { status: 503 }),
  );
  if (response.ok)
    try {
      await (await caches.open(cacheName)).put(request, response.clone());
    } catch {}
  return response;
}
self.onmessage = (e) => {
  if (e.data !== "offline-pack") return;
  e.waitUntil(
    caches
      .open(EXTRA)
      .then(fill)
      .then(
        () => e.ports[0].postMessage(true),
        () => e.ports[0].postMessage(false),
      ),
  );
};
async function navigate(request) {
  const cached = await caches.match(indexURL, {
    cacheName: SHELL,
    ignoreVary: true,
  });
  if (cached && self.navigator.onLine === false) return cached;
  // Only reuse the matching shell within its advertised freshness window.
  // A query string, an update waiting to activate or an expired copy goes online.
  if (
    cached &&
    (request.url === SCOPE || request.url === indexURL) &&
    !self.registration.waiting
  ) {
    const policy = cached.headers.get("cache-control") || "";
    const lifetime = Number(/(?:^|,\s*)max-age=(\d+)/i.exec(policy)?.[1]);
    const age = Date.now() - Date.parse(cached.headers.get("date"));
    if (
      !/no-cache|no-store/i.test(policy) &&
      age >= 0 &&
      age < Math.min(lifetime, 600) * 1000
    )
      return cached;
  }
  try {
    return await fetch(request);
  } catch (error) {
    if (cached) return cached;
    throw error;
  }
}
self.onfetch = (e) => {
  const r = e.request;
  if (r.method !== "GET" || !r.url.startsWith(SCOPE)) return;
  if (r.mode === "navigate") e.respondWith(navigate(r));
  else if (core.includes(r.url)) e.respondWith(asset(r, SHELL));
  else if (extras.includes(r.url)) e.respondWith(asset(r, EXTRA));
};
