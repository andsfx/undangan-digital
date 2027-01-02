// Keep this rule in sync with lib/whatsapp/phone.ts and the SQL normalizer.
export function normalizePhone(input) {
  if (typeof input !== 'string') return null;
  let phone = input.replace(/[\s().\-\u200B\u200E\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/gu, '');
  if (!/^\+?[0-9]+$/.test(phone)) return null;
  if (phone.startsWith('+') && !phone.startsWith('+628')) return null;
  if (phone.startsWith('+')) phone = phone.slice(1);
  if (phone.startsWith('08')) phone = `62${phone.slice(1)}`;
  return /^628[0-9]{6,12}$/.test(phone) ? phone : null;
}

export function directIdentity(jid) {
  if (typeof jid !== 'string') return null;
  const match = /^([0-9]{1,32})(?::[0-9]{1,5})?@(s\.whatsapp\.net|lid)$/.exec(jid);
  return match ? `${match[1]}@${match[2]}` : null;
}

export function phoneFromJid(jid) {
  const identity = directIdentity(jid);
  return identity?.endsWith('@s.whatsapp.net') ? normalizePhone(identity.split('@')[0]) : null;
}

// Keep a known PN distinct from an unmapped LID, including numbers outside
// this pilot. Invalid/ambiguous values must never clear a STOP guard.
export function pnFromJid(jid) {
  const identity = directIdentity(jid);
  if (!identity?.endsWith('@s.whatsapp.net')) return null;
  const pn = identity.split('@')[0];
  return /^[1-9][0-9]{5,14}$/.test(pn) ? pn : null;
}

export function isStopText(text) {
  return typeof text === 'string' && /^[\s.,!?:;()\[\]{}'"\-]*(STOP|BERHENTI)[\s.,!?:;()\[\]{}'"\-]*$/iu.test(text);
}

export function textFromMessage(message, normalizeContent = value => value) {
  const content = normalizeContent(message);
  // Read the actual reply text. Never match contextInfo.quotedMessage.
  return content?.conversation ?? content?.extendedTextMessage?.text ?? '';
}
