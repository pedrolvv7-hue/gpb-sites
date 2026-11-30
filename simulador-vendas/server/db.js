// Armazenamento persistente (SQLite embutido no Node 22.13+).
// A tabela `jobs` é a fila: cada envio pendente é uma linha com `next_at`.
// Um único laço no servidor lê as linhas vencidas; não existe um timer por notificação.
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

export const HISTORY_KEEP = 100; // eventos guardados por envio

export function openDb(path) {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    PRAGMA busy_timeout = 5000;

    CREATE TABLE IF NOT EXISTS subscriptions (
      id          TEXT PRIMARY KEY,
      endpoint    TEXT NOT NULL UNIQUE,
      p256dh      TEXT NOT NULL,
      auth        TEXT NOT NULL,
      token_hash  TEXT NOT NULL,
      active      INTEGER NOT NULL DEFAULT 1,
      created_at  INTEGER NOT NULL,
      updated_at  INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS jobs (
      id              TEXT PRIMARY KEY,
      subscription_id TEXT NOT NULL REFERENCES subscriptions(id) ON DELETE CASCADE,
      status          TEXT NOT NULL CHECK (status IN ('running','paused','done','cancelled','failed')),
      total           INTEGER NOT NULL,
      sent            INTEGER NOT NULL DEFAULT 0,
      interval_ms     INTEGER NOT NULL,
      amount_cents    INTEGER NOT NULL,
      amounts         TEXT,
      last_amount     INTEGER,
      repeat_count    INTEGER NOT NULL DEFAULT 0,
      next_at         INTEGER,
      remaining_ms    INTEGER,
      failures        INTEGER NOT NULL DEFAULT 0,
      last_error      TEXT,
      created_at      INTEGER NOT NULL,
      updated_at      INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS jobs_due ON jobs(status, next_at);
    CREATE INDEX IF NOT EXISTS jobs_sub ON jobs(subscription_id, created_at);

    CREATE TABLE IF NOT EXISTS events (
      job_id       TEXT NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
      seq          INTEGER NOT NULL,
      amount_cents INTEGER NOT NULL,
      sent_at      INTEGER NOT NULL,
      PRIMARY KEY (job_id, seq)
    );
  `);
  // Bancos criados antes da variação de valor
  for (const col of ['amounts TEXT', 'last_amount INTEGER', 'repeat_count INTEGER NOT NULL DEFAULT 0']) {
    try { db.exec(`ALTER TABLE jobs ADD COLUMN ${col}`); } catch { /* já existe */ }
  }
  return new Store(db);
}

const ACTIVE = "('running','paused')";

export class Store {
  constructor(db) {
    this.db = db;
    const p = (sql) => db.prepare(sql);
    this.s = {
      subByEndpoint: p('SELECT * FROM subscriptions WHERE endpoint = ?'),
      subById: p('SELECT * FROM subscriptions WHERE id = ?'),
      insertSub: p(`INSERT INTO subscriptions (id, endpoint, p256dh, auth, token_hash, active, created_at, updated_at)
                    VALUES (?, ?, ?, ?, ?, 1, ?, ?)`),
      updateSub: p(`UPDATE subscriptions SET endpoint = ?, p256dh = ?, auth = ?, token_hash = ?, active = 1, updated_at = ? WHERE id = ?`),
      deactivateSub: p('UPDATE subscriptions SET active = 0, updated_at = ? WHERE id = ?'),
      deleteSub: p('DELETE FROM subscriptions WHERE id = ?'),

      activeJob: p(`SELECT * FROM jobs WHERE subscription_id = ? AND status IN ${ACTIVE} ORDER BY created_at DESC LIMIT 1`),
      latestJob: p('SELECT * FROM jobs WHERE subscription_id = ? ORDER BY created_at DESC LIMIT 1'),
      jobById: p('SELECT * FROM jobs WHERE id = ?'),
      insertJob: p(`INSERT INTO jobs (id, subscription_id, status, total, sent, interval_ms, amount_cents, amounts, next_at, created_at, updated_at)
                    VALUES (?, ?, 'running', ?, 0, ?, ?, ?, ?, ?, ?)`),
      dueJobs: p(`SELECT j.*, s.endpoint, s.p256dh, s.auth FROM jobs j JOIN subscriptions s ON s.id = j.subscription_id
                  WHERE j.status = 'running' AND j.next_at <= ? AND s.active = 1 ORDER BY j.next_at LIMIT ?`),
      reserve: p("UPDATE jobs SET next_at = ?, updated_at = ? WHERE id = ? AND status = 'running'"),
      markSent: p('UPDATE jobs SET sent = ?, last_amount = ?, repeat_count = ?, failures = 0, last_error = NULL, updated_at = ? WHERE id = ?'),
      markDone: p("UPDATE jobs SET status = 'done', next_at = NULL, updated_at = ? WHERE id = ? AND status IN ('running','paused')"),
      markFailure: p("UPDATE jobs SET failures = failures + 1, last_error = ?, next_at = ?, updated_at = ? WHERE id = ? AND status = 'running'"),
      markFailed: p("UPDATE jobs SET status = 'failed', last_error = ?, next_at = NULL, updated_at = ? WHERE id = ? AND status IN ('running','paused')"),
      failJobsOfSub: p(`UPDATE jobs SET status = 'failed', last_error = ?, next_at = NULL, updated_at = ? WHERE subscription_id = ? AND status IN ${ACTIVE}`),
      pause: p("UPDATE jobs SET status = 'paused', remaining_ms = MAX(0, next_at - ?), next_at = NULL, updated_at = ? WHERE id = ? AND status = 'running'"),
      resume: p("UPDATE jobs SET status = 'running', next_at = ? + COALESCE(remaining_ms, 0), remaining_ms = NULL, updated_at = ? WHERE id = ? AND status = 'paused'"),
      cancel: p(`UPDATE jobs SET status = 'cancelled', next_at = NULL, updated_at = ? WHERE id = ? AND status IN ${ACTIVE}`),
      cancelAllOfSub: p(`UPDATE jobs SET status = 'cancelled', next_at = NULL, updated_at = ? WHERE subscription_id = ? AND status IN ${ACTIVE}`),

      insertEvent: p('INSERT OR IGNORE INTO events (job_id, seq, amount_cents, sent_at) VALUES (?, ?, ?, ?)'),
      trimEvents: p('DELETE FROM events WHERE job_id = ? AND seq <= ?'),
      recentEvents: p('SELECT seq, amount_cents, sent_at FROM events WHERE job_id = ? ORDER BY seq DESC LIMIT ?'),
      purgeOld: p(`DELETE FROM jobs WHERE status NOT IN ${ACTIVE} AND updated_at < ?`),
    };
  }

  tx(fn) {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const r = fn();
      this.db.exec('COMMIT');
      return r;
    } catch (e) {
      this.db.exec('ROLLBACK');
      throw e;
    }
  }

  close() { this.db.close(); }
}
