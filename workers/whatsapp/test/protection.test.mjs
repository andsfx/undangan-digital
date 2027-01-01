import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readFile, lstat, symlink, chmod, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { privateDirectory, protectTree, readToken, removeAuthDirectory } from '../src/protection.mjs';

async function fixture(t) {
  const directory = await mkdtemp(path.join(tmpdir(), 'wa-private-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  return directory;
}
test('auth cleanup only removes the exact auth child and preserves the journal', async t => {
  const root = await privateDirectory(await fixture(t));
  const auth = await privateDirectory(path.join(root, 'auth'));
  const journal = path.join(root, 'journal.sqlite');
  await writeFile(journal, 'audit'); await writeFile(path.join(auth, 'auth.sqlite'), 'session');
  await assert.rejects(removeAuthDirectory(root, root));
  await assert.rejects(removeAuthDirectory(root, path.join(root, 'another')));
  await removeAuthDirectory(root, auth); await removeAuthDirectory(root, auth);
  await assert.rejects(lstat(auth), error => error.code === 'ENOENT');
  assert.equal(await readFile(journal, 'utf8'), 'audit');
});
test('private paths and cleanup reject symlink ancestors and session entries', async t => {
  const root = await fixture(t);
  const outside = path.join(root, 'outside'); const session = path.join(root, 'session');
  await mkdir(outside); await mkdir(session);
  const auth = path.join(session, 'auth');
  await symlink(outside, auth, process.platform === 'win32' ? 'junction' : 'dir');
  await assert.rejects(privateDirectory(path.join(auth, 'nested')), /symlink/i);
  await assert.rejects(protectTree(session), /symlink/i);
  await assert.rejects(removeAuthDirectory(session, auth), /symlink/i);
  assert.equal((await lstat(outside)).isDirectory(), true);
});
test('token reader rejects oversized and shared Linux token files', async t => {
  const root = await fixture(t); const file = path.join(root, 'worker.token');
  await writeFile(file, 'A'.repeat(257), { mode: 0o600 });
  await assert.rejects(readToken(file), /Invalid worker token file/);
  if (process.platform !== 'win32') {
    await writeFile(file, Buffer.alloc(32).toString('base64url'));
    await chmod(file, 0o644);
    await assert.rejects(readToken(file), /0600/);
  }
});
