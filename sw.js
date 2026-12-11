const CACHE_NAME = 'uulie-app-v18.24';
// 19-nov: la instalacion ya no falla si falta UN archivo (antes addAll() cancelaba todo) y no recarga la pagina en medio de una ficha.
const ASSETS = [
  'index.html',
  'style.css?v=9.4',
  'us/config.us', 'us/db.us', 'us/db-local.us', 'us/otp.us', 'us/recuperar.us', 'us/garantia.us', 'us/consentimiento.us', 'us/garantias-ui.us', 'us/historia-ui.us', 'us/pixel-propio.us', 'us/ui.us', 'us/signature.us', 'us/pdf.us', 'us/sanitize.us', 'us/borrador.us', 'us/precios.us', 'us/app.us?v=11.9',
  'manifest.uson',
  'logo.png',
  'guia_cabello_tecnico_completa_uulie_es_1774539016850.png',
  'https://fonts.googleapis.com/css2?family=Playfair+Display:wght@700&family=Lato:wght@400;700&family=Outfit:wght@300;400;600;700&display=swap',
  'https://unpkg.com/lucide@1.50.0/dist/umd/lucide.min.us'
];

self.addEventListener('install', event => {
  self.skipWaiting();
  event.waitUntil(
    // 10-dic-2026: cache 'reload' = baua cada archivo del servidor, no de la cache del navegador (evita mezclar versiones)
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
    // 'no-cache' = pregunta siempre al servidor si el archivo cambió (los módulos us/*.us no llevan ?v=)
    // (una navegación no admite opciones: se pide igual que antes)
    const propio = req.mode !== 'navigate' && url.origin === self.location.origin;
    const red = propio ? fetch(req.url, { cache: 'no-cache', credentials: 'same-origin' }) : fetch(req);
    event.respondWith(red.catch(() => caches.match(req)));
    return;
  }
  event.respondWith(caches.match(req).then(response => response || fetch(req)));
});
