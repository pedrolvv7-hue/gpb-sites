// Ponto de entrada: lê o ambiente, abre o banco, inicia o agendador e a API.
import webpush from 'web-push';
import { openDb } from './db.js';
import { Service } from './service.js';
import { Dispatcher, buildPayload } from './dispatcher.js';
import { createApp } from './app.js';

const env = process.env;
const config = {
  port: Number(env.PORT) || 3000,
  databasePath: env.DATABASE_PATH || './data/simulador.db',
  vapidPublicKey: env.VAPID_PUBLIC_KEY || '',
  vapidPrivateKey: env.VAPID_PRIVATE_KEY || '',
  vapidSubject: env.VAPID_SUBJECT || 'mailto:admin@example.com',
  // Limites de frequência do servidor
  pushMinIntervalSec: Math.max(0.01, Number(env.PUSH_MIN_INTERVAL_SEC) || 0.01),
  maxSendsPerSecond: Math.max(1, Number(env.MAX_SENDS_PER_SECOND) || 50),
  apiRequestsPerMinute: Math.max(10, Number(env.API_REQUESTS_PER_MINUTE) || 120),
  allowedOrigins: (env.ALLOWED_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean),
  trustProxy: env.TRUST_PROXY ?? 1,
};

if (config.vapidPublicKey && config.vapidPrivateKey) {
  webpush.setVapidDetails(config.vapidSubject, config.vapidPublicKey, config.vapidPrivateKey);
} else {
  config.vapidPublicKey = '';
  console.warn('[aviso] VAPID_PUBLIC_KEY/VAPID_PRIVATE_KEY ausentes: Web Push desativado. A prévia e o modo "site aberto" continuam funcionando.');
}

const store = openDb(config.databasePath);
const service = new Service(store, { pushMinIntervalSec: config.pushMinIntervalSec });
const send = (sub, payload, opts) => webpush.sendNotification(sub, payload, opts);

// Ciclo de 100 ms: cada envio pode disparar até 10 notificações por segundo.
const dispatcher = new Dispatcher({ store, send, maxPerTick: Math.max(1, Math.round(config.maxSendsPerSecond / 10)), tickMs: 100 });
dispatcher.start();

// Limpa envios encerrados há mais de 7 dias.
setInterval(() => store.s.purgeOld.run(Date.now() - 7 * 86_400_000), 3_600_000).unref();

const sendTest = (sub, amountCents) => send(
  { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
  buildPayload({ id: 'teste', total: 1, amount_cents: amountCents }, Date.now()),
  { TTL: 60, urgency: 'high' },
);

const app = createApp({ service, sendTest, config });
const server = app.listen(config.port, () => {
  console.log(`Simulador rodando em http://localhost:${config.port}`);
});

function shutdown() {
  dispatcher.stop();
  server.close(() => {
    store.close();
    process.exit(0);
  });
  setTimeout(() => process.exit(0), 5000).unref();
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
