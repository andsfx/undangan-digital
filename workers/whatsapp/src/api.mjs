export class WorkerApiError extends Error {
  constructor(status = 0) {
    super(`Worker API request rejected (${status})`);
    this.status = status;
  }
}

export class WorkerApi {
  constructor({ endpoint, token, runId, fetchImpl = fetch, timeoutMs = 10_000 }) {
    Object.assign(this, { endpoint, token, runId, fetchImpl, timeoutMs });
  }
  async call(action, input = {}) {
    let response;
    try {
      response = await this.fetchImpl(this.endpoint, {
        method: 'POST', redirect: 'error', cache: 'no-store',
        headers: { authorization: `Bearer ${this.token}`, 'content-type': 'application/json' },
        body: JSON.stringify({ run_id: this.runId, action, input }),
        signal: AbortSignal.timeout(this.timeoutMs),
      });
    } catch { throw new WorkerApiError(); }
    if (!response.ok) throw new WorkerApiError(response.status);
    // QR responses are bounded; never include a server response body in logs.
    const declaredLength = Number(response.headers.get('content-length') || 0);
    if (declaredLength > 131072) throw new WorkerApiError(502);
    let data;
    try {
      const reader = response.body.getReader();
      let size = 0;
      const chunks = [];
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > 131072) { await reader.cancel(); throw new WorkerApiError(502); }
        chunks.push(value);
      }
      data = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    } catch { throw new WorkerApiError(502); }
    if (!data || data.ok !== true) throw new WorkerApiError(409);
    return data;
  }
}
