const CACHE = 'swc-central-v29';
const SHELL = ['/', '/index.html', '/style.css', '/app.js', '/fonts/dmsans.woff', '/js/api.js', '/js/aovivo.js', '/js/auth.js', '/js/caixa.js', '/js/calculadora.js', '/js/catalogo.js', '/js/contas.js', '/js/core.js', '/js/equipe.js', '/js/estoque.js', '/js/graficos.js', '/js/inicio.js', '/js/metas.js', '/js/pedidos.js', '/js/relatorios.js', '/js/rotas.js', '/js/shell.js', '/js/socios.js', '/js/gasto.js', '/js/assinaturas.js', '/js/calendario.js', '/js/comprovante.js', '/js/fechamento.js', '/js/busca.js', '/js/produtos.js', '/js/cupons.js', '/js/ui.js', '/js/versao.js', '/manifest.webmanifest', '/favicon.png', '/apple-touch-icon.png', '/assets/swc-emblema-160.webp', '/assets/swamp-chill-lettering.webp', '/assets/swc-raiz.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/api/')) return;
  // a hospedagem manda guardar .js/.css por 7 dias: pede sempre a versão atual (revalida pelo ETag, sem baixar de novo se não mudou)
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then(r => { const c = r.clone(); caches.open(CACHE).then(x => x.put(e.request, c)); return r; }).catch(() => caches.match(e.request).then(r => r || caches.match('/index.html'))));
});

// notificações (Web Push)
self.addEventListener('push', e => {
  let d = {}; try { d = e.data ? e.data.json() : {}; } catch { d = { titulo: 'SWC Central', corpo: e.data ? e.data.text() : '' }; }
  e.waitUntil(self.registration.showNotification(d.titulo || 'SWC Central', { body: d.corpo || '', icon: '/icon-512.png', badge: '/apple-touch-icon.png', data: { url: d.url || '/' }, tag: d.tag || undefined }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = new URL(e.notification.data?.url || '/', self.location.origin).href;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(cs => {
    const c = cs.find(x => x.url.startsWith(self.location.origin));
    if (c) { c.navigate(url).catch(() => {}); return c.focus(); }
    return self.clients.openWindow(url);
  }));
});
