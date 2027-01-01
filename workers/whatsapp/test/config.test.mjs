import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { loadConfig } from '../src/config.mjs';

test('configuration binds an HTTPS endpoint, session and private canonical token', async t => {
  const directory = await mkdtemp(path.join(tmpdir(), 'wa-config-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const file = path.join(directory, 'worker.token');
  const token = Buffer.alloc(32, 7).toString('base64url');
  await writeFile(file, token + '\n', { mode: 0o600 });
  const env = { WA_WORKER_URL: 'https://invitation.example/api/whatsapp/worker', WA_SESSION_ID: '00000000-0000-4000-8000-000000000001', WA_STATE_DIR: directory, WA_TOKEN_FILE: file };
  assert.equal((await loadConfig(env)).token, token);
  for (const WA_WORKER_URL of ['http://invitation.example/api/whatsapp/worker', 'https://user:pass@invitation.example/api/whatsapp/worker', 'https://invitation.example/api/whatsapp/worker?x=1', 'https://invitation.example/api/whatsapp/worker#x', 'https://invitation.example/another']) {
    await assert.rejects(loadConfig({ ...env, WA_WORKER_URL }));
  }
  await assert.rejects(loadConfig({ ...env, WA_SESSION_ID: '../outside' }));
  await assert.rejects(loadConfig({ ...env, WA_STATE_DIR: 'relative' }));
  await assert.rejects(loadConfig({ ...env, WA_TOKEN_FILE: 'relative.token' }));
  // All 43 characters are valid base64url, but the final unused bits must be zero.
  await writeFile(file, 'A'.repeat(42) + 'B');
  await assert.rejects(loadConfig(env), /Invalid worker token/);
});
