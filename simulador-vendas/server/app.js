// API HTTP + arquivos estáticos da PWA.
import express from 'express';
import { fileURLToPath } from 'node:url';
import { HttpError } from './service.js';
import { LIMITS, MODE_MIN_INTERVAL_SEC } from '../public/shared/rules.js';

const PUBLIC_DIR = fileURLToPath(new URL('../public/', import.meta.url));

/** Limitador simples por IP (janela deslizante em memória). */
function rateLimit({ windowMs, max, now = Date.now }) {
  const hits = new Map();
  setInterval(() => {
    const t = now();
    for (const [k, arr] of hits) if (!arr.length || arr[arr.length - 1] < t - windowMs) hits.delete(k);
  }, windowMs).unref();
  return (req, res, next) => {
    const t = now();
    const key = req.ip;
    const arr = (hits.get(key) || []).filter((x) => x > t - windowMs);
    if (arr.length >= max) {
      res.set('Retry-After', String(Math.ceil(windowMs / 1000)));
      return res.status(429).json({ error: 'Muitas requisições. Aguarde um pouco e tente de novo.' });
    }
    arr.push(t);
    hits.set(key, arr);
    next();
  };
}

export function createApp({ service, sendTest, config }) {
  const app = express();
  app.disable('x-powered-by');
  if (config.trustProxy) app.set('trust proxy', config.trustProxy);

  // CORS: necessário apenas quando a interface é publicada em outro domínio.
  app.use('/api', (req, res, next) => {
    const origin = req.headers.origin;
    if (origin && config.allowedOrigins.includes(origin)) {
      res.set('Access-Control-Allow-Origin', origin);
      res.set('Vary', 'Origin');
      res.set('Access-Control-Allow-Headers', 'Content-Type, Authorization');
      res.set('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
    }
    if (req.method === 'OPTIONS') return res.sendStatus(204);
    res.set('Cache-Control', 'no-store');
    next();
  });
  app.use('/api', express.json({ limit: '8kb' }));
  app.use('/api', rateLimit({ windowMs: 60_000, max: config.apiRequestsPerMinute }));

  const auth = (req, _res, next) => {
    req.sub = service.authenticate(req.headers.authorization);
    next();
  };

  app.get('/healthz', (_req, res) => res.json({ ok: true }));

  app.get('/api/config', (_req, res) => {
    res.json({
      pushEnabled: Boolean(config.vapidPublicKey),
      vapidPublicKey: config.vapidPublicKey || null,
      limits: {
        totalMax: LIMITS.totalMax,
        minIntervalSec: { ...MODE_MIN_INTERVAL_SEC, push: service.pushMinIntervalSec },
      },
    });
  });

  app.post('/api/subscriptions', (req, res) => {
    if (!config.vapidPublicKey) throw new HttpError(503, 'Web Push não configurado no servidor (faltam as chaves VAPID).');
    const { clientId, token } = service.register(req.body?.subscription);
    res.status(201).json({ token: `${clientId}.${token}` });
  });

  app.post('/api/subscriptions/renew', auth, (req, res) => {
    service.renew(req.sub.id, req.body?.subscription);
    res.json({ ok: true });
  });

  app.delete('/api/subscriptions', auth, (req, res) => {
    service.unregister(req.sub);
    res.json({ ok: true });
  });

  const testLimiter = rateLimit({ windowMs: 10_000, max: 2 });
  app.post('/api/test', testLimiter, auth, (req, res, next) => {
    const amountCents = Number(req.body?.amountCents);
    const valid = Number.isInteger(amountCents) && amountCents > 0 && amountCents <= LIMITS.amountMaxCents;
    sendTest(req.sub, valid ? amountCents : 29700).then(() => res.json({ ok: true }), next);
  });

  app.post('/api/jobs', auth, (req, res) => {
    const { total, intervalValue, intervalUnit, amountCents, amountsCents, instant } = req.body || {};
    res.status(201).json({ job: service.createJob(req.sub, { total, intervalValue, intervalUnit, amountCents, amountsCents, instant }), serverNow: Date.now() });
  });

  app.get('/api/jobs/current', auth, (req, res) => {
    res.json({ job: service.current(req.sub, Number(req.query.history ?? 50)), serverNow: Date.now() });
  });

  app.post('/api/jobs/:id/:action(pause|resume|cancel)', auth, (req, res) => {
    res.json({ job: service.control(req.sub, req.params.id, req.params.action), serverNow: Date.now() });
  });

  app.post('/api/jobs/cancel-all', auth, (req, res) => {
    res.json({ cancelled: service.cancelAll(req.sub) });
  });

  app.use('/api', (_req, res) => res.status(404).json({ error: 'Rota não encontrada.' }));

  // Arquivos da PWA. O service worker não pode ficar em cache longo.
  app.use(express.static(PUBLIC_DIR, {
    setHeaders(res, path) {
      if (/sw\.js$|\.html$|manifest\.webmanifest$|config\.js$/.test(path)) res.set('Cache-Control', 'no-cache');
      if (path.endsWith('.webmanifest')) res.set('Content-Type', 'application/manifest+json');
    },
  }));

  // Tratamento de erros: sempre JSON em português, sem vazar detalhes internos.
  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, _next) => {
    if (err instanceof HttpError) {
      return res.status(err.status).json({ error: err.message, details: err.details });
    }
    if (err?.type === 'entity.parse.failed' || err?.type === 'entity.too.large') {
      return res.status(400).json({ error: 'Corpo da requisição inválido.' });
    }
    if (err?.statusCode === 404 || err?.statusCode === 410) {
      return res.status(410).json({ error: 'A inscrição deste aparelho expirou. Ative as notificações novamente.' });
    }
    console.error('[api]', err);
    res.status(500).json({ error: 'Erro interno. Tente novamente.' });
  });

  return app;
}
