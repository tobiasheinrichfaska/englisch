// Service worker of englisch. It keeps NOTHING: no cache, no copy of the page (on purpose).
//
// Why it exists: Chrome's own install offer (the prompt on Android) still needs a service worker
// whose fetch handler is not empty — Chrome ignores an empty one; installing from the ⋮ menu works
// without a worker since Chrome 108. The iPad (Safari „Zum Home-Bildschirm“) needs none, but runs
// this one as well.
//
// Why it keeps nothing: an old version must never linger — a copy of the page could keep an installed
// app on a stale version for weeks. There is no offline start: the page always comes from the
// network; without network the browser shows its normal offline error.
//
// The page itself (a navigation) is fetched from the network here, unchanged. Every other request —
// the MP3 files with their range requests, manifest, icons — is left to the browser, exactly as
// without a worker. tests/build/sw.test.ts fails as soon as this worker stores or serves a copy.

self.addEventListener('install', () => {
  // A changed sw.js takes over at once instead of waiting until every window of the app is closed.
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', (event) => {
  if (event.request.mode !== 'navigate') return;
  event.respondWith(fetch(event.request));
});
