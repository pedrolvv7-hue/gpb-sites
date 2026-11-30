import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../server/db.js';
import { Service } from '../server/service.js';
import { Dispatcher, MAX_CONSECUTIVE_FAILURES } from '../server/dispatcher.js';
import { createApp } from '../server/app.js';

const SUB = { endpoint: 'https://push.example.com/abc', keys: { p256dh: 'BOrandomkeyvalue123', auth: 'authsecret12' } };
const quiet = { warn() {}, error() {} };

let clock, store, service, sent, failNext, dispatcher;
beforeEach(() => {
  clock = { t: 1_000_000 };
  const now = () => clock.t;
  store = openDb(':memory:');
  service = new Service(store, { now, pushMinIntervalSec: 10 });
  sent = [];
  failNext = [];
  const send = async (sub, payload) => {
    const err = failNext.shift();
    if (err) throw err;
    sent.push({ sub, payload: JSON.parse(payload) });
  };
  dispatcher = new Dispatcher({ store, send, now, maxPerTick: 50, logger: quiet });
});

function newClient() {
  const { clientId, token } = service.register(SUB);
  return service.authenticate(`Bearer ${clientId}.${token}`);
}

test('envia na ordem, respeitando o intervalo, e conclui', async () => {
  const sub = newClient();
  const job = service.createJob(sub, { total: 3, intervalValue: 10, intervalUnit: 'sec', amountCents: 29700 });
  await dispatcher.tick();
  assert.equal(sent.length, 1);
  assert.equal(sent[0].payload.body, 'Venda de R$ 297,00 realizada.');
  assert.equal(sent[0].payload.title, 'Venda aprovada!');
  clock.t += 5000;
  await dispatcher.tick();
  assert.equal(sent.length, 1, 'não envia antes do intervalo');
  clock.t += 5000;
  await dispatcher.tick();
  clock.t += 10000;
  await dispatcher.tick();
  clock.t += 10000;
  await dispatcher.tick();
  assert.equal(sent.length, 3);
  const view = service.current(sub);
  assert.equal(view.status, 'done');
  assert.equal(view.remaining, 0);
  assert.deepEqual(view.events.map((e) => e.seq), [3, 2, 1]);
  assert.equal(view.id, job.id);
});

test('não faz rajada depois de o servidor ficar parado', async () => {
  const sub = newClient();
  service.createJob(sub, { total: 100, intervalValue: 10, intervalUnit: 'sec', amountCents: 100 });
  await dispatcher.tick();
  clock.t += 3600_000; // 1 hora parado
  await dispatcher.tick();
  await dispatcher.tick();
  assert.equal(sent.length, 2);
});

test('pausar, continuar e cancelar', async () => {
  const sub = newClient();
  const job = service.createJob(sub, { total: 5, intervalValue: 10, intervalUnit: 'sec', amountCents: 100 });
  await dispatcher.tick();
  clock.t += 4000;
  const paused = service.control(sub, job.id, 'pause');
  assert.equal(paused.status, 'paused');
  assert.equal(paused.remainingMs, 6000);
  clock.t += 60_000;
  await dispatcher.tick();
  assert.equal(sent.length, 1, 'pausado não envia');
  const resumed = service.control(sub, job.id, 'resume');
  assert.equal(resumed.nextAt, clock.t + 6000);
  clock.t += 6000;
  await dispatcher.tick();
  assert.equal(sent.length, 2);
  service.control(sub, job.id, 'cancel');
  clock.t += 60_000;
  await dispatcher.tick();
  assert.equal(sent.length, 2);
  assert.throws(() => service.control(sub, job.id, 'resume'), /status "cancelled"/);
});

test('apenas um envio ativo por aparelho e validação no servidor', () => {
  const sub = newClient();
  assert.throws(() => service.createJob(sub, { total: 50001, intervalValue: 10, intervalUnit: 'sec', amountCents: 100 }), (e) => e.status === 422);
  assert.throws(() => service.createJob(sub, { total: 10, intervalValue: 2, intervalUnit: 'sec', amountCents: 100 }), (e) => e.status === 422 && Boolean(e.details.interval));
  service.createJob(sub, { total: 50000, intervalValue: 10, intervalUnit: 'sec', amountCents: 100 });
  assert.throws(() => service.createJob(sub, { total: 1, intervalValue: 10, intervalUnit: 'sec', amountCents: 100 }), (e) => e.status === 409);
});

test('inscrição expirada (410) encerra os envios', async () => {
  const sub = newClient();
  service.createJob(sub, { total: 5, intervalValue: 10, intervalUnit: 'sec', amountCents: 100 });
  failNext.push(Object.assign(new Error('Gone'), { statusCode: 410 }));
  await dispatcher.tick();
  const view = service.current(sub);
  assert.equal(view.status, 'failed');
  assert.match(view.lastError, /expirou/);
});

test('falhas temporárias usam espera crescente e param depois do limite', async () => {
  const sub = newClient();
  service.createJob(sub, { total: 5, intervalValue: 10, intervalUnit: 'sec', amountCents: 100 });
  for (let i = 0; i < MAX_CONSECUTIVE_FAILURES; i++) {
    failNext.push(Object.assign(new Error('boom'), { statusCode: 503 }));
    await dispatcher.tick();
    const v = service.current(sub);
    if (i < MAX_CONSECUTIVE_FAILURES - 1) {
      assert.equal(v.status, 'running');
      assert.equal(v.nextAt, clock.t + 2000 * 2 ** (i + 1));
      clock.t = v.nextAt;
    } else {
      assert.equal(v.status, 'failed');
    }
  }
  assert.equal(sent.length, 0);
});

test('429 respeita Retry-After', async () => {
  const sub = newClient();
  service.createJob(sub, { total: 5, intervalValue: 10, intervalUnit: 'sec', amountCents: 100 });
  failNext.push(Object.assign(new Error('slow down'), { statusCode: 429, headers: { 'retry-after': '120' } }));
  await dispatcher.tick();
  assert.equal(service.current(sub).nextAt, clock.t + 120_000);
});

test('limite global de envios por ciclo', async () => {
  dispatcher.maxPerTick = 3;
  for (let i = 0; i < 5; i++) {
    const { clientId, token } = service.register({ ...SUB, endpoint: `https://push.example.com/${i}` });
    const sub = service.authenticate(`Bearer ${clientId}.${token}`);
    service.createJob(sub, { total: 1, intervalValue: 10, intervalUnit: 'sec', amountCents: 100 });
  }
  await dispatcher.tick();
  assert.equal(sent.length, 3);
  await dispatcher.tick();
  assert.equal(sent.length, 5);
});

test('token inválido é recusado', () => {
  const { clientId } = service.register(SUB);
  assert.throws(() => service.authenticate(`Bearer ${clientId}.tokenerradotokenerrado`), (e) => e.status === 401);
  assert.throws(() => service.authenticate(''), (e) => e.status === 401);
});

test('API HTTP: fluxo completo', async () => {
  const config = { vapidPublicKey: 'BFakePublicKey', allowedOrigins: [], apiRequestsPerMinute: 1000, trustProxy: false };
  const app = createApp({ service, sendTest: async () => {}, config });
  const server = app.listen(0);
  const base = `http://127.0.0.1:${server.address().port}`;
  const call = async (path, opts = {}) => {
    const res = await fetch(base + path, { ...opts, headers: { 'Content-Type': 'application/json', ...(opts.headers || {}) } });
    return { status: res.status, body: await res.json().catch(() => null) };
  };
  try {
    const cfg = await call('/api/config');
    assert.equal(cfg.body.pushEnabled, true);
    assert.equal(cfg.body.limits.totalMax, 50000);

    assert.equal((await call('/api/subscriptions', { method: 'POST', body: '{"subscription":{"endpoint":"http://x"}}' })).status, 400);
    assert.equal((await call('/api/subscriptions', { method: 'POST', body: '{nope' })).status, 400);

    const reg = await call('/api/subscriptions', { method: 'POST', body: JSON.stringify({ subscription: SUB }) });
    assert.equal(reg.status, 201);
    const headers = { Authorization: `Bearer ${reg.body.token}` };

    assert.equal((await call('/api/jobs', { method: 'POST', body: '{}' })).status, 401);
    const bad = await call('/api/jobs', { method: 'POST', headers, body: JSON.stringify({ total: 0, intervalValue: 1, intervalUnit: 'sec', amountCents: 0 }) });
    assert.equal(bad.status, 422);
    assert.ok(bad.body.details.total && bad.body.details.amount && bad.body.details.interval);

    const created = await call('/api/jobs', { method: 'POST', headers, body: JSON.stringify({ total: 20, intervalValue: 1, intervalUnit: 'min', amountCents: 4990 }) });
    assert.equal(created.status, 201);
    const id = created.body.job.id;
    assert.equal((await call(`/api/jobs/${id}/pause`, { method: 'POST', headers })).body.job.status, 'paused');
    assert.equal((await call(`/api/jobs/${id}/resume`, { method: 'POST', headers })).body.job.status, 'running');
    assert.equal((await call(`/api/jobs/${id}/cancel`, { method: 'POST', headers })).body.job.status, 'cancelled');
    assert.equal((await call(`/api/jobs/${id}/cancel`, { method: 'POST', headers })).status, 409);
    const cur = await call('/api/jobs/current', { headers });
    assert.equal(cur.body.job.status, 'cancelled');
    assert.equal((await call('/api/subscriptions', { method: 'DELETE', headers })).status, 200);
    assert.equal((await call('/api/jobs/current', { headers })).status, 401);
    const sw = await fetch(base + '/sw.js');
    assert.equal(sw.status, 200);
    assert.equal(sw.headers.get('cache-control'), 'no-cache');
  } finally {
    server.close();
  }
});

test('Web Push com variação de valor', async () => {
  const sub = newClient();
  const job = service.createJob(sub, { total: 40, intervalValue: 10, intervalUnit: 'sec', amountsCents: [1990, 4790] });
  assert.deepEqual(job.amountsCents, [1990, 4790]);
  for (let i = 0; i < 40; i++) { await dispatcher.tick(); clock.t += 10_000; }
  assert.equal(sent.length, 40);
  let run = 0; let prev = null;
  for (const n of sent) {
    assert.ok([1990, 4790].includes(n.payload.data.amountCents));
    assert.match(n.payload.body, /^Venda de R\$ (19,90|47,90) realizada\.$/);
    run = n.payload.data.amountCents === prev ? run + 1 : 1;
    assert.ok(run <= 3, 'no máximo 3 iguais seguidos');
    prev = n.payload.data.amountCents;
  }
});
