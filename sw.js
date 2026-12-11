const CACHE_NAME = 'julie-app-v18.28';
// 19-nov: la instalacion ya no falla si falta UN archivo (antes addAll() cancelaba todo) y no recarga la pagina en medio de una ficha.
const ASSETS = [
  'index.html',
  'style.css?v=9.4',
  'js/config.js', 'js/db.js', 'js/db-local.js', 'js/otp.js', 'js/recuperar.js', 'js/garantia.js', 'js/consentimiento.js', 'js/garantias-ui.js', 'js/historia-ui.js', 'js/pixel-propio.js', 'js/ui.js', 'js/signature.js', 'js/pdf.js', 'js/precios.js', 'js/sanitize.js', 'js/borrador.js', 'js/app.js?v=12.2',
  'manifest.json',
  'logo.png',
  'guia_cabello_tecnico_completa_julie_es_1774539016850.png',
  'https://fonts.googleapis.com/css2?family=Playfair+Display:wght@700&family=Lato:wght@400;700&family=Outfit:wght@300;400;600;700&display=swap',
  'https://unpkg.com/lucide@1.50.0/dist/umd/lucide.min.js'
];

self.addEventListener('install', event => {
  self.skipWaiting();
  event.waitUntil(
    // 10-dic-2026: cache 'reload' = baja cada archivo del servidor, no de la cache del navegador (evita mezclar versiones)
    caches.open(CACHE_NAME).then(cache => Promise.allSettled(ASSETS.map(a => cache.add(new Request(a, { cache: 'reload' })))))
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    Promise.all([
      self.clients.claim(),
      caches.keys().then(keys => Promise.all(
        keys.filter(key => key !== CACHE_NAME).map(key => caches.delete(key))
      ))
    ])
  );
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // Nada de la base de datos ni de los archivos privados pasa por la cache
  if (url.hostname.endsWith('supabase.co')) return;
  if (req.headers.has('range')) return; // videos: que los sirva la red
  if (req.mode === 'navigate' || req.destination === 'style' || req.destination === 'script') {
    // 'no-cache' = pregunta siempre al servidor si el archivo cambió (los módulos js/*.js no llevan ?v=)
    // (una navegación no admite opciones: se pide igual que antes)
    const propio = req.mode !== 'navigate' && url.origin === self.location.origin;
    const red = propio ? fetch(req.url, { cache: 'no-cache', credentials: 'same-origin' }) : fetch(req);
    event.respondWith(red.catch(() => caches.match(req)));
    return;
  }
  event.respondWith(caches.match(req).then(response => response || fetch(req)));
});
