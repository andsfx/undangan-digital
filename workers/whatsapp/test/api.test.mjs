import test from 'node:test';
import assert from 'node:assert/strict';
import { WorkerApi, WorkerApiError } from '../src/api.mjs';

const options = { endpoint: 'https://invitation.example/api/whatsapp/worker', token: 'private-token', runId: 'process-id' };
test('worker API sends only its scoped envelope and forbids redirects', async () => {
  let request;
  const api = new WorkerApi({ ...options, fetchImpl: async (...args) => { request = args; return Response.json({ ok: true, attempt: null }); } });
  assert.deepEqual(await api.call('claim'), { ok: true, attempt: null });
  assert.equal(request[0], options.endpoint);
  assert.equal(request[1].redirect, 'error');
  assert.equal(request[1].cache, 'no-store');
  assert.equal(request[1].headers.authorization, 'Bearer private-token');
  assert.deepEqual(JSON.parse(request[1].body), { run_id: 'process-id', action: 'claim', input: {} });
});
test('network and server failures never expose tokens or response bodies', async () => {
  for (const fetchImpl of [async () => { throw new Error('private-token'); }, async () => new Response('private-token', { status: 403 }), async () => new Response('private-token'), async () => Response.json({ ok: false, secret: 'private-token' })]) {
    const api = new WorkerApi({ ...options, fetchImpl });
    await assert.rejects(api.call('poll'), error => error instanceof WorkerApiError && !String(error).includes('private-token'));
  }
});
test('declared and streamed response sizes are bounded independently', async () => {
  const streamed = new ReadableStream({ start(controller) { controller.enqueue(new Uint8Array(131073)); controller.close(); } });
  for (const response of [new Response('{}', { headers: { 'content-length': '131073' } }), new Response(streamed)]) {
    await assert.rejects(new WorkerApi({ ...options, fetchImpl: async () => response }).call('poll'), error => error.status === 502);
  }
});
