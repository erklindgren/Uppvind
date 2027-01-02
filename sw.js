// Lets Uppvind open with no connection, and refuses requests to any other server.
const APP = 'uppvind-app-31';
// The AI engine and models are large and never change under the same name.
// Raise this number when scripts/build.mjs moves to new versions.
const AI = 'uppvind-ai-1';

const SHELL = [
  './',
  'css/app.css',
  'js/app.js',
  'js/calendar.js',
  'js/camera.js',
  'js/depth.js',
  'js/energy.js',
  'js/stars.js',
  'js/sort.js',
  'js/sound.js',
  'js/sky.js',
  'js/scenery.js',
  'js/skyfx.js',
  'js/night.js',
  'js/ideas.js',
  'js/store.js',
  'js/theme.js',
  'js/formats.js',
  'js/ai.js',
  'js/ai-worker.js',
  'js/device.js',
  'fonts/alegreya-sans-latin-400-normal.woff2',
  'fonts/alegreya-sans-latin-500-normal.woff2',
  'fonts/alegreya-sans-latin-700-normal.woff2',
  'icon.svg',
  'icons/icon-192.png',
  'manifest.webmanifest',
];

self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(APP).then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: 'reload' })))));
});

self.addEventListener('activate', (e) =>
  e.waitUntil(
    (async () => {
      // Other apps can share this address, so only touch our own caches.
      for (const k of await caches.keys())
        if (k.startsWith('uppvind-') && k !== APP && k !== AI) await caches.delete(k);
      await self.clients.claim();
    })(),
  ),
);

async function put(name, req, res) {
  try {
    await (await caches.open(name)).put(req, res);
  } catch {
    // Storage is full. The app still works while connected.
  }
}

async function newest(e) {
  try {
    const res = await fetch(e.request);
    if (res.ok) e.waitUntil(put(APP, e.request, res.clone()));
    return res;
  } catch {
    const saved = await caches.match(e.request, { ignoreSearch: true });
    return saved || (e.request.mode === 'navigate' && (await caches.match('./'))) || Response.error();
  }
}

async function keep(e) {
  const saved = await caches.match(e.request);
  if (saved) return saved;
  const res = await fetch(e.request);
  if (res.status === 200) e.waitUntil(put(AI, e.request, res.clone()));
  return res;
}

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (!url.protocol.startsWith('http')) return;
  if (url.origin !== location.origin) {
    if (e.request.mode !== 'navigate') e.respondWith(Response.error());
    return;
  }
  const path = url.href.slice(self.registration.scope.length);
  if (e.request.method !== 'GET' || path.startsWith('downloads/')) return;
  e.respondWith(/^(vendor|models)\//.test(path) ? keep(e) : newest(e));
});
