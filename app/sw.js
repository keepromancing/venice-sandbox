// Keeps the page working without a connection, and takes what other apps share with it.
const PAGE = ['./', 'manifest.webmanifest', 'icon-192.png', '../venice-sandbox.user.js'];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open('page').then((cache) => cache.addAll(PAGE)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const { origin, pathname } = new URL(request.url);
  if (request.method === 'POST' && pathname.endsWith('/share')) event.respondWith(takeShared(request));
  else if (request.method === 'GET' && origin === location.origin) event.respondWith(load(event, request));
});

// The newest version if there's a connection, otherwise the last one
async function load(event, request) {
  try {
    const response = await fetch(request);
    if (response.ok) {
      const copy = response.clone();
      event.waitUntil(caches.open('page').then((cache) => cache.put(request, copy)));
    }
    return response;
  } catch (error) {
    const kept = await caches.match(request, { ignoreSearch: true });
    if (kept) return kept;
    throw error;
  }
}

// Android's share menu sends a form. The page picks the text up from the cache.
async function takeShared(request) {
  const form = await request.formData();
  const files = await Promise.all(form.getAll('files').map((file) => file.text()));
  const text = [form.get('text') || (files.length ? '' : form.get('title')), ...files].filter(Boolean).join('\n\n');
  const cache = await caches.open('shared');
  await cache.put('text', new Response(text));
  return Response.redirect('./?shared', 303);
}
