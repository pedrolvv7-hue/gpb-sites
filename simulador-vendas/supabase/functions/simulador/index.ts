// Edge Function do Supabase: API do simulador + disparo dos Web Push.
// O pg_cron chama POST /dispatch (com segredo) quando há envios vencidos.
// rules.js é uma cópia de public/shared/rules.js (gerada por scripts/deploy-supabase.mjs).
import postgres from 'npm:postgres@3.4.5';
import webpush from 'npm:web-push@3.6.7';
import { LIMITS, NOTIFICATION, MODE_MIN_INTERVAL_SEC, notificationBody, validateSettings, pickAmount } from './rules.js';

const env = (k: string, d = '') => Deno.env.get(k) ?? d;
const VAPID_PUBLIC = env('VAPID_PUBLIC_KEY');
const VAPID_PRIVATE = env('VAPID_PRIVATE_KEY');
const DISPATCH_SECRET = env('DISPATCH_SECRET');
const PUSH_MIN_INTERVAL_SEC = Math.max(0.01, Number(env('PUSH_MIN_INTERVAL_SEC', '0.01')) || 0.01);
// Limite de entrega por aparelho: mesmo com intervalo de 10 ms, o servidor espaça os envios
// para não ser bloqueado pelos serviços de push (Apple, Google). Configurável.
const MAX_PUSH_PER_SECOND = Math.min(100, Math.max(1, Number(env('MAX_PUSH_PER_SECOND', '50')) || 50));
const CONCURRENCY = 10; // envios simultâneos por aparelho
const SPACING_MS = Math.ceil(1000 / MAX_PUSH_PER_SECOND);
const MAX_PER_DISPATCH = Math.max(1, Number(env('MAX_SENDS_PER_DISPATCH', '100')) || 100);
const ALLOWED_ORIGINS = env('ALLOWED_ORIGINS').split(',').map((s) => s.trim()).filter(Boolean);
const HISTORY_KEEP = 100;
const MAX_FAILURES = 5;
const LOOKAHEAD_MS = 5000;

if (VAPID_PUBLIC && VAPID_PRIVATE) webpush.setVapidDetails(env('VAPID_SUBJECT', 'mailto:admin@example.com'), VAPID_PUBLIC, VAPID_PRIVATE);

const sql = postgres(env('SUPABASE_DB_URL'), { max: 3, prepare: false, idle_timeout: 20 });

class HttpError extends Error {
  constructor(public status: number, message: string, public details?: unknown) { super(message); }
}

// ---------- utilidades ----------
async function sha256(s: string) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
function randomToken() {
  const b = crypto.getRandomValues(new Uint8Array(24));
  return btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function safeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

function validateSubscription(sub: any) {
  const endpoint = sub?.endpoint, p256dh = sub?.keys?.p256dh, auth = sub?.keys?.auth;
  let url: URL | null = null;
  try { url = new URL(endpoint); } catch { /* inválido */ }
  if (!url || url.protocol !== 'https:' || endpoint.length > 2048) throw new HttpError(400, 'Inscrição de push inválida (endpoint).');
  const b64 = /^[A-Za-z0-9_\-+/=]{8,256}$/;
  if (!b64.test(p256dh || '') || !b64.test(auth || '')) throw new HttpError(400, 'Inscrição de push inválida (chaves).');
  return { endpoint, p256dh, auth };
}

const JOB_COLS = sql`id, status, total, sent, interval_ms, amount_cents, amounts, remaining_ms, failures, last_error,
  extract(epoch from next_at)::float8 * 1000 as next_at,
  extract(epoch from created_at)::float8 * 1000 as created_at,
  extract(epoch from updated_at)::float8 * 1000 as updated_at`;

function jobView(j: any, events: any[] = []) {
  if (!j) return null;
  return {
    id: j.id, status: j.status, total: j.total, sent: j.sent, remaining: j.total - j.sent,
    intervalMs: j.interval_ms, amountCents: j.amount_cents, amountsCents: j.amounts || [j.amount_cents],
    nextAt: j.next_at == null ? null : Math.round(j.next_at), remainingMs: j.remaining_ms,
    failures: j.failures, lastError: j.last_error, createdAt: Math.round(j.created_at), updatedAt: Math.round(j.updated_at),
    events: events.map((e) => ({ seq: e.seq, amountCents: e.amount_cents, sentAt: Math.round(e.sent_at) })),
  };
}

function payload(job: { id: string; total: number; amount_cents: number }, seq: number, amountCents = job.amount_cents) {
  return JSON.stringify({
    title: NOTIFICATION.title,
    body: notificationBody(amountCents),
    icon: NOTIFICATION.icon,
    badge: NOTIFICATION.badge,
    tag: `venda-${job.id}-${seq}`,
    data: { jobId: job.id, seq, total: job.total, amountCents, url: '/' },
  });
}

async function authenticate(req: Request) {
  const m = /^Bearer\s+([0-9a-f-]{36})\.([A-Za-z0-9_-]{16,64})$/.exec(req.headers.get('authorization') || '');
  if (!m) throw new HttpError(401, 'Ative as notificações neste aparelho antes de usar o envio pelo servidor.');
  const [sub] = await sql`select * from simulador.subscriptions where id = ${m[1]}`;
  if (!sub || !safeEqual(sub.token_hash, await sha256(m[2]))) throw new HttpError(401, 'Credencial inválida ou expirada. Ative as notificações novamente.');
  return sub;
}

async function current(subId: string, limit = 50) {
  const [job] = await sql`select ${JOB_COLS} from simulador.jobs where subscription_id = ${subId}
    order by (status in ('running','paused')) desc, created_at desc limit 1`;
  if (!job) return null;
  const events = await sql`select seq, amount_cents, extract(epoch from sent_at)::float8 * 1000 as sent_at
    from simulador.events where job_id = ${job.id} order by seq desc limit ${Math.min(100, Math.max(0, limit))}`;
  return jobView(job, events);
}

// ---------- disparo ----------
async function dispatch() {
  // Reserva, para cada envio vencido, as notificações dos próximos 5 s (um "lote").
  // locked_until impede que duas execuções processem o mesmo envio ao mesmo tempo.
  const due = await sql`
    with d as (
      select j.id from simulador.jobs j join simulador.subscriptions s on s.id = j.subscription_id
      where j.status = 'running' and s.active
        and j.next_at <= now() + ${LOOKAHEAD_MS + ' milliseconds'}::interval
        and (j.locked_until is null or j.locked_until < now())
      order by j.next_at limit ${MAX_PER_DISPATCH} for update of j skip locked
    ),
    c as (
      select j.id, greatest(j.next_at, now()) as base, greatest(j.interval_ms, ${SPACING_MS})::float8 as eff, j.total - j.sent as left_
      from simulador.jobs j join d on d.id = j.id
    ),
    n as (
      select c.*, least(c.left_, floor(extract(epoch from (now() + ${LOOKAHEAD_MS + ' milliseconds'}::interval - c.base)) * 1000 / c.eff)::int + 1) as cnt
      from c
    )
    update simulador.jobs j set
      next_at = n.base + make_interval(secs => n.cnt * n.eff / 1000.0),
      locked_until = now() + interval '120 seconds',
      updated_at = now()
    from n, simulador.subscriptions s
    where j.id = n.id and s.id = j.subscription_id
    returning j.id, j.subscription_id, j.total, j.sent, j.amount_cents, j.amounts, j.last_amount, j.repeat_count, j.failures, j.interval_ms,
      extract(epoch from n.base)::float8 * 1000 as base_ms, n.eff, n.cnt,
      s.endpoint, s.p256dh, s.auth`;
  await Promise.allSettled(due.map((job: any) => runBatch(job)));
  return due.length;
}

async function runBatch(job: any) {
  // Sorteia os valores do lote antes, mantendo a regra de no máximo 3 iguais seguidos.
  const amounts: number[] = job.amounts?.length ? job.amounts : [job.amount_cents];
  let last: number | null = job.last_amount;
  let repeat: number = job.repeat_count || 0;
  const picks: number[] = [];
  for (let k = 0; k < job.cnt; k++) {
    const p = pickAmount(amounts, last, repeat);
    picks.push(p.amount); last = p.amount; repeat = p.repeat;
  }
  // Os envios saem no horário de cada um, com até CONCURRENCY em andamento ao mesmo tempo
  // (necessário no modo instantâneo, quando o intervalo é menor que o tempo de resposta da Apple/Google).
  const inflight = new Set<Promise<void>>();
  let stop = false;
  try {
    for (let k = 0; k < job.cnt && !stop; k++) {
      const wait = job.base_ms + k * job.eff - Date.now();
      if (wait > 0) await new Promise((r) => setTimeout(r, Math.min(wait, LOOKAHEAD_MS + 1000)));
      if (k % 10 === 0) {
        const [still] = await sql`select status from simulador.jobs where id = ${job.id}`;
        if (still?.status !== 'running') break; // pausado/cancelado durante o lote
      }
      while (inflight.size >= CONCURRENCY) await Promise.race(inflight);
      if (stop) break;
      const seq = job.sent + k + 1;
      const amount = picks[k];
      const p: Promise<void> = webpush.sendNotification(
        { endpoint: job.endpoint, keys: { p256dh: job.p256dh, auth: job.auth } },
        payload(job, seq, amount),
        { TTL: Math.max(60, Math.min(3600, Math.round(job.interval_ms / 1000))), urgency: 'high' },
      ).then(async () => {
        await sql.begin(async (tx: any) => {
          await tx`update simulador.jobs set sent = greatest(sent, ${seq}), failures = 0, last_error = null, updated_at = now() where id = ${job.id}`;
          await tx`insert into simulador.events (job_id, seq, amount_cents) values (${job.id}, ${seq}, ${amount}) on conflict do nothing`;
          if (seq > HISTORY_KEEP && seq % 20 === 0) await tx`delete from simulador.events where job_id = ${job.id} and seq <= ${seq - HISTORY_KEEP}`;
        });
      }, async (err: any) => {
        if (!stop) { stop = true; await handleError(job, err); }
      }).finally(() => { inflight.delete(p); });
      inflight.add(p);
    }
    await Promise.allSettled([...inflight]);
    await sql`update simulador.jobs set status = 'done', next_at = null, updated_at = now()
      where id = ${job.id} and sent >= total and status in ('running','paused')`;
  } finally {
    await sql`update simulador.jobs set locked_until = null, last_amount = ${last}, repeat_count = ${repeat} where id = ${job.id}`;
  }
}

async function handleError(job: any, err: any) {
  const code = err?.statusCode;
  if (code === 404 || code === 410) {
    await sql`update simulador.subscriptions set active = false, updated_at = now() where id = ${job.subscription_id}`;
    await sql`update simulador.jobs set status = 'failed', next_at = null, updated_at = now(),
      last_error = 'A inscrição de notificações deste aparelho expirou. Ative novamente.'
      where subscription_id = ${job.subscription_id} and status in ('running','paused')`;
    return;
  }
  if (code === 400 || code === 403 || code === 413) {
    await sql`update simulador.jobs set status = 'failed', next_at = null, updated_at = now(),
      last_error = ${`O serviço de push recusou o envio (HTTP ${code}). Verifique as chaves VAPID.`}
      where id = ${job.id} and status in ('running','paused')`;
    return;
  }
  const failures = job.failures + 1;
  const msg = code === 429
    ? 'O serviço de push limitou a frequência (HTTP 429). Tentando novamente mais tarde.'
    : `Falha temporária ao enviar${code ? ` (HTTP ${code})` : ''}: ${String(err?.message || err).slice(0, 160)}`;
  if (failures >= MAX_FAILURES) {
    await sql`update simulador.jobs set status = 'failed', next_at = null, updated_at = now(),
      last_error = ${`${msg} Envio interrompido após ${failures} falhas seguidas.`} where id = ${job.id} and status in ('running','paused')`;
  } else {
    const retryAfter = Number(err?.headers?.['retry-after']);
    const backoff = retryAfter > 0 ? Math.min(retryAfter, 3600) * 1000 : Math.min(300_000, 2000 * 2 ** failures);
    await sql`update simulador.jobs set failures = ${failures}, last_error = ${msg}, updated_at = now(),
      next_at = now() + ${backoff + ' milliseconds'}::interval where id = ${job.id} and status = 'running'`;
  }
}

// ---------- rotas ----------
async function route(req: Request, path: string): Promise<{ status?: number; body: unknown }> {
  const method = req.method;
  // Corpo vazio (pausar, continuar, cancelar) é aceito como {}; só JSON malformado é recusado.
  let body: any = null;
  if (method === 'POST') {
    const text = await req.text();
    try { body = text.trim() ? JSON.parse(text) : {}; } catch { throw new HttpError(400, 'Corpo da requisição inválido.'); }
  }

  if (path === '/dispatch' && method === 'POST') {
    if (!DISPATCH_SECRET || !safeEqual(req.headers.get('x-dispatch-secret') || '', DISPATCH_SECRET)) throw new HttpError(403, 'Proibido.');
    return { body: { processed: await dispatch() } };
  }
  if (path === '/healthz') return { body: { ok: true } };

  if (path === '/api/config' && method === 'GET') {
    return { body: {
      pushEnabled: Boolean(VAPID_PUBLIC && VAPID_PRIVATE),
      vapidPublicKey: VAPID_PUBLIC || null,
      limits: { totalMax: LIMITS.totalMax, minIntervalSec: { ...MODE_MIN_INTERVAL_SEC, push: PUSH_MIN_INTERVAL_SEC }, maxPushPerSecond: MAX_PUSH_PER_SECOND },
    } };
  }

  if (path === '/api/subscriptions' && method === 'POST') {
    if (!VAPID_PUBLIC) throw new HttpError(503, 'Web Push não configurado no servidor.');
    const { endpoint, p256dh, auth } = validateSubscription(body?.subscription);
    const token = randomToken();
    const hash = await sha256(token);
    const [row] = await sql`insert into simulador.subscriptions (endpoint, p256dh, auth, token_hash)
      values (${endpoint}, ${p256dh}, ${auth}, ${hash})
      on conflict (endpoint) do update set p256dh = excluded.p256dh, auth = excluded.auth, token_hash = excluded.token_hash, active = true, updated_at = now()
      returning id`;
    return { status: 201, body: { token: `${row.id}.${token}` } };
  }

  const sub = await authenticate(req);

  if (path === '/api/subscriptions/renew' && method === 'POST') {
    const { endpoint, p256dh, auth } = validateSubscription(body?.subscription);
    await sql`delete from simulador.subscriptions where endpoint = ${endpoint} and id <> ${sub.id}`;
    await sql`update simulador.subscriptions set endpoint = ${endpoint}, p256dh = ${p256dh}, auth = ${auth}, active = true, updated_at = now() where id = ${sub.id}`;
    return { body: { ok: true } };
  }
  if (path === '/api/subscriptions' && method === 'DELETE') {
    await sql`delete from simulador.subscriptions where id = ${sub.id}`;
    return { body: { ok: true } };
  }
  if (path === '/api/test' && method === 'POST') {
    const a = Number(body?.amountCents);
    const amount = Number.isInteger(a) && a > 0 && a <= LIMITS.amountMaxCents ? a : 29700;
    try {
      await webpush.sendNotification({ endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
        payload({ id: 'teste', total: 1, amount_cents: amount }, Date.now()), { TTL: 60, urgency: 'high' });
    } catch (e: any) {
      if (e?.statusCode === 404 || e?.statusCode === 410) {
        await sql`update simulador.subscriptions set active = false where id = ${sub.id}`;
        throw new HttpError(410, 'A inscrição deste aparelho expirou. Ative as notificações novamente.');
      }
      throw new HttpError(502, `O serviço de push recusou o teste${e?.statusCode ? ` (HTTP ${e.statusCode})` : ''}.`);
    }
    return { body: { ok: true } };
  }
  if (path === '/api/jobs' && method === 'POST') {
    if (!sub.active) throw new HttpError(410, 'A inscrição deste aparelho expirou. Ative as notificações novamente.');
    const v = validateSettings({ ...body, mode: 'push' }, { minIntervalSec: PUSH_MIN_INTERVAL_SEC });
    if (!v.ok) throw new HttpError(422, 'Configurações inválidas.', v.errors);
    const { total, intervalMs, amountCents, amounts } = v.value!;
    try {
      const [job] = await sql`insert into simulador.jobs (subscription_id, status, total, interval_ms, amount_cents, amounts, next_at)
        values (${sub.id}, 'running', ${total}, ${intervalMs}, ${amountCents}, ${sql.array(amounts, 23)}, now()) returning ${JOB_COLS}`;
      // dispara a primeira imediatamente, sem esperar o próximo ciclo do cron
      dispatchSoon();
      return { status: 201, body: { job: jobView(job) } };
    } catch (e: any) {
      if (e?.code === '23505') throw new HttpError(409, 'Já existe um envio em andamento neste aparelho. Cancele-o antes de iniciar outro.');
      throw e;
    }
  }
  if (path === '/api/jobs/current' && method === 'GET') {
    return { body: { job: await current(sub.id, Number(new URL(req.url).searchParams.get('history') ?? 50)) } };
  }
  if (path === '/api/jobs/cancel-all' && method === 'POST') {
    const r = await sql`update simulador.jobs set status = 'cancelled', next_at = null, updated_at = now()
      where subscription_id = ${sub.id} and status in ('running','paused')`;
    return { body: { cancelled: r.count } };
  }
  const m = /^\/api\/jobs\/([0-9a-f-]{36})\/(pause|resume|cancel)$/.exec(path);
  if (m && method === 'POST') {
    const [id, action] = [m[1], m[2]];
    const [job] = await sql`select status from simulador.jobs where id = ${id} and subscription_id = ${sub.id}`;
    if (!job) throw new HttpError(404, 'Envio não encontrado.');
    let r;
    if (action === 'pause') {
      r = await sql`update simulador.jobs set status = 'paused', updated_at = now(), next_at = null,
        remaining_ms = greatest(0, (extract(epoch from (next_at - now())) * 1000)::int) where id = ${id} and status = 'running'`;
    } else if (action === 'resume') {
      r = await sql`update simulador.jobs set status = 'running', updated_at = now(),
        next_at = now() + make_interval(secs => coalesce(remaining_ms, 0) / 1000.0), remaining_ms = null where id = ${id} and status = 'paused'`;
    } else {
      r = await sql`update simulador.jobs set status = 'cancelled', next_at = null, updated_at = now() where id = ${id} and status in ('running','paused')`;
    }
    if (!r.count) {
      const verb = ({ pause: 'pausar', resume: 'continuar', cancel: 'cancelar' } as Record<string, string>)[action];
      throw new HttpError(409, `Não é possível ${verb} um envio com status "${job.status}".`);
    }
    if (action === 'resume') dispatchSoon();
    const [updated] = await sql`select ${JOB_COLS} from simulador.jobs where id = ${id}`;
    return { body: { job: jobView(updated) } };
  }
  throw new HttpError(404, 'Rota não encontrada.');
}

function dispatchSoon() {
  // Executa em segundo plano após responder (EdgeRuntime.waitUntil mantém a função viva).
  const p = dispatch().catch((e) => console.error('[dispatch]', e));
  // deno-lint-ignore no-explicit-any
  (globalThis as any).EdgeRuntime?.waitUntil?.(p);
}

Deno.serve(async (req) => {
  const origin = req.headers.get('origin') || '';
  const cors: Record<string, string> = {};
  if (origin && (ALLOWED_ORIGINS.includes(origin) || /^http:\/\/localhost(:\d+)?$/.test(origin))) {
    cors['Access-Control-Allow-Origin'] = origin;
    cors['Vary'] = 'Origin';
    cors['Access-Control-Allow-Headers'] = 'Content-Type, Authorization';
    cors['Access-Control-Allow-Methods'] = 'GET, POST, DELETE, OPTIONS';
    cors['Access-Control-Max-Age'] = '86400';
  }
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  // A URL chega como /simulador/api/...; mantém apenas o trecho a partir de /api, /dispatch ou /healthz.
  const pathname = new URL(req.url).pathname;
  const idx = pathname.search(/\/(api|dispatch|healthz)(\/|$)/);
  const path = idx >= 0 ? pathname.slice(idx) : pathname;
  const headers = { ...cors, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' };
  try {
    const { status = 200, body } = await route(req, path);
    return new Response(JSON.stringify({ ...(body as object), serverNow: Date.now() }), { status, headers });
  } catch (e: any) {
    if (e instanceof HttpError) return new Response(JSON.stringify({ error: e.message, details: e.details }), { status: e.status, headers });
    console.error('[api]', e);
    return new Response(JSON.stringify({ error: 'Erro interno. Tente novamente.' }), { status: 500, headers });
  }
});
