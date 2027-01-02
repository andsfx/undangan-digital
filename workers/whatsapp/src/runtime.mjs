import { directIdentity, phoneFromJid, pnFromJid, normalizePhone, isStopText, textFromMessage } from './identity.mjs';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MESSAGE_ID = /^[A-Za-z0-9_-]{8,100}$/;
const invalidSession = new Set([401, 403, 411, 440, 500]);

export async function bounded(operation, timeoutMs) {
  let timer;
  try {
    return await Promise.race([Promise.resolve().then(operation), new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error('Operation timed out')), timeoutMs);
    })]);
  } finally { clearTimeout(timer); }
}

// Scheduling delays limit resource use. They are not an account restriction guarantee.
export class WorkerRuntime {
  constructor({ api, journal, sessionId, openSocket, cleanupAuth, makeQr,
    normalizeContent = value => value, messageStatus = {}, ciphertextStub = 2, now = Date.now,
    sendTimeoutMs = 25_000, log = () => {} }) {
    Object.assign(this, { api, journal, sessionId, openSocket, cleanupAuth, makeQr,
      normalizeContent, messageStatus, ciphertextStub, now, sendTimeoutMs, log });
    this.connection = 'connecting';
    this.offlineReceived = false;
    this.ready = false;
    this.epoch = 0;
    this.pendingEvents = 0;
    this.events = Promise.resolve();
    this.apiHealthy = false;
    this.terminating = false;
    this.stopping = false;
    this.restricted = false;
    this.shouldExit = false;
    this.lastHeartbeat = 0;
    this.heartbeatDirty = true;
    this.mapping = new Map();
    this.listeners = [];
    this.journal.recoverPending();
  }

  block(connection = this.connection) {
    this.connection = connection;
    this.ready = false;
    this.epoch++;
    this.heartbeatDirty = true;
  }

  async acceptPoll(data) {
    if (data.termination) {
      const command = data.termination;
      if (command.session_id !== this.sessionId || !Number.isSafeInteger(command.command_version)
        || command.command_version < 1 || command.logout !== true || command.cleanup !== true
        || !Number.isFinite(Date.parse(command.deadline)) || Date.parse(command.deadline) <= this.now()) {
        this.restricted = true;
        this.block('restricted');
        throw new Error('Invalid termination command');
      }
      const previous = Number(this.journal.get('termination_version') || 0);
      if (command.command_version < previous) throw new Error('Stale termination command');
      this.journal.set('termination_version', command.command_version);
      this.terminating = true;
      this.block('closed');
      this.command = command;
      return;
    }
    if (this.terminating || data.session?.id !== this.sessionId || data.session.state !== 'active') {
      this.block('restricted');
      throw new Error('Session not authorized');
    }
    this.session = data.session;
  }

  async start(initialPoll) {
    await this.acceptPoll(initialPoll ?? await this.api.call('poll'));
    this.apiHealthy = true;
    if (this.terminating) return this.terminate();
    await this.heartbeat(false);
    if (this.stopping) return;
    this.handle = await this.openSocket({ terminationOnly: false, onFatal: () => {
      this.restricted = true;
      this.block('restricted');
    } });
    if (!this.handle) throw new Error('Cannot open socket');
    if (this.stopping) { await this.closeHandle(); return; }
    this.attach(this.handle.socket);
    this.connect();
  }

  connect() {
    if (this.connecting || this.stopping || this.terminating || this.restricted) return;
    this.block('connecting');
    this.offlineReceived = false;
    this.connecting = Promise.resolve().then(() => this.socket.connect()).catch(() => {
      if (!this.terminating && !this.stopping) {
        this.block('closed');
        this.reconnectAt = this.now() + 30_000;
      }
    }).finally(() => { this.connecting = null; });
  }

  attach(socket) {
    this.socket = socket;
    const on = (emitter, name, listener) => {
      emitter.on(name, listener);
      this.listeners.push(() => emitter.off(name, listener));
    };
    on(socket.ev, 'connection.update', update => {
      // Block immediately, before any asynchronous event handler or claim can finish.
      if (update.connection === 'close') {
        this.offlineReceived = false;
        this.block('closed');
        this.journal.recoverPending();
        const code = update.lastDisconnect?.error?.output?.statusCode;
        if (invalidSession.has(code)) { this.restricted = true; this.block('restricted'); }
        else this.reconnectAt = this.now() + (code === 515 ? 1_000 : 30_000);
      } else if (update.connection === 'connecting') {
        this.offlineReceived = false;
        this.block('connecting');
      } else if (update.connection === 'open') {
        this.block('open');
        const phone = phoneFromJid(socket.user?.id ?? socket.authState?.creds?.me?.id);
        if (!phone) { this.restricted = true; this.block('restricted'); }
        else this.phone = phone;
      }
      if (update.receivedPendingNotifications === true) this.offlineReceived = true;
      if (update.reachoutTimeLock?.isActive || update.loginFailure || update.passkeyRequired) {
        this.restricted = true;
        this.block('restricted');
      }
      if (update.qr && !this.terminating && !this.stopping && !this.restricted) {
        const qrEpoch = this.epoch;
        this.queueEvent(async () => {
          if (this.terminating || this.stopping || this.restricted) return;
          const qr = await this.makeQr(update.qr);
          if (this.terminating || this.stopping || this.restricted || this.connection === 'open'
            || this.connection === 'closed' || this.epoch !== qrEpoch) return;
          this.qr = qr;
          this.qrExpiresAt = new Date(this.now() + 45_000).toISOString();
          this.heartbeatDirty = true;
        });
      }
      if (update.connection === 'open' || update.connection === 'close') {
        this.qr = undefined;
        this.qrExpiresAt = undefined;
      }
    });
    on(socket.ev, 'messages.upsert', event => this.queueEvent(async () => {
      for (const message of event.messages ?? []) await this.incoming(message);
    }));
    on(socket.ev, 'messages.update', updates => this.queueEvent(async () => {
      for (const item of updates) {
        if (item.update?.message && item.key?.fromMe !== true) {
          await this.incoming({ key: item.key, message: item.update.message });
        }
        await this.receipt(item);
      }
    }));
    on(socket.ev, 'lid-mapping.update', mapping => this.queueEvent(() => this.updateMapping(mapping)));
    on(socket.ev, 'messaging-history.set', event => this.queueEvent(async () => {
      for (const mapping of event.lidPnMappings ?? []) await this.updateMapping(mapping);
      for (const message of event.messages ?? []) await this.incoming(message);
    }));
    on(socket.ev, 'messaging-history.error', () => {
      this.restricted = true;
      this.block('restricted');
    });
    on(socket.ws, 'CB:ack,class:message', node => this.queueEvent(() => this.rawAck(node)));
  }

  queueEvent(work) {
    this.pendingEvents++;
    // Pending events suspend claims. Only an actual block cancels an in-flight
    // claim; normal receipts must not fail the next recipient.
    this.events = this.events.then(work).catch(() => {
      this.restricted = true;
      this.block('restricted');
      this.log('event_processing_failed');
    }).finally(() => { this.pendingEvents--; });
    return this.events;
  }

  async resolveIdentity(...jids) {
    const identities = jids.map(directIdentity).filter(Boolean);
    const pns = new Set();
    let unresolved = identities.length === 0;
    for (const identity of identities) {
      let pn = pnFromJid(identity);
      if (identity.endsWith('@lid')) {
        pn = this.mapping.get(identity);
        if (!pn) {
          try { pn = pnFromJid(await this.socket?.signalRepository?.lidMapping?.getPNForLID(identity)); }
          catch { /* Keep the identity unresolved. */ }
        }
      }
      if (pn) pns.add(pn);
      else unresolved = true;
    }
    // Conflicting PN/LID evidence cannot be guessed into an identity.
    if (unresolved || pns.size !== 1) return { kind: 'unresolved' };
    const pn = [...pns][0];
    const phone = normalizePhone(pn);
    if (phone) return { kind: 'recipient', phone };
    return pn.startsWith('628') ? { kind: 'unresolved' } : { kind: 'out_of_scope', pn };
  }

  async resolvePhone(...jids) {
    const result = await this.resolveIdentity(...jids);
    return result.kind === 'recipient' ? result.phone : null;
  }

  async updateMapping({ lid, pn }) {
    const identity = directIdentity(lid);
    const phone = pnFromJid(pn);
    if (!identity?.endsWith('@lid') || !phone) return;
    const old = this.mapping.get(identity);
    if (old && old !== phone) { this.restricted = true; this.block('restricted'); return; }
    this.mapping.set(identity, phone);
    await this.resolveStoredGuards();
  }

  async resolveStoredGuards() {
    for (const guard of this.journal.guards()) {
      const result = await this.resolveIdentity(guard.jid, guard.alternate_jid);
      if (result.kind === 'out_of_scope') this.journal.resolveOutOfScope(guard.identity, result.pn);
      else if (result.kind === 'recipient' && guard.kind === 'stop') {
        this.journal.resolveGuard(guard.identity, result.phone);
        // The exact message was already decrypted as STOP before this mapping arrived.
        if (guard.identity.startsWith('stop:')) this.journal.resolveGuard('cipher:' + guard.identity.slice(5), result.phone);
      }
    }
  }

  async incoming(message) {
    const key = message.key;
    if (!key || key.fromMe === true || !directIdentity(key.remoteJid)) return;
    const jid = directIdentity(key.remoteJid);
    const id = typeof key.id === 'string' && key.id.length <= 100 ? key.id : null;
    if (!id) { this.restricted = true; this.block('restricted'); return; }
    const cipherKey = 'cipher:' + jid + ':' + id;
    const content = this.normalizeContent(message.message);
    // A missing payload may be an undecrypted STOP. Do not silently skip it.
    // Revoke/protocol stubs are not direct text; only ciphertext/missing content is held.
    if (!content && (!message.messageStubType || message.messageStubType === this.ciphertextStub)) {
      const identity = await this.resolveIdentity(jid, key.remoteJidAlt);
      if (identity.kind === 'out_of_scope') {
        this.journal.resolveOutOfScope(cipherKey, identity.pn);
        return;
      }
      this.journal.guard(cipherKey, jid, 'ciphertext', directIdentity(key.remoteJidAlt));
      this.block();
      return;
    }
    if (!content) return;
    const text = textFromMessage(content, value => value);
    if (!isStopText(text)) {
      // Successfully decrypted content may clear only this message's ciphertext hold.
      this.journal.resolveGuard(cipherKey, undefined, true);
      return;
    }
    const identity = await this.resolveIdentity(jid, key.remoteJidAlt);
    if (identity.kind === 'out_of_scope') {
      this.journal.resolveOutOfScope(cipherKey, identity.pn);
      this.journal.resolveOutOfScope('stop:' + jid + ':' + id, identity.pn);
      return;
    }
    if (identity.kind === 'recipient') {
      const phone = identity.phone;
      this.journal.stop(phone);
      this.journal.resolveGuard(cipherKey, phone);
      this.journal.resolveGuard('stop:' + jid + ':' + id, phone);
    } else {
      this.journal.guard('stop:' + jid + ':' + id, jid, 'stop', directIdentity(key.remoteJidAlt));
      // Keep a prior ciphertext hold until the known STOP has an exact phone mapping.
    }
    this.block();
  }

  async receipt({ key, update }) {
    if (!key || key.fromMe !== true || key.participant || !directIdentity(key.remoteJid)) return;
    const attempt = this.journal.attempt(key.id);
    if (!attempt) return;
    const phone = await this.resolvePhone(key.remoteJid, key.remoteJidAlt);
    if (phone !== attempt.phone) return;
    const status = update?.status;
    const statuses = this.messageStatus;
    if (typeof status !== 'number') return;
    if (status === statuses.READ) this.journal.evidence(key.id, phone, 'read');
    else if (status === statuses.DELIVERY_ACK) this.journal.evidence(key.id, phone, 'delivered');
    else if (status === statuses.SERVER_ACK) this.journal.evidence(key.id, phone, 'sent');
    // A generic ERROR does not prove the send call never crossed the network.
    else if (status === statuses.ERROR) {
      if (this.journal.unknown(key.id, 'whatsapp_error')) this.block();
    }
    this.finishAwaitingEvidence(key.id);
  }

  async rawAck(node) {
    const attrs = node?.attrs;
    if (node?.tag !== 'ack' || attrs?.class !== 'message' || attrs.edit || attrs.participant
      || !directIdentity(attrs.from)) return;
    const attempt = this.journal.attempt(attrs.id);
    if (!attempt) return;
    const phone = await this.resolvePhone(attrs.from);
    if (phone !== attempt.phone) return;
    if (attrs.error || (Array.isArray(node.content) && node.content.some(child => child.tag === 'error'))) {
      this.journal.failed(attrs.id, 'whatsapp_rejected');
      // A message rejection is inspected before any later target is attempted.
      this.restricted = true;
      this.block('restricted');
      this.finishAwaitingEvidence(attrs.id);
      return;
    }
    this.journal.evidence(attrs.id, phone, 'sent');
    this.finishAwaitingEvidence(attrs.id);
  }

  finishAwaitingEvidence(messageId) {
    if (this.awaitingMessageId !== messageId || this.journal.attempt(messageId)?.status === 'pending') return;
    clearTimeout(this.sendTimer);
    this.awaitingMessageId = null;
  }

  async heartbeat(offlineReady) {
    await this.api.call('heartbeat', {
      connection: this.connection,
      ...(this.phone ? { phone: this.phone } : {}),
      ...(this.qr && Date.parse(this.qrExpiresAt) > this.now() ? { qr: this.qr, qr_expires_at: this.qrExpiresAt } : {}),
      offline_ready: offlineReady,
    });
    this.lastHeartbeat = this.now();
    this.heartbeatDirty = false;
  }

  async flushOutbox() {
    for (const item of this.journal.pending()) {
      if (this.terminating || this.stopping) return;
      const payload = JSON.parse(item.payload);
      const response = await this.api.call(item.action, payload);
      // These RPCs pause the server queue. Its preceding poll is now stale;
      // do not use that snapshot to claim again within this tick.
      if ((item.action === 'result' && payload.outcome === 'unknown' && response?.queue_paused !== false)
        || (item.action === 'stop' && payload.unresolved)) {
        if (this.session) this.session.queue_state = 'paused';
      }
      this.journal.acknowledge(item.id);
    }
  }

  async tick() {
    if (this.tickBusy || this.shouldExit || this.stopping) return;
    this.tickBusy = true;
    try {
      await this.acceptPoll(await this.api.call('poll'));
      if (this.terminating) { await this.terminate(); return; }
      if (!this.apiHealthy) {
        this.apiHealthy = true;
        this.block();
        await this.heartbeat(false);
      }
      await this.events;
      await this.resolveStoredGuards();
      await this.flushOutbox();
      // Initial reconciliation must drain local work. Once established, normal
      // event/outbox traffic only suspends claiming, not the connection heartbeat.
      const drained = this.pendingEvents === 0 && this.socket?.ev.isBuffering() === false
        && this.journal.pending().length === 0;
      const ready = this.connection === 'open' && !this.restricted && this.offlineReceived
        && this.journal.guards().length === 0 && (this.ready || drained);
      if (ready !== this.ready) { this.ready = ready; this.heartbeatDirty = true; }
      if (this.heartbeatDirty || this.now() - this.lastHeartbeat >= 20_000) await this.heartbeat(this.ready);
      if (this.connection === 'closed' && !this.restricted && this.reconnectAt <= this.now()) this.connect();
      if (this.canClaim()) await this.claim();
    } catch {
      this.apiHealthy = false;
      this.block();
      this.log('worker_api_or_state_unavailable');
    } finally { this.tickBusy = false; }
  }

  canClaim() {
    return this.apiHealthy && this.ready && !this.restricted && !this.terminating && !this.stopping
      && !this.sendBusy && !this.awaitingMessageId && this.pendingEvents === 0 && this.session?.queue_state === 'running'
      && this.socket?.ev.isBuffering() === false && this.journal.guards().length === 0 && this.journal.pending().length === 0
      && this.session.verified_phone === this.phone;
  }

  async claim() {
    const epoch = this.epoch;
    const claim = await this.api.call('claim');
    if (!claim.attempt_id) return;
    if (!UUID.test(claim.attempt_id) || !MESSAGE_ID.test(claim.message_id ?? '')
      || normalizePhone(claim.phone) !== claim.phone || typeof claim.text !== 'string'
      || claim.text.length < 1 || claim.text.length > 8192) {
      this.restricted = true;
      this.block('restricted');
      throw new Error('Invalid claim');
    }
    if (this.journal.attempt(claim.message_id)) {
      // Replayed claim responses never become another send.
      this.journal.unknown(claim.message_id, 'claim_replayed');
      this.restricted = true;
      this.block('restricted');
      return;
    }
    this.journal.recordAttempt(claim);
    try {
      // A receipt arriving during the claim must be processed and persisted
      // before the final check. STOP/disconnect still cancel via block().
      await bounded(async () => {
        do {
          await this.events;
          await this.flushOutbox();
        } while (epoch === this.epoch && !this.stopping && !this.terminating
          && (this.pendingEvents > 0 || this.journal.pending().length > 0));
      }, 5_000);
    } catch (error) {
      this.journal.failed(claim.message_id, 'blocked_before_send');
      throw error;
    }
    if (epoch !== this.epoch || !this.canClaim()) {
      this.journal.failed(claim.message_id, 'blocked_before_send');
      return;
    }
    this.sendBusy = true;
    this.awaitingMessageId = claim.message_id;
    this.sendTimer = setTimeout(() => {
      if (this.disposed) return;
      const changed = this.journal.unknown(claim.message_id, 'send_timeout');
      this.finishAwaitingEvidence(claim.message_id);
      if (changed) this.block();
    }, this.sendTimeoutMs);
    // Keep sendBusy until the ORIGINAL promise settles, even after timeout.
    this.sendPromise = (async () => {
      // No asynchronous gap between the final local check and send invocation.
      if (epoch !== this.epoch || this.terminating || this.stopping || !this.apiHealthy) {
        this.journal.failed(claim.message_id, 'blocked_before_send');
        this.finishAwaitingEvidence(claim.message_id);
        return;
      }
      return await this.socket.sendMessage(claim.phone + '@s.whatsapp.net', { text: claim.text, linkPreview: null }, { messageId: claim.message_id });
    })().catch(() => {
      if (!this.disposed) {
        const changed = this.journal.unknown(claim.message_id, 'send_exception');
        this.finishAwaitingEvidence(claim.message_id);
        if (changed) this.block();
      }
    }).finally(() => { this.sendBusy = false; });
    // Resolved sendMessage is not a WhatsApp acknowledgement.
  }

  async closeHandle() {
    for (const remove of this.listeners.splice(0)) remove();
    if (this.handle) {
      await this.handle.close();
      this.handle = null;
      this.socket = null;
    }
  }

  async terminate() {
    const command = this.command;
    if (!command || this.terminationBusy) return;
    if (Date.parse(command.deadline) <= this.now()) {
      await this.closeHandle();
      this.shouldExit = true;
      return;
    }
    this.terminationBusy = true;
    try {
      this.terminating = true;
      this.block('closed');
      this.journal.recoverPending();
      let progress = this.journal.termination(command.command_version);
      if (!progress.logout && !progress.cleanup && !progress.no_device) {
        try {
          if (!this.handle) {
            this.handle = await this.openSocket({ terminationOnly: true });
            this.socket = this.handle?.socket;
          }
          if (this.handle && Date.parse(command.deadline) > this.now()) {
            await bounded(() => this.handle.logoutVerified(), 20_000);
            this.journal.terminationResult(command.command_version, 'logout');
          }
        } catch { this.log('logout_confirmation_pending'); }
      }
      // Cleanup proceeds independently after a failed or unconfirmed logout.
      if (!progress.cleanup) {
        try {
          const handle = this.handle;
          await this.closeHandle();
          if (!this.phone && !this.journal.termination(command.command_version).logout
            && handle?.noDeviceAfterClose?.() === true) {
            this.journal.terminationResult(command.command_version, 'no_device');
          }
          if (Date.parse(command.deadline) > this.now()) {
            await this.cleanupAuth();
            this.journal.terminationResult(command.command_version, 'cleanup');
          }
        } catch { this.log('auth_cleanup_pending'); }
      }
      progress = this.journal.termination(command.command_version);
      const { no_device, ...observed } = progress;
      await this.api.call('terminate_ack', { session_id: this.sessionId,
        command_version: command.command_version, ...observed, ...(no_device && progress.cleanup ? { no_device: true } : {}) });
      if (progress.cleanup) this.shouldExit = true;
    } finally { this.terminationBusy = false; }
  }

  requestStop() {
    this.stopping = true;
    this.block('closed');
  }

  async shutdown() {
    this.requestStop();
    this.journal.recoverPending();
    if (!this.terminating) {
      try { await this.api.call('shutdown'); } catch { /* Lease expiry also pauses the queue. */ }
    }
    try { await this.closeHandle(); } finally {
      await this.events;
      clearTimeout(this.sendTimer);
      if (this.sendPromise) {
        try { await bounded(() => this.sendPromise, 2_000); } catch { /* Already recorded as unknown. */ }
      }
      this.disposed = true;
    }
  }
}
