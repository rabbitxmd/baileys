/* RabbitXmd Baileys maintained distribution. Upstream notices and license are preserved in LICENSE. */

// Optional fast path for group (sender key) encryption.
//
// The `@rexxhayanasidev/wangcap-id-bridge` package (MIT, Rust compiled to WebAssembly) ships a
// GroupCipher that is several times quicker than the JavaScript one in ./Group. This module only
// loads it when it is installed. When it is missing, or when any call into it fails, the
// callers in libsignal.js fall back to the JavaScript implementation, so behaviour never depends
// on the package being present.
//
// The approach (Rust writes a protobuf sender key record, we convert it to the JSON record
// that the JS implementation and the auth store already use, so stored keys keep one format)
// follows the elaina-baileys 1.5.0 design by rexxhayanasi (MIT).

const BRIDGE_PACKAGE = '@rexxhayanasidev/wangcap-id-bridge';

let bridgePromise;

/**
 * Loads the Rust bridge once. Resolves to null when it is unavailable or disabled with
 * BAILEYS_DISABLE_RUST_GROUP=1.
 */
export const loadRustGroupBridge = () => {
    if (!bridgePromise) {
        bridgePromise = (async () => {
            if (process.env.BAILEYS_DISABLE_RUST_GROUP === '1') {
                return null;
            }
            try {
                const bridge = await import(BRIDGE_PACKAGE);
                const { GroupCipher, GroupSessionBuilder, ProtocolAddress, SenderKeyDistributionMessage, SenderKeyName } = bridge;
                if (!GroupCipher || !GroupSessionBuilder || !ProtocolAddress || !SenderKeyDistributionMessage || !SenderKeyName) {
                    return null;
                }
                return { GroupCipher, GroupSessionBuilder, ProtocolAddress, SenderKeyDistributionMessage, SenderKeyName };
            }
            catch {
                return null;
            }
        })();
    }
    return bridgePromise;
};

const readVarint = (buffer, offset) => {
    let value = 0n;
    let shift = 0n;
    let position = offset;
    while (position < buffer.length) {
        const byte = buffer[position++];
        value |= BigInt(byte & 0x7f) << shift;
        if ((byte & 0x80) === 0) {
            return { value: Number(value), next: position };
        }
        shift += 7n;
        if (shift > 63n) {
            throw new Error('invalid sender key record varint');
        }
    }
    throw new Error('truncated sender key record varint');
};

// Reads the fields of one protobuf message. Only varint and length-delimited fields occur in a
// sender key record, anything else means the bytes are not what we expect.
const readFields = (buffer) => {
    const fields = [];
    let offset = 0;
    while (offset < buffer.length) {
        const tag = readVarint(buffer, offset);
        offset = tag.next;
        const field = Math.floor(tag.value / 8);
        const wire = tag.value % 8;
        if (wire === 0) {
            const value = readVarint(buffer, offset);
            offset = value.next;
            fields.push({ field, value: value.value });
        }
        else if (wire === 2) {
            const length = readVarint(buffer, offset);
            offset = length.next;
            const end = offset + length.value;
            if (end > buffer.length) {
                throw new Error('truncated sender key record field');
            }
            fields.push({ field, value: buffer.subarray(offset, end) });
            offset = end;
        }
        else {
            throw new Error(`unsupported sender key record wire type ${wire}`);
        }
    }
    return fields;
};

const bufferJson = (bytes) => ({ type: 'Buffer', data: Array.from(bytes || []) });

const readIterationAndSeed = (bytes) => {
    const result = { iteration: 0, seed: bufferJson([]) };
    for (const { field, value } of readFields(bytes)) {
        if (field === 1) {
            result.iteration = value;
        }
        else if (field === 2) {
            result.seed = bufferJson(value);
        }
    }
    return result;
};

/**
 * Converts a protobuf SenderKeyRecordStructure into the JSON bytes that SenderKeyRecord.deserialize
 * reads (the same format the JS implementation stores).
 */
export const senderKeyRecordProtoToJson = (bytes) => {
    const states = [];
    for (const recordField of readFields(Buffer.from(bytes))) {
        if (recordField.field !== 1) {
            continue;
        }
        const state = {
            senderKeyId: 0,
            senderChainKey: { iteration: 0, seed: bufferJson([]) },
            senderSigningKey: { public: bufferJson([]), private: bufferJson([]) },
            senderMessageKeys: []
        };
        for (const stateField of readFields(recordField.value)) {
            if (stateField.field === 1) {
                state.senderKeyId = stateField.value;
            }
            else if (stateField.field === 2) {
                state.senderChainKey = readIterationAndSeed(stateField.value);
            }
            else if (stateField.field === 3) {
                for (const signingField of readFields(stateField.value)) {
                    if (signingField.field === 1) {
                        state.senderSigningKey.public = bufferJson(signingField.value);
                    }
                    else if (signingField.field === 2) {
                        state.senderSigningKey.private = bufferJson(signingField.value);
                    }
                }
            }
            else if (stateField.field === 4) {
                state.senderMessageKeys.push(readIterationAndSeed(stateField.value));
            }
        }
        states.push(state);
    }
    return Buffer.from(JSON.stringify(states), 'utf-8');
};
