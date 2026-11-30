// Agendador: um único laço que, a cada ciclo, busca na fila os envios vencidos.
// Não cria um temporizador por notificação; 50.000 notificações = 1 linha no banco.
import { NOTIFICATION, notificationBody, pickAmount } from '../public/shared/rules.js';
import { HISTORY_KEEP } from './db.js';

export const MAX_CONSECUTIVE_FAILURES = 5;

export function buildPayload(job, seq, amountCents = job.amount_cents) {
  return JSON.stringify({
    title: NOTIFICATION.title,
    body: notificationBody(amountCents),
    icon: NOTIFICATION.icon,
    badge: NOTIFICATION.badge,
    tag: `venda-${job.id}-${seq}`,
    data: { jobId: job.id, seq, total: job.total, amountCents, url: '/' },
  });
}

export function backoffMs(failures, retryAfterSec) {
  if (Number.isFinite(retryAfterSec) && retryAfterSec > 0) return Math.min(retryAfterSec, 3600) * 1000;
  return Math.min(5 * 60_000, 2000 * 2 ** failures); // 2s, 4s, 8s ... até 5 min
}

export class Dispatcher {
  /**
   * @param {object} o
   * @param {import('./db.js').Store} o.store
   * @param {(sub: {endpoint, keys}, payload: string, opts: object) => Promise<any>} o.send
   * @param {number} [o.maxPerTick] limite global de envios por ciclo (limite de frequência do servidor)
   * @param {number} [o.tickMs]
   */
  constructor({ store, send, now = Date.now, maxPerTick = 50, tickMs = 1000, logger = console }) {
    Object.assign(this, { store, send, now, maxPerTick, tickMs, logger });
    this.busy = false;
    this.timer = null;
  }

  start() {
    if (this.timer) return;
    this.timer = setInterval(() => this.tick().catch((e) => this.logger.error('[agendador]', e)), this.tickMs);
    this.timer.unref?.();
  }

  stop() {
    clearInterval(this.timer);
    this.timer = null;
  }

  async tick() {
    if (this.busy) return 0; // o ciclo anterior ainda está enviando
    this.busy = true;
    try {
      const t = this.now();
      const due = this.store.s.dueJobs.all(t, this.maxPerTick);
      // Reserva: adia o próximo horário antes de enviar, para nunca enviar duas vezes o mesmo item.
      for (const job of due) this.store.s.reserve.run(t + job.interval_ms, t, job.id);
      await Promise.allSettled(due.map((job) => this.dispatch(job, t)));
      return due.length;
    } finally {
      this.busy = false;
    }
  }

  async dispatch(job, startedAt) {
    const { s } = this.store;
    const seq = job.sent + 1;
    const amounts = job.amounts ? JSON.parse(job.amounts) : [job.amount_cents];
    const pick = pickAmount(amounts, job.last_amount, job.repeat_count);
    const ttl = Math.max(60, Math.min(3600, Math.round(job.interval_ms / 1000)));
    try {
      await this.send(
        { endpoint: job.endpoint, keys: { p256dh: job.p256dh, auth: job.auth } },
        buildPayload(job, seq, pick.amount),
        { TTL: ttl, urgency: 'high' },
      );
    } catch (err) {
      return this.handleError(job, err);
    }
    const t = this.now();
    this.store.tx(() => {
      s.markSent.run(seq, pick.amount, pick.repeat, t, job.id);
      s.insertEvent.run(job.id, seq, pick.amount, t);
      if (seq > HISTORY_KEEP) s.trimEvents.run(job.id, seq - HISTORY_KEEP);
      if (seq >= job.total) s.markDone.run(t, job.id);
    });
    return true;
  }

  handleError(job, err) {
    const { s } = this.store;
    const t = this.now();
    const code = err?.statusCode;
    if (code === 404 || code === 410) {
      // O navegador cancelou a inscrição ou ela expirou. Não adianta tentar de novo.
      this.store.tx(() => {
        s.deactivateSub.run(t, job.subscription_id);
        s.failJobsOfSub.run('A inscrição de notificações deste aparelho expirou. Ative novamente.', t, job.subscription_id);
      });
      return false;
    }
    if (code === 400 || code === 403 || code === 413) {
      s.markFailed.run(`O serviço de push recusou o envio (HTTP ${code}). Verifique as chaves VAPID.`, t, job.id);
      return false;
    }
    const failures = job.failures + 1;
    const msg = code === 429
      ? 'O serviço de push limitou a frequência (HTTP 429). Tentando novamente mais tarde.'
      : `Falha temporária ao enviar${code ? ` (HTTP ${code})` : ''}: ${String(err?.message || err).slice(0, 160)}`;
    if (failures >= MAX_CONSECUTIVE_FAILURES) {
      s.markFailed.run(`${msg} Envio interrompido após ${failures} falhas seguidas.`, t, job.id);
    } else {
      const retryAfter = Number(err?.headers?.['retry-after']);
      s.markFailure.run(msg, t + backoffMs(failures, retryAfter), t, job.id);
    }
    this.logger.warn?.(`[agendador] envio ${job.id} falhou: ${msg}`);
    return false;
  }
}
