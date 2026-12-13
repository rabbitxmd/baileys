import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { loadRustGroupBridge, senderKeyRecordProtoToJson } from '../src/Signal/rust-group.js';

// Minimal protobuf writers for the sender key record layout.
const varint = (n) => {
    const out = [];
    let v = n;
    while (v > 0x7f) {
        out.push((v & 0x7f) | 0x80);
        v = Math.floor(v / 128);
    }
    out.push(v);
    return Buffer.from(out);
};
const field = (number, wire, payload) => Buffer.concat([varint(number * 8 + wire), payload]);
const varintField = (number, value) => field(number, 0, varint(value));
const bytesField = (number, bytes) => field(number, 2, Buffer.concat([varint(bytes.length), Buffer.from(bytes)]));

const buildRecord = (states) => Buffer.concat(states.map((s) => bytesField(1, Buffer.concat([
    varintField(1, s.id),
    bytesField(2, Buffer.concat([varintField(1, s.chain.iteration), bytesField(2, s.chain.seed)])),
    bytesField(3, Buffer.concat([bytesField(1, s.signing.public), ...(s.signing.private ? [bytesField(2, s.signing.private)] : [])])),
    ...s.messageKeys.map((m) => bytesField(4, Buffer.concat([varintField(1, m.iteration), bytesField(2, m.seed)])))
]))));

const bufferOf = (bytes) => ({ type: 'Buffer', data: [...bytes] });

test('converts a protobuf sender key record to the JSON record format', () => {
    const record = buildRecord([
        {
            id: 123456789,
            chain: { iteration: 300, seed: Buffer.alloc(32, 7) },
            signing: { public: Buffer.alloc(33, 5), private: Buffer.alloc(32, 9) },
            messageKeys: [{ iteration: 299, seed: Buffer.alloc(32, 3) }]
        },
        {
            id: 42,
            chain: { iteration: 0, seed: Buffer.alloc(32, 1) },
            signing: { public: Buffer.alloc(33, 2) },
            messageKeys: []
        }
    ]);
    const json = JSON.parse(senderKeyRecordProtoToJson(record).toString('utf-8'));
    assert.equal(json.length, 2);
    assert.deepEqual(json[0], {
        senderKeyId: 123456789,
        senderChainKey: { iteration: 300, seed: bufferOf(Buffer.alloc(32, 7)) },
        senderSigningKey: { public: bufferOf(Buffer.alloc(33, 5)), private: bufferOf(Buffer.alloc(32, 9)) },
        senderMessageKeys: [{ iteration: 299, seed: bufferOf(Buffer.alloc(32, 3)) }]
    });
    assert.equal(json[1].senderKeyId, 42);
    assert.deepEqual(json[1].senderSigningKey.private, bufferOf([]));
    assert.deepEqual(json[1].senderMessageKeys, []);
});

test('an empty record converts to an empty list', () => {
    assert.equal(senderKeyRecordProtoToJson(Buffer.alloc(0)).toString('utf-8'), '[]');
});

test('truncated or unsupported bytes throw instead of returning a partial record', () => {
    const valid = buildRecord([{ id: 1, chain: { iteration: 1, seed: Buffer.alloc(32, 1) }, signing: { public: Buffer.alloc(33, 1) }, messageKeys: [] }]);
    assert.throws(() => senderKeyRecordProtoToJson(valid.subarray(0, valid.length - 5)), /truncated/);
    assert.throws(() => senderKeyRecordProtoToJson(Buffer.from([0x0d, 1, 2, 3, 4])), /unsupported/);
});

test('loading the bridge never throws and returns null or a usable bridge', async () => {
    const bridge = await loadRustGroupBridge();
    assert.ok(bridge === null || typeof bridge.GroupCipher === 'function');
});

test('the bridge is switched off with BAILEYS_DISABLE_RUST_GROUP=1', () => {
    const moduleUrl = new URL('../src/Signal/rust-group.js', import.meta.url).href;
    const script = `import(${JSON.stringify(moduleUrl)}).then(async (m) => { console.log(String(await m.loadRustGroupBridge())); })`;
    const result = spawnSync(process.execPath, ['-e', script], {
        env: { ...process.env, BAILEYS_DISABLE_RUST_GROUP: '1' },
        encoding: 'utf-8'
    });
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stdout.trim(), 'null');
});
