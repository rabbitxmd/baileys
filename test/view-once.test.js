import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readViewOnce, viewOnceInfo } from '../src/Utils/view-once.js';

const media = { mediaKey: new Uint8Array(32), directPath: '/v/t62/x', mimetype: 'image/jpeg' };
const wrapped = (key, inner) => ({ [key]: { message: inner } });

test('reads the content type through each view-once wrapper', () => {
    for (const key of ['viewOnceMessage', 'viewOnceMessageV2', 'viewOnceMessageV2Extension']) {
        const info = viewOnceInfo(wrapped(key, { imageMessage: media }));
        assert.equal(info.type, 'imageMessage', key);
        assert.equal(info.hasMedia, true, key);
    }
});

test('unwraps nested wrappers and skips the context info entry', () => {
    const raw = wrapped('ephemeralMessage', { messageContextInfo: {}, ...wrapped('viewOnceMessageV2', { videoMessage: media }) });
    const info = viewOnceInfo(raw);
    assert.equal(info.type, 'videoMessage');
    assert.equal(info.hasMedia, true);
});

test('a placeholder without a media key or path has no media', () => {
    assert.equal(viewOnceInfo(wrapped('viewOnceMessage', { imageMessage: { mimetype: 'image/jpeg' } })).hasMedia, false);
    assert.equal(viewOnceInfo(wrapped('viewOnceMessage', { imageMessage: { mediaKey: new Uint8Array(32) } })).hasMedia, false);
});

test('empty input gives null', () => {
    assert.equal(viewOnceInfo(null), null);
    assert.equal(viewOnceInfo({}), null);
    assert.equal(viewOnceInfo({ messageContextInfo: {} }), null);
});

test('without media and without a way to ask for it, the result has no buffer', async () => {
    const quoted = { key: { id: 'A1', remoteJid: 'g@g.us' }, message: wrapped('viewOnceMessageV2', { imageMessage: {} }) };
    const result = await readViewOnce({}, quoted);
    assert.equal(result.type, 'imageMessage');
    assert.equal(result.buffer, null);
    assert.equal(await readViewOnce({}, { key: { id: 'A2' } }), null);
});

test('asks the phone to resend, looks in the store, and gives up after the tries', async () => {
    const asked = [];
    const sock = { requestPlaceholderResend: async (key) => { asked.push(key); return 'REQ1'; } };
    const lookups = [];
    const store = {
        loadMessage: async (jid, id) => { lookups.push(['message', jid, id]); return undefined; },
        loadMessageById: async (id) => { lookups.push(['byId', id]); return undefined; }
    };
    const quoted = { key: { id: 'A3', remoteJid: 'g@g.us', participant: 'p@s.whatsapp.net', fromMe: false }, message: wrapped('viewOnceMessage', { imageMessage: {} }) };
    const result = await readViewOnce(sock, quoted, { store, tries: 2, intervalMs: 1 });
    assert.deepEqual(asked, [{ remoteJid: 'g@g.us', id: 'A3', fromMe: false, participant: 'p@s.whatsapp.net' }]);
    assert.equal(result.buffer, null);
    assert.ok(lookups.some(([kind, , id]) => kind === 'message' && id === 'A3'));
    assert.ok(lookups.some(([kind, id]) => kind === 'byId' && id === 'REQ1'), 'also looks for the resend by its request id');
});

test('a failed resend request does not throw', async () => {
    const sock = { requestPlaceholderResend: async () => { throw new Error('offline'); } };
    const quoted = { key: { id: 'A4', remoteJid: 'g@g.us' }, message: wrapped('viewOnceMessage', { imageMessage: {} }) };
    const result = await readViewOnce(sock, quoted, { tries: 1, intervalMs: 1 });
    assert.equal(result.buffer, null);
});

test('stops waiting as soon as the store has the media', async () => {
    let calls = 0;
    const sock = { requestPlaceholderResend: async () => 'REQ2' };
    const store = {
        loadMessage: async () => (++calls > 2 ? { message: wrapped('viewOnceMessageV2', { imageMessage: media }) } : undefined)
    };
    const quoted = { key: { id: 'A5', remoteJid: 'g@g.us' }, message: wrapped('viewOnceMessageV2', { imageMessage: {} }) };
    // The download needs the network and a real media key, so only the lookup is checked: it must reach
    // the download step (and fail there) instead of running all its tries.
    await assert.rejects(readViewOnce(sock, quoted, { store, tries: 10, intervalMs: 1 }));
    assert.ok(calls <= 4, `stopped early (${calls} lookups)`);
});
