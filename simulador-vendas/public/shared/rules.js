// Regras compartilhadas entre o navegador e o servidor.
// Mantenha este arquivo sem dependências: ele é importado como módulo ES nos dois lados.

export const LIMITS = Object.freeze({
  totalMin: 1,
  totalMax: 50000,
  amountMinCents: 1, // R$ 0,01
  amountMaxCents: 100_000_000, // R$ 1.000.000,00
  intervalMaxSec: 86_400, // 24 horas (1440 minutos)
});

// Intervalo mínimo por modo, em segundos. É o "limite de frequência" de cada modo.
// preview: tudo acontece dentro da página, sem o sistema operacional.
// device: notificações reais, com o site aberto (sem servidor).
// push: Web Push enviado pelo servidor; funciona com o site fechado.
export const MODE_MIN_INTERVAL_SEC = Object.freeze({
  preview: 0.01, // 10 ms
  device: 0.01,
  push: 0.01,
});

export const MODES = Object.freeze(['preview', 'device', 'push']);
export const UNITS = Object.freeze(['ms', 'sec', 'min']);

export const NOTIFICATION = Object.freeze({
  appName: 'Cakto',
  title: 'Venda aprovada!',
  icon: '/icons/cakto-192.png',
  fallbackIcon: '/icons/generic-192.png',
  badge: '/icons/badge-96.png',
});

// Variação de valor: de 2 a 10 valores, sorteados sem repetir o mesmo mais de 3 vezes seguidas.
export const VARIATION = Object.freeze({ min: 2, max: 10, maxSameInARow: 3 });

/**
 * Sorteia o próximo valor. last/repeat descrevem a sequência atual (último valor e quantas vezes seguidas saiu).
 * Retorna { amount, repeat }.
 */
export function pickAmount(amounts, last = null, repeat = 0, rand = Math.random) {
  let pool = amounts;
  if (repeat >= VARIATION.maxSameInARow && new Set(amounts).size > 1) pool = amounts.filter((a) => a !== last);
  const amount = pool[Math.floor(rand() * pool.length) % pool.length];
  return { amount, repeat: amount === last ? repeat + 1 : 1 };
}

export function notificationBody(amountCents) {
  return `Venda de R$ ${formatBRL(amountCents)} realizada.`;
}

/** Formata centavos no padrão brasileiro, sem o símbolo: 123456 -> "1.234,56". */
export function formatBRL(cents) {
  const n = Math.round(Number(cents) || 0);
  const neg = n < 0;
  const abs = Math.abs(n);
  const reais = Math.floor(abs / 100).toString();
  const cent = String(abs % 100).padStart(2, '0');
  const grouped = reais.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${neg ? '-' : ''}${grouped},${cent}`;
}

/**
 * Converte o texto digitado em centavos.
 * Aceita "1.234,56", "1234,5", "1234", "R$ 10,00". Retorna null se for inválido.
 */
export function parseBRL(text) {
  if (typeof text === 'number') return Number.isFinite(text) ? Math.round(text * 100) : null;
  if (typeof text !== 'string') return null;
  const clean = text.replace(/R\$|\s/g, '');
  if (!/^\d{1,3}(\.\d{3})*(,\d{1,2})?$|^\d+(,\d{1,2})?$/.test(clean)) return null;
  const [int, frac = ''] = clean.replace(/\./g, '').split(',');
  return Number(int) * 100 + Number(frac.padEnd(2, '0'));
}

/** Máscara de digitação: considera só os dígitos, como centavos. "29700" -> 29700. */
export function digitsToCents(text) {
  const digits = String(text ?? '').replace(/\D/g, '').replace(/^0+/, '').slice(0, 12);
  return digits ? Number(digits) : 0;
}

export function intervalToMs(value, unit) {
  const v = Number(value);
  return Math.round(v * (unit === 'min' ? 60_000 : unit === 'ms' ? 1 : 1000));
}

/**
 * Valida as configurações. Retorna { ok, errors, value }.
 * errors é um objeto { campo: mensagem } em português.
 * opts.minIntervalSec permite ao servidor impor um mínimo maior que o padrão.
 */
export function validateSettings(input, opts = {}) {
  const errors = {};
  const mode = MODES.includes(input?.mode) ? input.mode : null;
  if (!mode) errors.mode = 'Modo inválido.';

  const total = Number(input?.total);
  if (!Number.isInteger(total) || total < LIMITS.totalMin || total > LIMITS.totalMax) {
    errors.total = `Informe um número inteiro entre 1 e ${LIMITS.totalMax.toLocaleString('pt-BR')}.`;
  }

  // Envio instantâneo: todas as notificações de uma vez (respeitando o ritmo máximo de cada modo).
  const instant = input?.instant === true;
  const unit = UNITS.includes(input?.intervalUnit) ? input.intervalUnit : null;
  const rawInterval = Number(input?.intervalValue);
  const intervalMs = unit ? intervalToMs(rawInterval, unit) : NaN;
  const minSec = Math.max(MODE_MIN_INTERVAL_SEC[mode] ?? 0.1, Number(opts.minIntervalSec) || 0);
  if (instant) {
    // sem intervalo
  } else if (!unit) {
    errors.interval = 'Unidade inválida.';
  } else if (!Number.isFinite(rawInterval) || rawInterval <= 0) {
    errors.interval = 'Informe um intervalo maior que zero.';
  } else if (intervalMs < Math.round(minSec * 1000)) {
    errors.interval = `Neste modo o intervalo mínimo é ${formatSeconds(minSec)}.`;
  } else if (intervalMs > LIMITS.intervalMaxSec * 1000) {
    errors.interval = 'O intervalo máximo é 1440 minutos (24 horas).';
  }

  const validAmount = (c) => Number.isInteger(c) && c >= LIMITS.amountMinCents && c <= LIMITS.amountMaxCents;
  const rangeMsg = `entre R$ 0,01 e R$ ${formatBRL(LIMITS.amountMaxCents)}`;
  let amounts = null;
  if (Array.isArray(input?.amountsCents)) {
    amounts = input.amountsCents.map(Number);
    if (amounts.length < VARIATION.min || amounts.length > VARIATION.max) {
      errors.amount = `Na variação, informe de ${VARIATION.min} a ${VARIATION.max} valores.`;
    } else if (!amounts.every(validAmount)) {
      errors.amount = `Cada valor deve estar ${rangeMsg}.`;
    } else if (new Set(amounts).size < 2) {
      errors.amount = 'Na variação, informe pelo menos 2 valores diferentes.';
    }
  } else {
    const amountCents = Number(input?.amountCents);
    if (!validAmount(amountCents)) errors.amount = `Informe um valor ${rangeMsg}.`;
    else amounts = [amountCents];
  }

  const ok = Object.keys(errors).length === 0;
  return { ok, errors, value: ok ? { mode, total, intervalMs: instant ? 0 : intervalMs, instant, amountCents: amounts[0], amounts } : null };
}

export function formatSeconds(sec) {
  if (sec < 1) return `${Math.round(sec * 1000)} ms`;
  if (sec < 60) return `${String(sec).replace('.', ',')} s`;
  return `${String(sec / 60).replace('.', ',')} min`;
}

/** Duração legível: "00:42", "12:05", "3 h 20 min", "5 d 4 h". */
export function formatDuration(ms) {
  if (!Number.isFinite(ms) || ms < 0) ms = 0;
  const totalSec = Math.ceil(ms / 1000);
  const d = Math.floor(totalSec / 86400);
  const h = Math.floor((totalSec % 86400) / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  if (d > 0) return `${d} d ${h} h`;
  if (h > 0) return `${h} h ${m} min`;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}
