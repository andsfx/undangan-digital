import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, lstat, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { EventEmitter } from 'node:events';
import { socketFactory, verifiedLogout, reconnectAndLogout } from '../src/baileys.mjs';

test('logout needs the exact successful server IQ, not a locally resolved write', async () => {
  let requested;
  const valid = { tag: 'iq', attrs: { id: 'logout-id', type: 'result', from: 's.whatsapp.net' } };
  const socket = { authState: { creds: { me: { id: '6281234567890:3@s.whatsapp.net' } } }, generateMessageTag: () => 'logout-id', query: async request => { requested = request; return valid; } };
  await verifiedLogout(socket);
  assert.equal(requested.content[0].tag, 'remove-companion-device');
  assert.equal(requested.content[0].attrs.jid, socket.authState.creds.me.id);
  for (const response of [undefined, { ...valid, tag: 'ack' }, { ...valid, attrs: { ...valid.attrs, id: 'other' } }, { ...valid, attrs: { ...valid.attrs, type: 'error' } }, { ...valid, attrs: { ...valid.attrs, from: 'attacker' } }, { ...valid, content: [{ tag: 'error' }] }]) {
    await assert.rejects(verifiedLogout({ ...socket, query: async () => response }), /not confirmed/);
  }
});
test('installed Baileys SQLite auth and socket initialize and close without connecting', async t => {
  const directory = await mkdtemp(path.join(tmpdir(), 'wa-adapter-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const auth = path.join(directory, 'auth');
  const open = socketFactory(auth);
  assert.equal(await open({ terminationOnly: true }), null);
  const handle = await open();
  assert.equal(typeof handle.socket.connect, 'function');
  assert.equal(handle.socket.authState.creds.registered, false);
  await handle.close(); await handle.close();
  assert.equal(handle.noDeviceAfterClose(), true);
  assert.equal((await lstat(path.join(auth, 'auth.sqlite'))).isFile(), true);
  const unused = await open({ terminationOnly: true });
  assert.equal(unused.noDeviceAfterClose(), true);
  assert.equal(unused.socket, null);
  await unused.close();
});

test('a device identity observed before close prevents a later no-device claim', async t => {
  const directory = await mkdtemp(path.join(tmpdir(), 'wa-adapter-registered-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const handle = await socketFactory(path.join(directory, 'auth'))();
  const creds = handle.socket.authState.creds;
  creds.registered = true;
  creds.me = { id: '6281234567890:3@s.whatsapp.net' };
  handle.socket.ev.emit('creds.update', { registered: true, me: creds.me });
  creds.registered = false;
  delete creds.me;
  await handle.close();
  assert.equal(handle.noDeviceAfterClose(), false);
});

test('terminating a normal authenticated handle reconnects before requesting unlink', async () => {
  const calls = []; const ev = new EventEmitter();
  const socket = { ev, authState: { creds: { registered: true, me: { id: '6281234567890:3@s.whatsapp.net' } } },
    connect: async () => { calls.push('connect'); }, generateMessageTag: () => 'unlink-reconnect',
    query: async () => { calls.push('unlink'); return { tag: 'iq', attrs: { id: 'unlink-reconnect', type: 'result' } }; } };
  const rejectPairing = () => {};
  await reconnectAndLogout(socket, { isRegistered: () => true, rejectPairing, isDenied: () => false });
  assert.deepEqual(calls, ['connect', 'unlink']);
  assert.equal(ev.listenerCount('connection.update'), 0);
  calls.length = 0;
  await assert.rejects(reconnectAndLogout(socket, { isRegistered: () => false, rejectPairing, isDenied: () => false }), /cannot log out/);
  assert.deepEqual(calls, []);
  await assert.rejects(reconnectAndLogout(socket, { isRegistered: () => true, rejectPairing, isDenied: () => true }), /cannot log out/);
  assert.deepEqual(calls, ['connect']);
});
