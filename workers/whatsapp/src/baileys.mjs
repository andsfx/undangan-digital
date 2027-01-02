import { lstat } from 'node:fs/promises';
import path from 'node:path';
import makeWASocket, { useSqliteAuthState } from '@whiskeysockets/baileys';
import { privateDirectory, protectTree } from './protection.mjs';
import { bounded } from './runtime.mjs';

const silentLogger = { level: 'silent', trace() {}, debug() {}, info() {}, warn() {}, error() {}, fatal() {}, child() { return this; } };

// The installed logout() resolves after writing the request. Use an IQ response
// as unlink proof; do not turn a successful local socket close into confirmation.
export async function verifiedLogout(socket) {
  const jid = socket.authState?.creds?.me?.id;
  if (!jid) throw new Error('No registered device');
  const id = socket.generateMessageTag();
  const response = await socket.query({
    tag: 'iq', attrs: { to: 's.whatsapp.net', type: 'set', id, xmlns: 'md' },
    content: [{ tag: 'remove-companion-device', attrs: { jid, reason: 'user_initiated' } }],
  }, 8_000);
  if (response?.tag !== 'iq' || response.attrs?.id !== id || response.attrs.type !== 'result'
    || (response.attrs.from && response.attrs.from !== 's.whatsapp.net')
    || (Array.isArray(response.content) && response.content.some(node => node.tag === 'error'))) {
    throw new Error('Unlink not confirmed');
  }
}

export async function reconnectAndLogout(socket, { isRegistered, rejectPairing, isDenied }) {
  if (!isRegistered()) throw new Error('Session cannot log out');
  // A normal runtime handle may be closed or still connecting when revoked.
  // connect() is idempotent while open/connecting in the installed adapter.
  socket.ev.on('connection.update', rejectPairing);
  try {
    await bounded(() => socket.connect(), 8_000);
    if (isDenied() || !isRegistered()) throw new Error('Session cannot log out');
    await verifiedLogout(socket);
  } finally { socket.ev.off('connection.update', rejectPairing); }
}

export function socketFactory(authDirectory) {
  return async ({ terminationOnly = false, onFatal = () => {} } = {}) => {
    const dbPath = path.join(authDirectory, 'auth.sqlite');
    if (terminationOnly) {
      try { if (!(await lstat(dbPath)).isFile()) return null; }
      catch (error) { if (error.code === 'ENOENT') return null; throw error; }
    }
    await privateDirectory(authDirectory);
    await protectTree(authDirectory);
    const auth = await useSqliteAuthState({ dbPath, driver: 'node:sqlite' });
    if (terminationOnly && auth.state.creds.registered === false && !auth.state.creds.me?.id) {
      await auth.close();
      return { socket: null, close: async () => {}, noDeviceAfterClose: () => true,
        logoutVerified: async () => { throw new Error('No registered device'); } };
    }
    let socket;
    try {
      socket = makeWASocket({
        auth: auth.state, logger: silentLogger, autoConnect: false, reconnect: false,
        syncFullHistory: false, shouldSyncHistoryMessage: () => false,
        markOnlineOnConnect: false, enableRecentMessageCache: false,
        persistAllMessageSecrets: false, getMessage: async () => undefined,
      });
    } catch (error) { await auth.close(); throw error; }
    let closed = false;
    let closeCompleted = false;
    let closing;
    let terminationDenied = false;
    let credsWrites = Promise.resolve();
    let registeredObserved = auth.state.creds.registered !== false || Boolean(auth.state.creds.me?.id);
    const observeRegistration = () => {
      registeredObserved ||= auth.state.creds.registered !== false || Boolean(auth.state.creds.me?.id);
    };
    const saveCreds = () => {
      observeRegistration();
      if (closed) return;
      credsWrites = credsWrites.then(() => auth.saveCreds()).catch(() => { onFatal(); });
    };
    socket.ev.on('creds.update', saveCreds);
    const rejectPairing = update => {
      if (update.qr || update.loginFailure || update.passkeyRequired) {
        terminationDenied = true;
        void socket.destroy().catch(() => {});
      }
    };
    if (terminationOnly) socket.ev.on('connection.update', rejectPairing);
    const handle = {
      socket,
      close() {
        return closing ??= (async () => {
          observeRegistration();
          closed = true;
          socket.ev.off('connection.update', rejectPairing);
          let failure;
          try { await socket.destroy(); } catch (error) { failure = error; }
          socket.ev.off('creds.update', saveCreds);
          observeRegistration();
          try { await credsWrites; await auth.close(); } catch (error) { failure ??= error; }
          if (failure) throw failure;
          closeCompleted = true;
        })();
      },
      async logoutVerified() {
        await reconnectAndLogout(socket, {
          isRegistered: () => auth.state.creds.registered === true && Boolean(auth.state.creds.me?.id),
          rejectPairing, isDenied: () => terminationDenied,
        });
      },
      noDeviceAfterClose: () => closeCompleted && !registeredObserved
        && auth.state.creds.registered === false && !auth.state.creds.me?.id,
    };
    try { await protectTree(authDirectory); }
    catch (error) { await handle.close(); throw error; }
    return handle;
  };
}
