// Regras de negócio: inscrições, criação e controle dos envios.
import { randomUUID, randomBytes, createHash, timingSafeEqual } from 'node:crypto';
import { validateSettings } from '../public/shared/rules.js';

export class HttpError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

const sha256 = (s) => createHash('sha256').update(s).digest('hex');

function sameHash(a, b) {
  const x = Buffer.from(a, 'hex');
  const y = Buffer.from(b, 'hex');
  return x.length === y.length && timingSafeEqual(x, y);
}

export function validateSubscription(sub) {
  const endpoint = sub?.endpoint;
  const p256dh = sub?.keys?.p256dh;
  const auth = sub?.keys?.auth;
  let url;
  try { url = new URL(endpoint); } catch { url = null; }
  if (!url || url.protocol !== 'https:' || endpoint.length > 2048) {
    throw new HttpError(400, 'Inscrição de push inválida (endpoint).');
  }
  const b64 = /^[A-Za-z0-9_\-+/=]{8,256}$/;
  if (!b64.test(p256dh || '') || !b64.test(auth || '')) {
    throw new HttpError(400, 'Inscrição de push inválida (chaves).');
  }
  return { endpoint, p256dh, auth };
}

export function jobView(job, events = []) {
  if (!job) return null;
  return {
    id: job.id,
    status: job.status,
    total: job.total,
    sent: job.sent,
    remaining: job.total - job.sent,
    intervalMs: job.interval_ms,
    amountCents: job.amount_cents,
    amountsCents: job.amounts ? JSON.parse(job.amounts) : [job.amount_cents],
    nextAt: job.next_at,
    remainingMs: job.remaining_ms,
    failures: job.failures,
    lastError: job.last_error,
    createdAt: job.created_at,
    updatedAt: job.updated_at,
    events: events.map((e) => ({ seq: e.seq, amountCents: e.amount_cents, sentAt: e.sent_at })),
  };
}

export class Service {
  constructor(store, { now = Date.now, pushMinIntervalSec = 0.01 } = {}) {
    this.store = store;
    this.now = now;
    this.pushMinIntervalSec = pushMinIntervalSec;
  }

  /** Cadastra (ou renova) uma inscrição e devolve um token para controlar os envios dela. */
  register(rawSub) {
    const { endpoint, p256dh, auth } = validateSubscription(rawSub);
    const token = randomBytes(24).toString('base64url');
    const t = this.now();
    const { s } = this.store;
    const existing = s.subByEndpoint.get(endpoint);
    let id;
    if (existing) {
      id = existing.id;
      s.updateSub.run(endpoint, p256dh, auth, sha256(token), t, id);
    } else {
      id = randomUUID();
      s.insertSub.run(id, endpoint, p256dh, auth, sha256(token), t, t);
    }
    return { clientId: id, token };
  }

  /** Troca o endpoint de uma inscrição já autenticada (evento pushsubscriptionchange). */
  renew(subId, rawSub) {
    const { endpoint, p256dh, auth } = validateSubscription(rawSub);
    const { s } = this.store;
    const other = s.subByEndpoint.get(endpoint);
    if (other && other.id !== subId) s.deleteSub.run(other.id);
    const current = s.subById.get(subId);
    s.updateSub.run(endpoint, p256dh, auth, current.token_hash, this.now(), subId);
  }

  authenticate(header) {
    const m = /^Bearer\s+([A-Za-z0-9_-]{16,128})\.([A-Za-z0-9_-]{16,64})$/.exec(header || '');
    if (!m) throw new HttpError(401, 'Ative as notificações neste aparelho antes de usar o envio pelo servidor.');
    const sub = this.store.s.subById.get(m[1]);
    if (!sub || !sameHash(sub.token_hash, sha256(m[2]))) {
      throw new HttpError(401, 'Credencial inválida ou expirada. Ative as notificações novamente.');
    }
    return sub;
  }

  unregister(sub) {
    this.store.s.deleteSub.run(sub.id);
  }

  createJob(sub, body) {
    if (!sub.active) throw new HttpError(410, 'A inscrição deste aparelho expirou. Ative as notificações novamente.');
    const v = validateSettings({ ...body, mode: 'push' }, { minIntervalSec: this.pushMinIntervalSec });
    if (!v.ok) throw new HttpError(422, 'Configurações inválidas.', v.errors);
    const { total, intervalMs, amountCents, amounts } = v.value;
    const { s } = this.store;
    return this.store.tx(() => {
      if (s.activeJob.get(sub.id)) {
        throw new HttpError(409, 'Já existe um envio em andamento neste aparelho. Cancele-o antes de iniciar outro.');
      }
      const id = randomUUID();
      const t = this.now();
      // A primeira notificação sai logo no próximo ciclo do agendador.
      s.insertJob.run(id, sub.id, total, intervalMs, amountCents, JSON.stringify(amounts), t, t, t);
      return jobView(s.jobById.get(id));
    });
  }

  current(sub, historyLimit = 50) {
    const { s } = this.store;
    const job = s.activeJob.get(sub.id) || s.latestJob.get(sub.id);
    if (!job) return null;
    return jobView(job, s.recentEvents.all(job.id, Math.min(100, Math.max(0, historyLimit))));
  }

  control(sub, jobId, action) {
    const { s } = this.store;
    const job = s.jobById.get(jobId);
    if (!job || job.subscription_id !== sub.id) throw new HttpError(404, 'Envio não encontrado.');
    const t = this.now();
    let changed;
    if (action === 'pause') changed = s.pause.run(t, t, jobId).changes;
    else if (action === 'resume') changed = s.resume.run(t, t, jobId).changes;
    else if (action === 'cancel') changed = s.cancel.run(t, jobId).changes;
    else throw new HttpError(400, 'Ação inválida.');
    if (!changed) {
      throw new HttpError(409, `Não é possível ${({ pause: 'pausar', resume: 'continuar', cancel: 'cancelar' })[action]} um envio com status "${job.status}".`);
    }
    return jobView(s.jobById.get(jobId));
  }

  cancelAll(sub) {
    return this.store.s.cancelAllOfSub.run(this.now(), sub.id).changes;
  }
}
