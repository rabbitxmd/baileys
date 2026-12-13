/* RabbitXmd Baileys maintained distribution. Upstream notices and license are preserved in LICENSE. */
export interface RustGroupBridge {
    GroupCipher: any;
    GroupSessionBuilder: any;
    ProtocolAddress: any;
    SenderKeyDistributionMessage: any;
    SenderKeyName: any;
}
/** Loads the optional Rust group cipher once. Resolves to null when unavailable or disabled. */
export declare const loadRustGroupBridge: () => Promise<RustGroupBridge | null>;
/** Converts a protobuf sender key record into the JSON bytes the JS SenderKeyRecord reads. */
export declare const senderKeyRecordProtoToJson: (bytes: Uint8Array) => Buffer;
