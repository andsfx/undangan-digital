import path from 'node:path';
import { readToken } from './protection.mjs';

export async function loadConfig(env = process.env) {
  const endpoint = new URL(env.WA_WORKER_URL ?? '');
  if (endpoint.protocol !== 'https:' || endpoint.username || endpoint.password || endpoint.search || endpoint.hash || endpoint.pathname !== '/api/whatsapp/worker') {
    throw new Error('WA_WORKER_URL must be an HTTPS worker endpoint');
  }
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(env.WA_SESSION_ID ?? '')) throw new Error('WA_SESSION_ID is required');
  if (!path.isAbsolute(env.WA_STATE_DIR ?? '')) throw new Error('WA_STATE_DIR must be absolute');
  return { endpoint: endpoint.href, sessionId: env.WA_SESSION_ID, stateDirectory: path.resolve(env.WA_STATE_DIR), token: await readToken(env.WA_TOKEN_FILE ?? '') };
}
