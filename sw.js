// On every shell change, bump RELEASE. User records live outside Cache Storage.
const RELEASE = '1.1.0';
const BASE = self.registration.scope;
const PREFIX = 'apteki-shell:' + new URL(BASE).pathname + ':';
const CACHE = PREFIX + RELEASE;
const assets = [
  'index.html',
  'style.css',
  'app.js',
  'art.js',
  'storage.js',
  'kazan.js',
  'manifest.webmanifest',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/maskable-512.png',
  'icons/apple-touch-icon.png',
].map((path) => new URL(path, BASE).href);

// Some WebKit profiles acknowledge Cache.put() without retaining the response.
// Keep the same versioned, public shell in IndexedDB when the cache cannot read it back.
let fallbackDB;
function openFallback() {
  if (!fallbackDB) {
    fallbackDB = new Promise((resolve, reject) => {
      const request = indexedDB.open(PREFIX + 'offline', 1);
      request.onupgradeneeded = () =>
        request.result.createObjectStore('shells');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }
  return fallbackDB;
}

async function writeFallback(entries) {
  const db = await openFallback();
  await new Promise((resolve, reject) => {
    const tx = db.transaction('shells', 'readwrite');
    const store = tx.objectStore('shells');
    for (const [url, entry] of entries) store.put(entry, CACHE + url);
    tx.oncomplete = resolve;
    tx.onabort = () => reject(tx.error);
  });
}

async function readFallback(url) {
  const db = await openFallback();
  const record = await new Promise((resolve, reject) => {
    const request = db
      .transaction('shells')
      .objectStore('shells')
      .get(CACHE + url);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  if (record) return new Response(record.bytes, { headers: record.headers });
}

async function discardPastFallbacks() {
  const db = await openFallback();
  await new Promise((resolve, reject) => {
    const tx = db.transaction('shells', 'readwrite');
    const cursor = tx.objectStore('shells').openCursor();
    cursor.onsuccess = () => {
      const row = cursor.result;
      if (!row) return;
      if (!row.key.startsWith(CACHE + BASE)) row.delete();
      row.continue();
    };
    tx.oncomplete = resolve;
    tx.onabort = () => reject(tx.error);
  });
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const entries = await Promise.all(
        assets.map(async (url) => {
          const response = await fetch(url, {
            cache: 'reload',
            mode: 'same-origin',
          });
          if (!response.ok) throw new Error('Incomplete application shell');
          return [url, response];
        }),
      );
      try {
        const cache = await caches.open(CACHE);
        for (const [url, response] of entries)
          await cache.put(url, response.clone());
        if ((await cache.keys()).length === entries.length) return;
      } catch {
        // Try the same static resources in the fallback store.
      }
      await writeFallback(
        await Promise.all(
          entries.map(async ([url, response]) => [
            url,
            {
              bytes: await response.arrayBuffer(),
              headers: [...response.headers],
            },
          ]),
        ),
      );
      if (!(await readFallback(assets[0])))
        throw new Error('Offline storage unavailable');
    })(),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys().catch(() => [])) {
        if (key.startsWith(PREFIX) && key !== CACHE) await caches.delete(key);
      }
      await discardPastFallbacks().catch(() => {});
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = event.request.url;
  const shell = url === BASE || url === assets[0];
  if (!shell && !assets.includes(url)) return;
  const resource = shell ? assets[0] : url;
  event.respondWith(
    (async () => {
      const cached = await caches
        .open(CACHE)
        .then((cache) => cache.match(resource))
        .catch(() => null);
      return (
        cached ||
        (await readFallback(resource).catch(() => null)) ||
        fetch(event.request)
      );
    })(),
  );
});
