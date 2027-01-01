import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, lstat, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { socketFactory, verifiedLogout } from '../src/baileys.mjs';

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
  assert.equal((await lstat(path.join(auth, 'auth.sqlite'))).isFile(), true);
  assert.equal(await open({ terminationOnly: true }), null);
});
