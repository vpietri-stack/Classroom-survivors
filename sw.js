// App-update service worker (Classroom-survivors)
// Goal: defeat stale caches on devices that pin index.html/JS — especially
// iOS/Android home-screen "PWA" shortcuts that ignore Cache-Control: max-age.
//
// Strategy:
//  - Intercept every same-origin navigation + asset request and force a
//    network fetch with `cache: 'no-cache'` (revalidate each load). This makes
//    GitHub Pages' max-age irrelevant for these clients and guarantees the
//    newest HTML/JS/CSS is used.
//  - Activate immediately (skipWaiting + clients.claim) so a new sw.js takes
//    effect on the very next load, not after the next close.
//  - The SW file itself is registered with ?v=<APP_VERSION>, so a version bump
//    in index.html forces the browser to fetch and install the new worker.
//
// Note: media (images/audio/speech models) are NOT loaded via <script> tags
// and are fetched at runtime by the game; this worker applies the same
// no-cache revalidation to them too, which only costs a conditional 304 when
// they are unchanged — it does NOT force a full re-download of those large
// assets on every page view (the server still serves 304 + cached bytes).

const CACHE = 'cs-app-' + (self.registration ? '' : '');

self.addEventListener('install', () => {
  // Take over open pages immediately.
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  const url = new URL(req.url);

  // Only handle GET requests for our own origin (the game assets).
  if (req.method !== 'GET') return;
  if (url.origin !== self.location.origin) return;
  // The after-failure probe must use the browser's uncached network path,
  // not this worker's normal revalidation/fallback path.
  if (url.searchParams.get('bb_asset_probe') === '1' && /\.(?:js|css)$/.test(url.pathname)) return;

  // Retry a transient script/style response before the parser runs scripts
  // that depend on it. A network exception already has one cache fallback.
  const code = (req.destination === 'script' || req.destination === 'style') &&
    /\.(js|css)$/.test(url.pathname);
  event.respondWith(
    fetch(req, { cache: 'no-cache', redirect: 'follow' }).then(response => {
      const html = response.ok && /^text\/html\b/i.test(response.headers.get('content-type') || '');
      if (!code || (!html && response.status !== 408 && response.status < 500)) return response;
      return fetch(req, { cache: 'reload' }).catch(() => response).then(retry =>
        retry.ok && /^text\/html\b/i.test(retry.headers.get('content-type') || '') ? Response.error() : retry);
    }, () => fetch(req))
  );
});
