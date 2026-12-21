import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { messageSecretCrypto as c } from '../src/Utils/message-secret-crypto.js';
const kat = JSON.parse(readFileSync(new URL('./fixtures/message-secret-kat.json', import.meta.url), 'utf8'));
const b = h => Buffer.from(h, 'hex');
const hex = x => Buffer.from(x).toString('hex');

for (const v of kat.addon) {
  test(`addon KAT: ${v.name}`, () => {
    // key derivation matches the upstream vector byte for byte
    assert.equal(hex(c.deriveAddonKey(b(v.secret), v.stanzaId, v.originalSender, v.addonSender, v.useCase)), v.key);
    // sealing reproduces the vector's ciphertext exactly
    const ct = c.encryptAddon(b(v.plaintext), b(v.secret), b(v.iv), v.stanzaId, { originalSender: v.originalSender, addonSender: v.addonSender }, v.useCase);
    assert.equal(hex(ct), v.ciphertext);
    // opening the vector's ciphertext returns the plaintext, found at index 1 behind a wrong pair
    const { plaintext, index } = c.decryptAddon(b(v.ciphertext), b(v.iv), b(v.secret), v.stanzaId,
      [{ originalSender: 'wrong@s.whatsapp.net', addonSender: v.addonSender }, { originalSender: v.originalSender, addonSender: v.addonSender }], v.useCase);
    assert.equal(hex(plaintext), v.plaintext);
    assert.equal(index, 1);
  });
}
for (const v of kat.bot) {
  test(`bot KAT: ${v.name}`, () => {
    const cand = { msgId: v.msgId, targetSender: v.targetSender, botJid: v.botJid };
    assert.equal(hex(c.deriveBotMessageKey(b(v.secret), cand)), v.key);
    assert.equal(hex(c.encryptBotMessage(b(v.plaintext), b(v.secret), b(v.iv), cand)), v.ciphertext);
    const r = c.decryptBotMessage(b(v.ciphertext), b(v.iv), b(v.secret), [{ ...cand, msgId: 'nope' }, cand]);
    assert.equal(hex(r.plaintext), v.plaintext); assert.equal(r.index, 1);
  });
}
test('rejects bad secret / iv / payload / tampering', () => {
  const v = kat.addon[0]; const p = { originalSender: v.originalSender, addonSender: v.addonSender };
  assert.throws(() => c.decryptAddon(b(v.ciphertext), b(v.iv), Buffer.alloc(31), v.stanzaId, [p], v.useCase), /invalid messageSecret size/);
  assert.throws(() => c.decryptAddon(b(v.ciphertext), Buffer.alloc(11), b(v.secret), v.stanzaId, [p], v.useCase), /invalid IV size/);
  assert.throws(() => c.decryptAddon(Buffer.alloc(8), b(v.iv), b(v.secret), v.stanzaId, [p], v.useCase), /too short/);
  assert.throws(() => c.decryptAddon(b(v.ciphertext), b(v.iv), b(v.secret), v.stanzaId, [], v.useCase), /no JID candidates/);
  const bad = Buffer.from(v.ciphertext, 'hex'); bad[0] ^= 1;
  assert.throws(() => c.decryptAddon(bad, b(v.iv), b(v.secret), v.stanzaId, [p], v.useCase), /GCM tag verification failed/);
});
