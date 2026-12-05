/* RabbitXmd Baileys maintained distribution. Upstream notices and license are preserved in LICENSE and NOTICE.md. */
export declare const decodeDecryptedMsmsgMessage: (decrypted: Uint8Array) => any;
export declare const decryptMsmsgBotMessage: (messageSecret: Uint8Array, messageKey: { participant: string; meId: string; meLid?: string; conversationJid?: string; senderJid?: string; stanzaId?: string; targetId?: string; botEditTargetId?: string; metaTargetId?: string; targetIdCandidates?: string[]; botType?: string }, msMsg: { encPayload: Uint8Array; encIv: Uint8Array }) => Promise<Buffer>;
