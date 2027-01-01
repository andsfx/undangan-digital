import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';
import QRCode from 'qrcode';
import { normalizeMessageContent, WAMessageStatus, WAMessageStubType } from '@whiskeysockets/baileys';
import { loadConfig } from './config.mjs';
import { WorkerApi } from './api.mjs';
import { Journal } from './journal.mjs';
import { privateDirectory, protectTree, removeAuthDirectory } from './protection.mjs';
import { socketFactory } from './baileys.mjs';
import { WorkerRuntime } from './runtime.mjs';

// Apply before creating SQLite, WAL, temporary files, or Baileys state.
process.umask(0o077);
const log = code => process.stdout.write(JSON.stringify({ time: new Date().toISOString(), code }) + '\n');
let runtime;
let journal;
let stopping = false;
const abortSleep = new AbortController();
const requestStop = () => { stopping = true; runtime?.requestStop(); abortSleep.abort(); };
process.once('SIGTERM', requestStop);
process.once('SIGINT', requestStop);

async function main() {
  const config = await loadConfig();
  const api = new WorkerApi({ endpoint: config.endpoint, token: config.token, runId: randomUUID() });
  // Acquire the server lease and authorization before opening or creating auth state.
  const initialPoll = await api.call('poll');
  if (stopping) return;
  const stateDirectory = await privateDirectory(config.stateDirectory);
  const sessionRoot = await privateDirectory(path.join(stateDirectory, config.sessionId));
  await protectTree(sessionRoot);
  journal = new Journal(path.join(sessionRoot, 'journal.sqlite'), config.sessionId);
  const authDirectory = path.join(sessionRoot, 'auth');
  runtime = new WorkerRuntime({
    api, journal, sessionId: config.sessionId, openSocket: socketFactory(authDirectory),
    cleanupAuth: () => removeAuthDirectory(sessionRoot, authDirectory),
    makeQr: text => QRCode.toDataURL(text, { errorCorrectionLevel: 'M', width: 320, margin: 2 }),
    normalizeContent: normalizeMessageContent, messageStatus: WAMessageStatus,
    ciphertextStub: WAMessageStubType.CIPHERTEXT, log,
  });
  if (stopping) return;
  await runtime.start(initialPoll);
  log('worker_started');
  while (!stopping && !runtime.shouldExit) {
    await runtime.tick();
    if (!stopping && !runtime.shouldExit) {
      try { await sleep(10_000, undefined, { signal: abortSleep.signal }); } catch { /* Signal ends the wait. */ }
    }
  }
}

try {
  await main();
} catch {
  log('worker_start_or_runtime_failed');
  process.exitCode = 1;
} finally {
  try { await runtime?.shutdown(); } catch { log('worker_shutdown_incomplete'); process.exitCode = 1; }
  try { journal?.close(); } catch { log('worker_journal_close_failed'); process.exitCode = 1; }
  log('worker_stopped');
}
