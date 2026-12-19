// Service worker: guarda l'aplicació al navegador perquè funcioni sense internet.
//
// Com funciona:
//   - La primera vegada que s'obre la pàgina amb connexió, es descarreguen i
//     es guarden tots els fitxers de la llista APP_FILES.
//   - A partir d'aquí, cada petició es respon primer amb la còpia guardada, que
//     és instantània, i en paral·lel es demana la versió nova a la xarxa. Si n'hi
//     ha una de nova, es guarda per a la propera vegada.
//   - Les figures de les comparses no són a la llista perquè no sabem quines
//     existeixen. Es guarden automàticament la primera vegada que es carreguen.
//
// Quan es canviï la llista de fitxers, cal pujar el número de CACHE_NAME
// perquè els navegadors descartin la còpia antiga.

const CACHE_NAME = 'cursa-comparses-v9';

const APP_FILES = [
  './',
  './index.html',
  './styles.css',
  './app.js',
  './race.js',
  './config.js',
  './images.js',
  './plaza.js',
  './wake-lock.js',
  './manifest.webmanifest',
  './assets/camel.svg',
  './assets/carpa/carpa.png',
  './assets/carpa/carpa-color.png',
  './assets/marca/fmb-logo.svg',
  './assets/fonts/barlow-400.woff2',
  './assets/fonts/barlow-500.woff2',
  './assets/fonts/barlow-600.woff2',
  './assets/fonts/barlow-700.woff2',
  './assets/fonts/barlow-condensed-600.woff2',
  './assets/fonts/barlow-condensed-700.woff2',
  './assets/icons/icon-192.png',
  './assets/icons/icon-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(APP_FILES))
      .then(() => self.skipWaiting()),
  );
});

// Esborra les còpies de versions anteriors.
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then(names => Promise.all(names.filter(name => name !== CACHE_NAME).map(name => caches.delete(name))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;

  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    const cached = await cache.match(request, { ignoreSearch: true });

    const fresh = fetch(request)
      .then(response => {
        if (response.ok) cache.put(request, response.clone());
        return response;
      })
      .catch(() => null);

    if (cached) {
      // Deixem que la versió nova es guardi encara que ja hàgim respost.
      event.waitUntil(fresh);
      return cached;
    }
    return (await fresh) || Response.error();
  })());
});
