const CACHE = 'minha-central-v8';
const ARQUIVOS = ['./', 'index.html', 'estilo.css', 'app.js', 'dados.js', 'financas.js', 'fitness.js', 'conteudo.js', 'devocional.js', 'evolucao.js', 'sync.js', 'pin.js', 'grafico.js', 'manifest.webmanifest',
  'icone-180.png', 'icone-192.png', 'icone-512.png', 'fraunces.woff2', 'dm-sans.woff2'];

self.addEventListener('install', e => e.waitUntil(
  caches.open(CACHE).then(c => c.addAll(ARQUIVOS.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())));

self.addEventListener('activate', e => e.waitUntil(
  caches.keys()
    .then(ks => Promise.all(ks.filter(k => k.startsWith('minha-central-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim())));

// Rede primeiro, para receber atualizações; sem internet, usa a cópia salva.
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then(r => {
    if (r.ok) { const copia = r.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(e.request, copia))); }
    return r;
  }).catch(async () => (await caches.match(e.request, { ignoreSearch: true }))
    || (e.request.mode === 'navigate' && await caches.match('./')) || Response.error()));
});
