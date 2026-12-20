import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { proto } from '../WAProto/index.js';
import { assertPublicHttpUrl } from '../src/Utils/link-preview.js';
import { getHttpStream, getUrlFromDirectPath, isWhatsAppMediaHost, downloadContentFromMessage } from '../src/Utils/messages-media.js';
import { verifyNoiseCertificateChain } from '../src/Utils/noise-handler.js';
import { Curve } from '../src/Utils/crypto.js';

test('assertPublicHttpUrl-rejects-non-public-and-non-http', async () => {
    for (const url of [
        'http://127.0.0.1/',
        'http://10.1.2.3/x',
        'http://192.168.0.10/',
        'http://169.254.169.254/latest/meta-data',
        'http://[::1]/',
        'http://[::ffff:127.0.0.1]/',
        'ftp://8.8.8.8/file',
        'file:///etc/passwd',
        'not a url'
    ]) {
        await assert.rejects(() => assertPublicHttpUrl(url), { isBoom: true }, url);
    }
});

test('assertPublicHttpUrl-accepts-public-ip-literal', async () => {
    assert.equal(await assertPublicHttpUrl('https://8.8.8.8/'), '8.8.8.8');
});

test('isWhatsAppMediaHost', () => {
    assert.equal(isWhatsAppMediaHost('mmg.whatsapp.net'), true);
    assert.equal(isWhatsAppMediaHost('MMG.WHATSAPP.NET'), true);
    // placeholder host does not resolve and is never trusted
    assert.equal(isWhatsAppMediaHost('a.whatsapp.net'), false);
    assert.equal(isWhatsAppMediaHost('whatsapp.net'), false);
    assert.equal(isWhatsAppMediaHost('evilwhatsapp.net'), false);
    assert.equal(isWhatsAppMediaHost('mmg.whatsapp.net.evil.example'), false);
});

test('getUrlFromDirectPath-keeps-the-host', () => {
    assert.equal(getUrlFromDirectPath('/v/t62/file.enc?ccb=1'), 'https://mmg.whatsapp.net/v/t62/file.enc?ccb=1');
    for (const bad of ['@evil.example/x', '.evil.example/x', '//evil.example/x', 'v/t62/x', undefined]) {
        assert.throws(() => getUrlFromDirectPath(bad), { statusCode: 400 }, String(bad));
    }
});

test('downloadContentFromMessage-refuses-sender-chosen-url', async () => {
    await assert.rejects(
        () => downloadContentFromMessage({ mediaKey: Buffer.alloc(32), url: 'https://evil.example/file' }, 'image'),
        { statusCode: 400 }
    );
    await assert.rejects(
        () => downloadContentFromMessage({ mediaKey: Buffer.alloc(32), url: 'http://mmg.whatsapp.net/file' }, 'image'),
        { statusCode: 400 }
    );
    await assert.rejects(() => downloadContentFromMessage({ mediaKey: Buffer.alloc(32) }, 'image'), { statusCode: 400 });
});

test('getHttpStream-checks-redirects-only-when-asked', async () => {
    const server = http.createServer((req, res) => {
        if (req.url === '/redirect') {
            res.writeHead(302, { Location: 'http://example.invalid/elsewhere' });
            res.end();
        } else {
            res.writeHead(200);
            res.end('ok');
        }
    });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    try {
        const base = `http://127.0.0.1:${server.address().port}`;
        await assert.rejects(() => getHttpStream(`${base}/redirect`, { isAllowedRedirect: () => false }), {
            message: 'Media redirect is not allowed'
        });
        // plain request without a check still works
        const stream = await getHttpStream(`${base}/ok`);
        const chunks = [];
        for await (const chunk of stream) chunks.push(chunk);
        assert.equal(Buffer.concat(chunks).toString(), 'ok');
    } finally {
        server.close();
    }
});

const buildChain = ({ rootSerial = 0, intermediateSerial = 7, leafIssuer = 7, leafKeyOverride } = {}) => {
    const root = Curve.generateKeyPair();
    const intermediate = Curve.generateKeyPair();
    const serverStatic = Curve.generateKeyPair();
    const intermediateDetails = proto.CertChain.NoiseCertificate.Details.encode({
        serial: intermediateSerial,
        issuerSerial: rootSerial,
        key: intermediate.public
    }).finish();
    const leafDetails = proto.CertChain.NoiseCertificate.Details.encode({
        serial: 99,
        issuerSerial: leafIssuer,
        key: leafKeyOverride ?? serverStatic.public
    }).finish();
    const chain = proto.CertChain.encode({
        intermediate: { details: intermediateDetails, signature: Curve.sign(root.private, intermediateDetails) },
        leaf: { details: leafDetails, signature: Curve.sign(intermediate.private, leafDetails) }
    }).finish();
    return { chain, root: { publicKey: root.public, serial: rootSerial }, serverStatic };
};

test('verifyNoiseCertificateChain-accepts-a-valid-chain', () => {
    const { chain, root, serverStatic } = buildChain();
    verifyNoiseCertificateChain(chain, serverStatic.public, root);
});

test('verifyNoiseCertificateChain-rejects-bad-chains', () => {
    const good = buildChain();
    // chain replayed next to a different static key
    assert.throws(() => verifyNoiseCertificateChain(good.chain, Curve.generateKeyPair().public, good.root), { statusCode: 400 });
    // leaf not issued by the intermediate
    const wrongIssuer = buildChain({ leafIssuer: 8 });
    assert.throws(() => verifyNoiseCertificateChain(wrongIssuer.chain, wrongIssuer.serverStatic.public, wrongIssuer.root), {
        statusCode: 400
    });
    // intermediate not issued by the pinned root
    assert.throws(() => verifyNoiseCertificateChain(good.chain, good.serverStatic.public, { ...good.root, serial: 5 }), {
        statusCode: 400
    });
    // signed by another root
    assert.throws(
        () => verifyNoiseCertificateChain(good.chain, good.serverStatic.public, { ...good.root, publicKey: Curve.generateKeyPair().public }),
        { statusCode: 400 }
    );
    // garbage
    assert.throws(() => verifyNoiseCertificateChain(Buffer.from([1, 2, 3]), good.serverStatic.public, good.root), { statusCode: 400 });
});
