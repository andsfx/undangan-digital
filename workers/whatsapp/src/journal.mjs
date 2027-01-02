import { DatabaseSync } from 'node:sqlite';

// No message bodies, guest list, QR codes, or tokens are stored here.
export class Journal {
  constructor(file, sessionId) {
    this.db = new DatabaseSync(file);
    this.db.exec(`PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA busy_timeout=5000;
      CREATE TABLE IF NOT EXISTS metadata (key TEXT PRIMARY KEY, value TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS attempts (attempt_id TEXT PRIMARY KEY, message_id TEXT NOT NULL UNIQUE, phone TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending', created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
      CREATE TABLE IF NOT EXISTS outbox (id INTEGER PRIMARY KEY, action TEXT NOT NULL, payload TEXT NOT NULL, UNIQUE(action,payload));
      CREATE TABLE IF NOT EXISTS guards (identity TEXT PRIMARY KEY, jid TEXT NOT NULL, kind TEXT NOT NULL, alternate_jid TEXT);
      CREATE TABLE IF NOT EXISTS termination (version INTEGER PRIMARY KEY, logout INTEGER NOT NULL DEFAULT 0, cleanup INTEGER NOT NULL DEFAULT 0);`);
    if (!this.db.prepare('PRAGMA table_info(guards)').all().some(column => column.name === 'alternate_jid')) {
      this.db.exec('ALTER TABLE guards ADD COLUMN alternate_jid TEXT');
    }
    if (!this.db.prepare('PRAGMA table_info(termination)').all().some(column => column.name === 'no_device')) {
      this.db.exec('ALTER TABLE termination ADD COLUMN no_device INTEGER NOT NULL DEFAULT 0');
    }
    const existing = this.get('session_id');
    if (existing && existing !== sessionId) { this.db.close(); throw new Error('Journal belongs to another session'); }
    this.set('session_id', sessionId);
  }
  get(key) { return this.db.prepare('SELECT value FROM metadata WHERE key=?').get(key)?.value; }
  set(key, value) { this.db.prepare('INSERT INTO metadata(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').run(key, String(value)); }
  transaction(work) {
    this.db.exec('BEGIN IMMEDIATE');
    try { const result = work(); this.db.exec('COMMIT'); return result; } catch (error) { this.db.exec('ROLLBACK'); throw error; }
  }
  recordAttempt({ attempt_id, message_id, phone }) {
    this.db.prepare('INSERT INTO attempts(attempt_id,message_id,phone) VALUES(?,?,?)').run(attempt_id, message_id, phone);
  }
  attempt(messageId) { return this.db.prepare('SELECT * FROM attempts WHERE message_id=?').get(messageId); }
  enqueue(action, payload) { this.db.prepare('INSERT OR IGNORE INTO outbox(action,payload) VALUES(?,?)').run(action, JSON.stringify(payload)); }
  pending(limit = 100) { return this.db.prepare('SELECT * FROM outbox ORDER BY id LIMIT ?').all(limit); }
  acknowledge(id) { this.db.prepare('DELETE FROM outbox WHERE id=?').run(id); }
  recoverPending() {
    for (const attempt of this.db.prepare("SELECT * FROM attempts WHERE status='pending'").all()) this.unknown(attempt.message_id, 'worker_restarted');
  }
  unknown(messageId, reason) {
    const attempt = this.attempt(messageId);
    if (!attempt || attempt.status !== 'pending') return false;
    this.transaction(() => {
      this.db.prepare("UPDATE attempts SET status='unknown' WHERE message_id=?").run(messageId);
      this.enqueue('result', { attempt_id: attempt.attempt_id, message_id: messageId, outcome: 'unknown', reason });
    });
    return true;
  }
  failed(messageId, reason) {
    const attempt = this.attempt(messageId);
    if (!attempt || !['pending', 'unknown'].includes(attempt.status)) return;
    this.transaction(() => {
      this.db.prepare("UPDATE attempts SET status='failed' WHERE message_id=?").run(messageId);
      this.enqueue('result', { attempt_id: attempt.attempt_id, message_id: messageId, outcome: 'failed', reason });
    });
  }
  evidence(messageId, phone, status) {
    const attempt = this.attempt(messageId);
    const rank = { pending: 0, unknown: 0, failed: 0, sent: 1, delivered: 2, read: 3 };
    if (!attempt || attempt.phone !== phone || !['sent', 'delivered', 'read'].includes(status) || rank[status] <= rank[attempt.status]) return false;
    this.transaction(() => {
      this.db.prepare('UPDATE attempts SET status=? WHERE message_id=?').run(status, messageId);
      this.enqueue('evidence', { attempt_id: attempt.attempt_id, message_id: messageId, phone, status });
    });
    return true;
  }
  guard(identity, jid, kind, alternateJid = null) {
    this.transaction(() => {
      this.db.prepare('INSERT OR IGNORE INTO guards(identity,jid,kind,alternate_jid) VALUES(?,?,?,?)').run(identity, jid, kind, alternateJid);
      this.enqueue('stop', { unresolved: true, identity, kind });
    });
  }
  guards() { return this.db.prepare('SELECT * FROM guards').all(); }
  resolveGuard(identity, phone, nonStop = false) {
    const guard = this.db.prepare('SELECT * FROM guards WHERE identity=?').get(identity);
    if (!guard || (!phone && (!nonStop || guard.kind !== 'ciphertext'))) return false;
    this.transaction(() => {
      this.enqueue('stop', { ...(phone ? { phone } : {}), ...(nonStop ? { non_stop: true } : {}), resolved_identity: identity });
      this.db.prepare('DELETE FROM guards WHERE identity=?').run(identity);
    });
    return true;
  }
  resolveOutOfScope(identity, pn) {
    if (typeof pn !== 'string' || !/^[1-9][0-9]{5,14}$/.test(pn) || pn.startsWith('628')
      || !this.db.prepare('SELECT 1 FROM guards WHERE identity=?').get(identity)) return false;
    this.transaction(() => {
      this.enqueue('stop', { out_of_scope: true, resolved_identity: identity, pn });
      this.db.prepare('DELETE FROM guards WHERE identity=?').run(identity);
    });
    return true;
  }
  stop(phone) { this.enqueue('stop', { phone }); }
  termination(version) {
    this.db.prepare('INSERT OR IGNORE INTO termination(version) VALUES(?)').run(version);
    const row = this.db.prepare('SELECT * FROM termination WHERE version=?').get(version);
    return { logout: Boolean(row.logout), cleanup: Boolean(row.cleanup), ...(row.no_device ? { no_device: true } : {}) };
  }
  terminationResult(version, field) {
    if (!['logout', 'cleanup', 'no_device'].includes(field)) throw new Error('Invalid termination field');
    this.db.prepare(`UPDATE termination SET ${field}=1 WHERE version=?`).run(version);
  }
  close() { this.db.close(); }
}
