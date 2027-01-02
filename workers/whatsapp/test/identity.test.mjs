import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizePhone, directIdentity, phoneFromJid, pnFromJid, isStopText, textFromMessage } from '../src/identity.mjs';

test('Indonesian mobile aliases share one canonical identity', () => {
  for (const input of ['081234567890', '6281234567890', '+62 812-3456-7890', ' (0812).3456-7890', '\u200B+62\u202A 812\u2069-3456-7890\uFEFF']) {
    assert.equal(normalizePhone(input), '6281234567890', input);
  }
  assert.equal(normalizePhone('628123456'), '628123456');
  assert.equal(normalizePhone('628123456789012'), '628123456789012');
});

test('malformed, non-Indonesian and ambiguous prefixes are rejected', () => {
  for (const input of [undefined, null, 6281234567890, '', '+62 081234567890', '62081234567890', '+12025550123', '006281234567890', '++6281234567890', '62812abc7890', '62812/34567890', '62812345', '6281234567890123', '６２８１２３４５６７８９０']) {
    assert.equal(normalizePhone(input), null);
  }
});

test('only direct PN and LID JIDs can identify a sender', () => {
  assert.equal(directIdentity('6281234567890:123@s.whatsapp.net'), '6281234567890@s.whatsapp.net');
  assert.equal(directIdentity('123456789:1@lid'), '123456789@lid');
  assert.equal(phoneFromJid('6281234567890:3@s.whatsapp.net'), '6281234567890');
  assert.equal(phoneFromJid('123456789@lid'), null);
  assert.equal(pnFromJid('6512345678:2@s.whatsapp.net'), '6512345678');
  assert.equal(pnFromJid('0123456789@s.whatsapp.net'), null);
  assert.equal(pnFromJid('123456789@lid'), null);
  for (const jid of ['6281234567890@g.us', 'status@broadcast', '123@newsletter', '6281234567890:123456@s.whatsapp.net', '12345678901234567890123456789012345@lid', '081234567890@lid', undefined]) {
    if (jid === '081234567890@lid') assert.equal(phoneFromJid(jid), null);
    else assert.equal(directIdentity(jid), null);
  }
});

test('STOP matches the actual reply and permits surrounding punctuation', () => {
  for (const text of ['stop', ' BERHENTI! \n', '(Stop).', '\t\nberhenti?']) assert.equal(isStopText(text), true);
  for (const text of ['please stop', 'Jangan berhenti', 'STOP sekarang', 'nonstop', '', undefined]) assert.equal(isStopText(text), false);
  const quoted = { extendedTextMessage: { text: 'Terima kasih', contextInfo: { quotedMessage: { conversation: 'STOP' } } } };
  assert.equal(textFromMessage(quoted), 'Terima kasih');
  assert.equal(textFromMessage({ contextInfo: quoted.extendedTextMessage.contextInfo }), '');
  assert.equal(textFromMessage({ ephemeralMessage: { message: { conversation: 'STOP' } } }, value => value.ephemeralMessage.message), 'STOP');
});
