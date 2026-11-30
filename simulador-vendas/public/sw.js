// Service worker: cache do app (funciona offline), recebimento de Web Push e cliques.
const VERSION = 'v1.5.0';
const SHELL_CACHE = `simulador-shell-${VERSION}`;
const SHELL = [
  '/', '/index.html', '/styles.css', '/app.js', '/config.js', '/shared/rules.js', '/manifest.webmanifest',
  '/icons/cakto-192.png', '/icons/cakto-96.png', '/icons/cakto-32.png', '/icons/badge-96.png', '/icons/generic-192.png', '/sounds/venda.mp3',
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(SHELL_CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k.startsWith('simulador-shell-') && k !== SHELL_CACHE).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

// Rede primeiro (para receber atualizações); cache como reserva quando estiver offline.
self.addEventListener('fetch', (event) => {
  const req = event.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/api/') || url.pathname.startsWith('/__meta/')) return;
  event.respondWith((async () => {
    try {
      const res = await fetch(req);
      if (res.ok) {
        const copy = res.clone();
        caches.open(SHELL_CACHE).then((c) => c.put(req, copy)).catch(() => {});
      }
      return res;
    } catch {
      const cached = await caches.match(req, { ignoreSearch: true });
      if (cached) return cached;
      if (req.mode === 'navigate') return caches.match('/index.html');
      return Response.error();
    }
  })());
});

self.addEventListener('push', (event) => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch { data = { body: event.data?.text() }; }
  const title = data.title || 'Venda aprovada!';
  const options = {
    body: data.body || 'Nova venda realizada.',
    icon: data.icon || '/icons/cakto-192.png',
    badge: data.badge || '/icons/badge-96.png',
    tag: data.tag,
    timestamp: Date.now(),
    data: data.data || { url: '/' },
    silent: false, // som padrão do sistema (som personalizado não é suportado)
  };
  event.waitUntil((async () => {
    const clients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    // Com o app aberto na tela e o som de venda ligado, a página toca o som da venda:
    // a notificação do sistema vai silenciosa para os dois sons não se misturarem.
    const visible = clients.some((c) => c.visibilityState === 'visible');
    if (visible && (await readPrefs()).sound !== false) options.silent = true;
    // Toda mensagem push precisa exibir uma notificação (exigência dos navegadores).
    await self.registration.showNotification(title, options);
    for (const c of clients) c.postMessage({ type: 'push-received', data: options.data });
  })());
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = new URL(event.notification.data?.url || '/', self.location.origin).href;
  event.waitUntil((async () => {
    const clients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const existing = clients.find((c) => c.url.startsWith(self.location.origin));
    if (existing) return existing.focus();
    return self.clients.openWindow(target);
  })());
});

// O navegador pode trocar a inscrição de push; avisamos o servidor para não perder os envios.
self.addEventListener('pushsubscriptionchange', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open('simulador-meta');
    const res = await cache.match('/__meta/token');
    if (!res) return;
    const { token, apiBase, vapid } = await res.json();
    const key = event.oldSubscription?.options?.applicationServerKey || urlBase64ToUint8Array(vapid);
    const sub = event.newSubscription || await self.registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
    await fetch(`${apiBase || ''}/api/subscriptions/renew`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ subscription: sub.toJSON() }),
    });
  })());
});

async function readPrefs() {
  try {
    const res = await (await caches.open('simulador-meta')).match('/__meta/prefs');
    return res ? await res.json() : {};
  } catch { return {}; }
}

function urlBase64ToUint8Array(base64) {
  const padding = '='.repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}
