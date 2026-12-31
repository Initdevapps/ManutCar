const CACHE_NAME = 'manutcar-v11';
const ASSETS = [
  '/',
  '/index.html',
  '/css/base.css',
  '/css/tour.css',
  '/css/crescimento.css',
  '/js/utils.js',
  '/js/api.js',
  '/js/catalogo-veiculos.js',
  '/js/tco.js',
  '/js/csv-utils.js',
  '/js/pdf-loader.js',
  '/js/impostos-dados.js',
  '/js/impostos-uf.js',
  '/js/importador-ganhos.js',
  '/js/importador-docs.js',
  '/js/relatorio-pro.js',
  '/js/postos-gps.js',
  '/js/veiculos.js',
  '/js/abastecer.js',
  '/js/manutencao.js',
  '/js/ganhos.js',
  '/js/dashboard.js',
  '/js/crescimento.js',
  '/js/onboarding.js',
  '/js/cartao-digital.js',
  '/js/webauthn-client.js',
  '/js/app.js',
  '/manifest.json',
  '/icons/logo.svg',
  '/icons/icon-192.png',
  '/icons/icon-512.png'
];

// Install: pre-cache leve do App Shell (exclui /vendor/ e /tesseract/)
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(ASSETS))
      .then(() => self.skipWaiting())
  );
});

// Activate: remove caches antigos
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

// Fetch: Network First com fallback de cache para estaticos; nunca intercepta /api/*
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);

  if (url.origin !== self.location.origin) {
    return;
  }

  if (url.pathname.startsWith('/api/')) {
    return;
  }

  if (event.request.method !== 'GET') {
    return;
  }

  // Nao pre-cacheia assets pesados sob demanda (pdf.js / tesseract) nem painel Super-Admin
  if (
    url.pathname.startsWith('/vendor/') ||
    url.pathname.startsWith('/tesseract/') ||
    url.pathname === '/admin.html' ||
    url.pathname === '/js/admin.js' ||
    url.pathname === '/css/admin.css'
  ) {
    return;
  }

  event.respondWith(
    fetch(event.request)
      .then((response) => {
        if (response.ok && url.origin === self.location.origin) {
          const clone = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
        }
        return response;
      })
      .catch(() =>
        caches.match(event.request).then((cached) => {
          if (cached) return cached;
          if (event.request.mode === 'navigate') {
            return caches.match('/index.html');
          }
          return new Response('Offline', { status: 503 });
        })
      )
  );
});

self.addEventListener('message', (event) => {
  if (event.data === 'skipWaiting') {
    self.skipWaiting();
  }
});
