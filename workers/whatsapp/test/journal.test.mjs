import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { Journal } from '../src/journal.mjs';

const session = '00000000-0000-4000-8000-000000000001';
const attempt = { attempt_id: 'attempt-one', message_id: 'message-one', phone: '6281234567890', text: 'PRIVATE MESSAGE BODY' };
async function fixture(t) {
  const directory = await mkdtemp(path.join(tmpdir(), 'wa-journal-'));
  const file = path.join(directory, 'journal.sqlite');
  let journal = new Journal(file, session);
  t.after(async () => { journal?.close(); await rm(directory, { recursive: true, force: true }); });
  return { get journal() { return journal; }, reopen() { journal.close(); journal = new Journal(file, session); return journal; }, file };
}

test('a crash preserves attempts and converts unresolved sends to unknown exactly once', async t => {
  const f = await fixture(t);
  f.journal.recordAttempt(attempt);
  const journal = f.reopen();
  journal.recoverPending(); journal.recoverPending();
  assert.equal(journal.attempt(attempt.message_id).status, 'unknown');
  assert.deepEqual(journal.pending().map(item => JSON.parse(item.payload)), [{ attempt_id: attempt.attempt_id, message_id: attempt.message_id, outcome: 'unknown', reason: 'worker_restarted' }]);
  assert.equal(JSON.stringify(journal.db.prepare('SELECT * FROM attempts').all()).includes(attempt.text), false);
  assert.throws(() => new Journal(f.file, 'another-session'), /another session/);
});

test('evidence is bound to the exact destination and only moves forward', async t => {
  const { journal } = await fixture(t); journal.recordAttempt(attempt);
  journal.unknown(attempt.message_id, 'timeout');
  assert.equal(journal.evidence(attempt.message_id, '6289999999999', 'read'), false);
  assert.equal(journal.evidence('another-message', attempt.phone, 'read'), false);
  assert.equal(journal.evidence(attempt.message_id, attempt.phone, 'delivered'), true);
  assert.equal(journal.evidence(attempt.message_id, attempt.phone, 'sent'), false);
  journal.failed(attempt.message_id, 'late-failure');
  assert.equal(journal.evidence(attempt.message_id, attempt.phone, 'read'), true);
  assert.equal(journal.evidence(attempt.message_id, attempt.phone, 'read'), false);
  assert.equal(journal.attempt(attempt.message_id).status, 'read');
  assert.deepEqual(journal.pending().map(item => item.action), ['result', 'evidence', 'evidence']);
});

test('status and outbox are atomic if persistence fails', async t => {
  const { journal } = await fixture(t); journal.recordAttempt(attempt);
  const enqueue = journal.enqueue;
  journal.enqueue = () => { throw new Error('disk write failed'); };
  assert.throws(() => journal.unknown(attempt.message_id, 'timeout'), /disk write failed/);
  assert.equal(journal.attempt(attempt.message_id).status, 'pending');
  assert.equal(journal.pending().length, 0);
  journal.enqueue = enqueue;
  journal.unknown(attempt.message_id, 'timeout');
  const item = journal.pending()[0]; journal.acknowledge(item.id);
  assert.equal(journal.pending().length, 0);
});

test('STOP guards persist and only exact, justified resolutions clear them', async t => {
  const f = await fixture(t);
  f.journal.guard('cipher:123@lid:message', '123@lid', 'ciphertext');
  f.journal.guard('stop:123@lid:message', '123@lid', 'stop');
  const journal = f.reopen();
  assert.equal(journal.guards().length, 2);
  assert.equal(journal.resolveGuard('stop:123@lid:message', undefined, true), false);
  assert.equal(journal.resolveGuard('cipher:123@lid:other', undefined, true), false);
  assert.equal(journal.resolveGuard('cipher:123@lid:message', undefined, true), true);
  assert.equal(journal.resolveGuard('stop:123@lid:message', attempt.phone), true);
  assert.equal(journal.guards().length, 0);
  assert.deepEqual(JSON.parse(journal.pending().at(-1).payload), { phone: attempt.phone, resolved_identity: 'stop:123@lid:message' });
});

test('termination progress is independent, durable and idempotent by command version', async t => {
  const f = await fixture(t);
  f.journal.termination(2); f.journal.terminationResult(2, 'cleanup');
  assert.deepEqual(f.reopen().termination(2), { logout: false, cleanup: true });
  f.journal.terminationResult(2, 'cleanup'); f.journal.terminationResult(2, 'logout');
  assert.deepEqual(f.journal.termination(2), { logout: true, cleanup: true });
  assert.deepEqual(f.journal.termination(3), { logout: false, cleanup: false });
  assert.throws(() => f.journal.terminationResult(2, 'other'), /Invalid termination field/);
  f.journal.terminationResult(3, 'no_device');
  assert.deepEqual(f.reopen().termination(3), { logout: false, cleanup: false, no_device: true });
});
