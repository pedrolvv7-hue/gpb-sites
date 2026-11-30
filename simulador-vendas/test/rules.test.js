import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatBRL, parseBRL, digitsToCents, validateSettings, notificationBody, formatDuration } from '../public/shared/rules.js';

test('formata valores no padrão brasileiro', () => {
  assert.equal(formatBRL(29700), '297,00');
  assert.equal(formatBRL(1), '0,01');
  assert.equal(formatBRL(123456789), '1.234.567,89');
  assert.equal(notificationBody(150050), 'Venda de R$ 1.500,50 realizada.');
});

test('interpreta valores digitados', () => {
  assert.equal(parseBRL('1.234,56'), 123456);
  assert.equal(parseBRL('R$ 10,5'), 1050);
  assert.equal(parseBRL('99'), 9900);
  assert.equal(parseBRL('1,234.56'), null);
  assert.equal(digitsToCents('R$ 2.970,0'), 29700);
  assert.equal(digitsToCents(''), 0);
});

test('valida limites de quantidade, intervalo e valor', () => {
  const base = { mode: 'preview', total: 50000, intervalValue: 1, intervalUnit: 'sec', amountCents: 100 };
  assert.equal(validateSettings(base).ok, true);
  assert.ok(validateSettings({ ...base, total: 50001 }).errors.total);
  assert.ok(validateSettings({ ...base, total: 0 }).errors.total);
  assert.ok(validateSettings({ ...base, total: 1.5 }).errors.total);
  assert.ok(validateSettings({ ...base, amountCents: 0 }).errors.amount);
  assert.ok(validateSettings({ ...base, intervalValue: 0.005 }).errors.interval);
  assert.equal(validateSettings({ ...base, intervalValue: 10, intervalUnit: 'ms' }).value.intervalMs, 10);
  assert.match(validateSettings({ ...base, intervalValue: 5, intervalUnit: 'ms' }).errors.interval, /10 ms/);
  assert.equal(validateSettings({ ...base, mode: 'push', intervalValue: 500, intervalUnit: 'ms' }).ok, true);
  assert.equal(validateSettings({ ...base, mode: 'push', intervalValue: 15000, intervalUnit: 'ms' }).ok, true);
  assert.equal(validateSettings({ ...base, mode: 'device', intervalValue: 1 }).ok, true);
  assert.equal(validateSettings({ ...base, mode: 'push', intervalValue: 10, intervalUnit: 'ms' }).ok, true);
  assert.equal(validateSettings({ ...base, mode: 'push', intervalValue: 1, intervalUnit: 'min' }).ok, true);
  assert.ok(validateSettings({ ...base, intervalValue: 1441, intervalUnit: 'min' }).errors.interval);
  assert.ok(validateSettings({ ...base, mode: 'push', intervalValue: 15 }, { minIntervalSec: 30 }).errors.interval);
  assert.equal(validateSettings({ ...base, intervalValue: 2, intervalUnit: 'min' }).value.intervalMs, 120000);
});

test('formata durações', () => {
  assert.equal(formatDuration(42_000), '00:42');
  assert.equal(formatDuration(3 * 3600_000 + 20 * 60_000), '3 h 20 min');
  assert.equal(formatDuration(5 * 86400_000 + 4 * 3600_000), '5 d 4 h');
});

test('variação de valor: valida a lista e nunca repete mais de 3 vezes seguidas', async () => {
  const { pickAmount } = await import('../public/shared/rules.js');
  const base = { mode: 'preview', total: 10, intervalValue: 1, intervalUnit: 'sec' };
  assert.deepEqual(validateSettings({ ...base, amountsCents: [1990, 4790, 9700] }).value.amounts, [1990, 4790, 9700]);
  assert.ok(validateSettings({ ...base, amountsCents: [1990] }).errors.amount);
  assert.ok(validateSettings({ ...base, amountsCents: [1990, 1990] }).errors.amount);
  assert.ok(validateSettings({ ...base, amountsCents: [1990, 0] }).errors.amount);
  assert.ok(validateSettings({ ...base, amountsCents: Array.from({ length: 11 }, (_, i) => i + 1) }).errors.amount);

  // Sorteio "viciado" que sempre escolheria o primeiro valor: mesmo assim, no máximo 3 seguidos.
  let last = null; let repeat = 0; let run = 0; let maxRun = 0; const seen = new Set();
  for (let i = 0; i < 1000; i++) {
    const r = pickAmount([100, 200], last, repeat, () => 0);
    run = r.amount === last ? run + 1 : 1;
    maxRun = Math.max(maxRun, run);
    ({ amount: last, repeat } = r);
    seen.add(last);
  }
  assert.equal(maxRun, 3);
  assert.deepEqual([...seen].sort(), [100, 200]);
  for (let i = 0; i < 2000; i++) {
    const r = pickAmount([100, 200, 300], last, repeat);
    run = r.amount === last ? run + 1 : 1;
    assert.ok(run <= 3);
    ({ amount: last, repeat } = r);
  }
});
