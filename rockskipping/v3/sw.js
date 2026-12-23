// Keeps a copy of the phone page on the phone, so it opens with no internet.
const CACHE = 'rockskipping-v3';
const PAGE = new URL('./', self.location).href;

async function savePage() {
  const response = await fetch(PAGE, { cache: 'no-cache' });
  if (!response.ok) throw new Error('page returned ' + response.status);
  await (await caches.open(CACHE)).put(PAGE, response);
}

self.addEventListener('install', (event) => event.waitUntil(savePage()));

self.addEventListener('fetch', (event) => {
  if (event.request.mode !== 'navigate') return;
  // The saved copy first: on Wi-Fi with no internet, asking the network can wait a long time.
  event.respondWith(caches.match(PAGE).then((saved) => saved || fetch(event.request)));
  event.waitUntil(savePage().catch(() => {})); // offline is normal; the saved copy stays
});
