import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { WorkerRuntime } from '../src/runtime.mjs';
import { Journal } from '../src/journal.mjs';

const sessionId = '00000000-0000-4000-8000-000000000001';
const phone = '6281234567890';
const statuses = { ERROR: 0, SERVER_ACK: 2, DELIVERY_ACK: 3, READ: 4 };
const deferred = () => { let resolve; let reject; const promise = new Promise((a, b) => { resolve = a; reject = b; }); return { promise, resolve, reject }; };
const claim = (extra = {}) => ({ attempt_id: randomUUID(), job_id: randomUUID(), phone, text: 'Halo Tamu, tautan undangan Anda.', message_id: 'MSG_' + randomUUID().replaceAll('-', ''), ...extra });

async function fixture(t, options = {}) {
  const directory = await mkdtemp(path.join(tmpdir(), 'wa-runtime-'));
  const journal = new Journal(path.join(directory, 'journal.sqlite'), sessionId);
  const session = { id: sessionId, state: 'active', queue_state: 'paused', verified_phone: phone };
  const calls = [];
  const claims = [];
  const sent = [];
  const ev = new EventEmitter();
  let buffering = false;
  ev.isBuffering = () => buffering;
  const socket = { ev, ws: new EventEmitter(), user: { id: phone + ':3@s.whatsapp.net' },
    connect: async () => {}, sendMessage: (...args) => { sent.push(args); return options.send?.(...args) ?? Promise.resolve({}); },
    signalRepository: { lidMapping: { getPNForLID: options.getPNForLID ?? (async () => undefined) } } };
  let closed = 0;
  let opened = 0;
  let cleaned = 0;
  const handle = { socket, close: async () => { closed++; if (options.closeFailure) throw new Error('close'); },
    logoutVerified: async () => { if (options.logoutFailure || options.noDevice) throw new Error('unconfirmed'); },
    noDeviceAfterClose: () => closed > 0 && !options.closeFailure && (options.noDevice === true || options.clearedAfterLogout === true) };
  const api = { call: async (action, input = {}) => {
    calls.push({ action, input });
    if (options.apiCall) { const value = await options.apiCall(action, input); if (value !== undefined) return value; }
    if (action === 'poll') return { ok: true, session: { ...session } };
    if (action === 'claim') return claims.shift() ?? { ok: true, attempt: null };
    if ((action === 'heartbeat' && input.offline_ready === false)
      || (action === 'result' && input.outcome === 'unknown')
      || (action === 'stop' && input.unresolved)) session.queue_state = 'paused';
    return { ok: true };
  } };
  const runtime = new WorkerRuntime({ api, journal, sessionId,
    openSocket: async () => { opened++; return handle; },
    cleanupAuth: async () => { cleaned++; if (options.cleanupFailure) throw new Error('cleanup'); },
    makeQr: options.makeQr ?? (async () => 'data:image/png;base64,TEST'), messageStatus: statuses,
    sendTimeoutMs: options.sendTimeoutMs ?? 1_000, now: () => Date.parse('2027-01-01T12:00:00Z') });
  t.after(async () => {
    options.resolveSend?.();
    try { await runtime.shutdown(); } catch { /* A test may require an incomplete close. */ }
    journal.close();
    await rm(directory, { recursive: true, force: true });
  });
  await runtime.start(options.initialPoll ?? { ok: true, session: { ...session } });
  if (!runtime.terminating) {
    await runtime.connecting;
    ev.emit('connection.update', { connection: 'open', receivedPendingNotifications: true });
    await runtime.tick();
  }
  return { runtime, journal, session, calls, claims, sent, socket,
    resume: () => { session.queue_state = 'running'; }, setBuffering: value => { buffering = value; },
    counts: () => ({ opened, closed, cleaned }) };
}

test('resolved send is pending until exact WhatsApp ACK; subsequent statuses are monotonic', async t => {
  const f = await fixture(t);
  const work = claim();
  f.claims.push(work); f.resume();
  await f.runtime.tick(); await f.runtime.sendPromise;
  assert.equal(f.sent.length, 1);
  assert.equal(f.journal.attempt(work.message_id).status, 'pending');
  await f.runtime.tick();
  assert.equal(f.calls.filter(item => item.action === 'claim').length, 1);
  await f.runtime.receipt({ key: { id: work.message_id, fromMe: false, remoteJid: phone + '@s.whatsapp.net' }, update: { status: 4 } });
  await f.runtime.receipt({ key: { id: work.message_id, fromMe: true, remoteJid: '6289999999999@s.whatsapp.net' }, update: { status: 4 } });
  await f.runtime.rawAck({ tag: 'ack', attrs: { id: 'OTHER_ID_123', class: 'message', from: phone + '@s.whatsapp.net' } });
  await f.runtime.receipt({ key: { id: work.message_id, fromMe: true, remoteJid: phone + '@s.whatsapp.net' }, update: {} });
  assert.equal(f.journal.attempt(work.message_id).status, 'pending');
  await f.runtime.rawAck({ tag: 'ack', attrs: { id: work.message_id, class: 'message', from: phone + ':9@s.whatsapp.net' } });
  assert.equal(f.journal.attempt(work.message_id).status, 'sent');
  assert.equal(f.runtime.awaitingMessageId, null);
  for (const status of [3, 4, 2]) await f.runtime.receipt({ key: { id: work.message_id, fromMe: true, remoteJid: phone + '@s.whatsapp.net' }, update: { status } });
  assert.equal(f.journal.attempt(work.message_id).status, 'read');
  assert.deepEqual(f.sent[0], [phone + '@s.whatsapp.net', { text: work.text, linkPreview: null }, { messageId: work.message_id }]);
});

test('resolved send without an ACK times out and is never silently retried', async t => {
  const f = await fixture(t, { sendTimeoutMs: 15 });
  const work = claim(); f.claims.push(work, claim()); f.resume();
  await f.runtime.tick(); await f.runtime.sendPromise; await sleep(35);
  assert.equal(f.journal.attempt(work.message_id).status, 'unknown');
  await f.runtime.tick();
  assert.equal(f.session.queue_state, 'paused');
  assert.equal(f.sent.length, 1);
});

test('a hanging send retains its busy lock after timeout, including a manual resume', async t => {
  const sending = deferred();
  const f = await fixture(t, { send: () => sending.promise, resolveSend: () => sending.resolve({}), sendTimeoutMs: 15 });
  const work = claim(); f.claims.push(work, claim()); f.resume();
  await f.runtime.tick(); await sleep(35);
  await f.runtime.tick(); f.resume(); await f.runtime.tick();
  assert.equal(f.runtime.sendBusy, true);
  assert.equal(f.sent.length, 1);
  assert.equal(f.journal.attempt(work.message_id).status, 'unknown');
  sending.resolve({}); await f.runtime.sendPromise;
});

test('send exceptions and generic receipt errors produce unknown, never proof of failure or success', async t => {
  const f = await fixture(t, { send: async () => { throw new Error('network'); } });
  const work = claim(); f.claims.push(work); f.resume();
  await f.runtime.tick(); await f.runtime.sendPromise;
  assert.equal(f.journal.attempt(work.message_id).status, 'unknown');
  assert.equal(f.journal.pending().find(item => item.action === 'result').payload.includes('send_exception'), true);
  // Late exact proof can improve an ambiguous outcome.
  await f.runtime.rawAck({ tag: 'ack', attrs: { id: work.message_id, class: 'message', from: phone + '@s.whatsapp.net' } });
  assert.equal(f.journal.attempt(work.message_id).status, 'sent');
});

test('transient buffering delays claims without pausing; reconnect never resumes a paused queue', async t => {
  const f = await fixture(t);
  f.setBuffering(true); f.resume(); f.claims.push(claim()); await f.runtime.tick();
  assert.equal(f.sent.length, 0);
  f.setBuffering(false); await f.runtime.tick();
  await f.runtime.sendPromise;
  assert.equal(f.sent.length, 1);
  f.socket.ev.emit('connection.update', { connection: 'close', lastDisconnect: { error: { output: { statusCode: 408 } } } });
  await f.runtime.tick();
  f.socket.ev.emit('connection.update', { connection: 'open', receivedPendingNotifications: true });
  await f.runtime.tick();
  assert.equal(f.session.queue_state, 'paused');
  assert.equal(f.sent.length, 1);
});

test('a receipt arriving during outbox upload does not reset offline readiness or pause the queue', async t => {
  const upload = deferred(); let holdUpload = false;
  const f = await fixture(t, { apiCall: async action => action === 'evidence' && holdUpload ? upload.promise : undefined });
  const first = claim(); f.claims.push(first); f.resume();
  await f.runtime.tick(); await f.runtime.sendPromise;
  await f.runtime.rawAck({ tag: 'ack', attrs: { id: first.message_id, class: 'message', from: phone + '@s.whatsapp.net' } });
  holdUpload = true;
  const tick = f.runtime.tick(); await sleep(0);
  f.socket.ev.emit('messages.update', [{ key: { id: first.message_id, fromMe: true, remoteJid: phone + '@s.whatsapp.net' }, update: { status: statuses.DELIVERY_ACK } }]);
  await f.runtime.events; upload.resolve({ ok: true }); await tick;
  assert.equal(f.runtime.ready, true);
  assert.equal(f.session.queue_state, 'running');
  assert.equal(f.calls.slice(2).some(item => item.action === 'heartbeat' && item.input.offline_ready === false), false);
});

test('a harmless receipt during claim is persisted before the next recipient is sent', async t => {
  const response = deferred(); let blockClaim = false;
  const f = await fixture(t, { apiCall: async action => action === 'claim' && blockClaim ? response.promise : undefined });
  const previous = claim(); f.journal.recordAttempt(previous); f.journal.evidence(previous.message_id, phone, 'sent');
  await f.runtime.tick();
  blockClaim = true; f.resume(); const next = claim(); const tick = f.runtime.tick(); await sleep(0);
  f.socket.ev.emit('messages.update', [{ key: { id: previous.message_id, fromMe: true, remoteJid: phone + '@s.whatsapp.net' }, update: { status: statuses.DELIVERY_ACK } }]);
  response.resolve(next); await tick; await f.runtime.sendPromise;
  assert.equal(f.sent.length, 1);
  assert.equal(f.journal.attempt(next.message_id).status, 'pending');
  assert.equal(f.journal.attempt(previous.message_id).status, 'delivered');
  assert.equal(f.journal.pending().length, 0);
});

test('a stale unknown result ignored by the server does not pause the local queue', async t => {
  const f = await fixture(t, { apiCall: async action => action === 'result' ? { ok: true, queue_paused: false } : undefined });
  const previous = claim(); f.journal.recordAttempt(previous); f.journal.unknown(previous.message_id, 'late_timeout');
  f.resume(); await f.runtime.tick();
  assert.equal(f.runtime.session.queue_state, 'running');
});

test('late send rejection and generic error cannot pause a recipient already acknowledged', async t => {
  const sending = deferred();
  const f = await fixture(t, { send: () => sending.promise, resolveSend: () => sending.resolve({}) });
  const work = claim(); f.claims.push(work); f.resume();
  await f.runtime.tick();
  await f.runtime.rawAck({ tag: 'ack', attrs: { id: work.message_id, class: 'message', from: phone + '@s.whatsapp.net' } });
  const epoch = f.runtime.epoch;
  sending.reject(new Error('late transport failure')); await f.runtime.sendPromise;
  await f.runtime.receipt({ key: { id: work.message_id, fromMe: true, remoteJid: phone + '@s.whatsapp.net' }, update: { status: statuses.ERROR } });
  assert.equal(f.journal.attempt(work.message_id).status, 'sent');
  assert.equal(f.runtime.epoch, epoch);
  assert.equal(f.runtime.ready, true);
  assert.equal(f.journal.pending().some(item => item.action === 'result'), false);
  await f.runtime.tick();
  assert.equal(f.session.queue_state, 'running');
});

test('restriction rejects new claims even with open connection and a running server queue', async t => {
  const f = await fixture(t);
  f.socket.ev.emit('connection.update', { reachoutTimeLock: { isActive: true } });
  f.resume(); f.claims.push(claim()); await f.runtime.tick();
  assert.equal(f.runtime.restricted, true);
  assert.equal(f.sent.length, 0);
});

test('quoted STOP is ignored; the actual reply STOP suppresses its canonical number', async t => {
  const f = await fixture(t);
  const key = { id: 'INCOMING_01', remoteJid: phone + ':7@s.whatsapp.net', fromMe: false };
  await f.runtime.incoming({ key, message: { extendedTextMessage: { text: 'Terima kasih', contextInfo: { quotedMessage: { conversation: 'STOP' } } } } });
  assert.equal(f.journal.pending().length, 0);
  await f.runtime.incoming({ key: { ...key, id: 'INCOMING_02' }, message: { extendedTextMessage: { text: ' berhenti! ', contextInfo: { quotedMessage: { conversation: 'Undangan' } } } } });
  assert.deepEqual(JSON.parse(f.journal.pending()[0].payload), { phone });
});

test('undecrypted LID STOP blocks readiness until an exact persisted mapping resolves both guards', async t => {
  const f = await fixture(t);
  const key = { id: 'INCOMING_03', remoteJid: '12345678:4@lid', fromMe: false };
  await f.runtime.incoming({ key, messageStubType: 2 });
  await f.runtime.incoming({ key, message: { conversation: 'STOP' } });
  assert.equal(f.journal.guards().length, 2);
  f.resume(); f.claims.push(claim()); await f.runtime.tick();
  assert.equal(f.sent.length, 0);
  await f.runtime.updateMapping({ lid: '12345678@lid', pn: phone + '@s.whatsapp.net' });
  assert.equal(f.journal.guards().length, 0);
  const resolutions = f.journal.pending().filter(item => item.action === 'stop').map(item => JSON.parse(item.payload));
  assert.equal(resolutions.filter(item => item.phone === phone && item.resolved_identity).length, 2);
});

test('decrypted non-STOP clears only the exact ciphertext guard; persisted LID repository resolves STOP', async t => {
  const f = await fixture(t, { getPNForLID: async jid => jid === '98765@lid' ? phone + '@s.whatsapp.net' : undefined });
  const key = { id: 'INCOMING_04', remoteJid: '12345@lid', fromMe: false };
  await f.runtime.incoming({ key });
  await f.runtime.incoming({ key: { ...key, id: 'OTHER_INCOMING' }, message: { conversation: 'Terima kasih' } });
  assert.equal(f.journal.guards().length, 1);
  await f.runtime.incoming({ key, message: { conversation: 'Terima kasih' } });
  assert.equal(f.journal.guards().length, 0);
  f.journal.guard('stop:98765@lid:OLD', '98765@lid', 'stop');
  await f.runtime.resolveStoredGuards();
  assert.equal(f.journal.guards().length, 0);
  assert.equal(f.journal.pending().some(item => JSON.parse(item.payload).phone === phone), true);
});

test('STOP received while claim is pending prevents the send invocation', async t => {
  const response = deferred();
  const f = await fixture(t, { apiCall: async action => action === 'claim' ? response.promise : undefined });
  const work = claim(); f.resume();
  const tick = f.runtime.tick();
  await sleep(0);
  f.socket.ev.emit('messages.upsert', { messages: [{ key: { id: 'INCOMING_05', remoteJid: phone + '@s.whatsapp.net', fromMe: false }, message: { conversation: 'STOP' } }] });
  await f.runtime.events; response.resolve(work); await tick;
  assert.equal(f.sent.length, 0);
  assert.equal(f.journal.attempt(work.message_id).status, 'failed');
});

test('conflicting alternate STOP identity remains held during later mapping checks', async t => {
  const f = await fixture(t, { getPNForLID: async () => '6289999999999@s.whatsapp.net' });
  await f.runtime.incoming({ key: { id: 'CONFLICTING_STOP', fromMe: false, remoteJid: phone + '@s.whatsapp.net', remoteJidAlt: '98765@lid' }, message: { conversation: 'STOP' } });
  await f.runtime.resolveStoredGuards();
  assert.equal(f.journal.guards().length, 1);
  assert.equal(f.journal.guards()[0].alternate_jid, '98765@lid');
  f.resume(); f.claims.push(claim()); await f.runtime.tick();
  assert.equal(f.sent.length, 0);
});

test('known out-of-scope STOP does not block; exact old guards resolve without changing consent', async t => {
  const f = await fixture(t); const foreign = '6512345678@s.whatsapp.net';
  const key = { id: 'FOREIGN_STOP', fromMe: false, remoteJid: foreign };
  await f.runtime.incoming({ key, message: { conversation: 'STOP' } });
  assert.equal(f.journal.guards().length, 0);
  assert.equal(f.journal.pending().length, 0);
  assert.equal(f.runtime.ready, true);
  f.journal.guard('cipher:' + foreign + ':OLD', foreign, 'ciphertext');
  f.journal.guard('stop:' + foreign + ':OLD', foreign, 'stop');
  await f.runtime.resolveStoredGuards();
  assert.equal(f.journal.guards().length, 0);
  assert.deepEqual(f.journal.pending().filter(item => JSON.parse(item.payload).out_of_scope).map(item => JSON.parse(item.payload).pn), ['6512345678', '6512345678']);
  assert.equal(f.journal.pending().some(item => JSON.parse(item.payload).phone), false);
});

test('a foreign PN with unresolved or conflicting alternate LID remains held', async t => {
  const f = await fixture(t);
  const key = { id: 'FOREIGN_CONFLICT', fromMe: false, remoteJid: '6512345678@s.whatsapp.net', remoteJidAlt: '998877@lid' };
  await f.runtime.incoming({ key, message: { conversation: 'STOP' } });
  assert.equal(f.journal.guards().length, 1);
  await f.runtime.updateMapping({ lid: key.remoteJidAlt, pn: phone + '@s.whatsapp.net' });
  assert.equal(f.journal.guards().length, 1);
  assert.equal(f.runtime.ready, false);
});

test('a stored foreign LID mapping resolves exact guards but invalid non-pilot PN stays held', async t => {
  const f = await fixture(t); const key = { id: 'FOREIGN_LID_STOP', fromMe: false, remoteJid: '12344321@lid' };
  await f.runtime.incoming({ key, message: { conversation: 'STOP' } });
  await f.runtime.updateMapping({ lid: key.remoteJid, pn: '6512345678@s.whatsapp.net' });
  assert.equal(f.journal.guards().length, 0);
  await f.runtime.incoming({ key: { ...key, id: 'INVALID_PN_STOP', remoteJid: '01234@s.whatsapp.net' }, message: { conversation: 'STOP' } });
  assert.equal(f.journal.guards().length, 1);
});

test('SIGTERM requested during claim also prevents the send invocation', async t => {
  const response = deferred();
  const f = await fixture(t, { apiCall: async action => action === 'claim' ? response.promise : undefined });
  const work = claim(); f.resume();
  const tick = f.runtime.tick(); await sleep(0);
  f.runtime.requestStop(); response.resolve(work); await tick;
  assert.equal(f.sent.length, 0);
  assert.equal(f.journal.attempt(work.message_id).status, 'failed');
});

test('replayed claims cannot send again or overwrite sent evidence', async t => {
  const f = await fixture(t); const work = claim();
  f.claims.push(work, work); f.resume(); await f.runtime.tick(); await f.runtime.sendPromise;
  await f.runtime.rawAck({ tag: 'ack', attrs: { id: work.message_id, class: 'message', from: phone + '@s.whatsapp.net' } });
  await f.runtime.tick();
  assert.equal(f.sent.length, 1);
  assert.equal(f.runtime.restricted, true);
  assert.equal(f.journal.attempt(work.message_id).status, 'sent');
});

test('termination cleans auth independently of unconfirmed logout and acknowledges only observed results', async t => {
  const command = { session_id: sessionId, command_version: 2, logout: true, cleanup: true, deadline: '2027-01-01T12:15:00Z' };
  const f = await fixture(t, { logoutFailure: true, initialPoll: { ok: true, termination: command } });
  assert.equal(f.runtime.shouldExit, true);
  assert.deepEqual(f.counts(), { opened: 1, closed: 1, cleaned: 1 });
  assert.equal(f.calls.some(item => ['claim', 'heartbeat'].includes(item.action)), false);
  assert.deepEqual(f.calls.find(item => item.action === 'terminate_ack').input, { session_id: sessionId, command_version: 2, logout: false, cleanup: true });
  await f.runtime.terminate();
  assert.deepEqual(f.counts(), { opened: 1, closed: 1, cleaned: 1 });
});

test('failed socket close cannot be reported as auth cleanup', async t => {
  const command = { session_id: sessionId, command_version: 1, logout: true, cleanup: true, deadline: '2027-01-01T12:15:00Z' };
  const f = await fixture(t, { closeFailure: true, initialPoll: { ok: true, termination: command } });
  assert.equal(f.runtime.shouldExit, false);
  assert.equal(f.counts().cleaned, 0);
  assert.deepEqual(f.journal.termination(1), { logout: true, cleanup: false });
});

test('never-registered device evidence is distinct from logout and only acknowledged with cleanup', async t => {
  const command = { session_id: sessionId, command_version: 1, logout: true, cleanup: true, deadline: '2027-01-01T12:15:00Z' };
  const f = await fixture(t, { noDevice: true, initialPoll: { ok: true, termination: command } });
  assert.deepEqual(f.calls.find(item => item.action === 'terminate_ack').input, { session_id: sessionId, command_version: 1, logout: false, cleanup: true, no_device: true });
  assert.deepEqual(f.journal.termination(1), { logout: false, cleanup: true, no_device: true });
  assert.equal(f.runtime.shouldExit, true);
});

test('credentials cleared after a confirmed logout are not reported as a never-registered device', async t => {
  const command = { session_id: sessionId, command_version: 1, logout: true, cleanup: true, deadline: '2027-01-01T12:15:00Z' };
  const f = await fixture(t, { clearedAfterLogout: true, initialPoll: { ok: true, termination: command } });
  assert.deepEqual(f.calls.find(item => item.action === 'terminate_ack').input, { session_id: sessionId, command_version: 1, logout: true, cleanup: true });
  assert.deepEqual(f.journal.termination(1), { logout: true, cleanup: true });
});

test('never-registered evidence survives cleanup failure but is sent only after cleanup succeeds', async t => {
  const command = { session_id: sessionId, command_version: 1, logout: true, cleanup: true, deadline: '2027-01-01T12:15:00Z' };
  const options = { noDevice: true, cleanupFailure: true, initialPoll: { ok: true, termination: command } };
  const f = await fixture(t, options);
  assert.deepEqual(f.calls.find(item => item.action === 'terminate_ack').input, { session_id: sessionId, command_version: 1, logout: false, cleanup: false });
  assert.deepEqual(f.journal.termination(1), { logout: false, cleanup: false, no_device: true });
  options.cleanupFailure = false;
  await f.runtime.terminate();
  assert.deepEqual(f.calls.filter(item => item.action === 'terminate_ack').at(-1).input, { session_id: sessionId, command_version: 1, logout: false, cleanup: true, no_device: true });
  assert.deepEqual(f.counts(), { opened: 1, closed: 1, cleaned: 2 });
  assert.equal(f.runtime.shouldExit, true);
});

test('wrong session, expired deadlines, and old command versions cannot operate auth', async t => {
  const f = await fixture(t);
  const command = { session_id: sessionId, command_version: 3, logout: true, cleanup: true, deadline: '2027-01-01T12:15:00Z' };
  for (const invalid of [{ ...command, session_id: randomUUID() }, { ...command, deadline: 'invalid' }, { ...command, deadline: '2027-01-01T12:00:00Z' }]) {
    await assert.rejects(f.runtime.acceptPoll({ termination: invalid }));
  }
  await f.runtime.acceptPoll({ termination: command });
  await assert.rejects(f.runtime.acceptPoll({ termination: { ...command, command_version: 2 } }));
  assert.equal(f.counts().opened, 1);
});

test('a slow QR render is discarded when the socket opens first', async t => {
  const render = deferred(); const f = await fixture(t, { makeQr: () => render.promise });
  f.socket.ev.emit('connection.update', { connection: 'connecting', qr: 'secret-qr' });
  await sleep(0);
  f.socket.ev.emit('connection.update', { connection: 'open' }); render.resolve('data:stale');
  await f.runtime.events;
  assert.equal(f.runtime.qr, undefined);
});
