/* RabbitXmd Baileys maintained distribution. Upstream notices and license are preserved in LICENSE and NOTICE.md. */
import type Long from 'long';
import { proto } from '../../WAProto/index.js';
import type { WAMessageKey } from '../Types/index.js';
import type { ILogger } from './logger.js';

export type MessageAddonKind = 'pollVote' | 'encReaction' | 'encComment' | 'eventResponse' | 'eventEdit' | 'messageEdit' | 'pollEdit' | 'pollAddOption' | 'botMessage';
export type MessageAddonFailureReason = 'not-addon' | 'invalid-envelope' | 'parent-missing' | 'secret-missing' | 'secret-bad-length' | 'decrypt-failed' | 'decode-failed' | 'invalid-payload' | 'sender-mismatch' | 'outside-edit-window';
/** `SecretEncryptedMessage.SecretEncType`; 4 and 5 are newer than the bundled proto */
export declare const SECRET_ENC_TYPE: {
    readonly EVENT_EDIT: 1;
    readonly MESSAGE_EDIT: 2;
    readonly MESSAGE_SCHEDULE: 3;
    readonly POLL_EDIT: 4;
    readonly POLL_ADD_OPTION: 5;
};
/** Default `message_edit_window_duration_seconds` WA AB prop */
export declare const MESSAGE_EDIT_WINDOW_SECONDS: number;
export type MessageAddonEnvelope = {
    kind: Exclude<MessageAddonKind, 'botMessage'>;
    targetKey?: proto.IMessageKey | null;
    encPayload?: Uint8Array | null;
    encIv?: Uint8Array | null;
};
/** Find the addon in a message, if it has one. Unknown `secretEncType` values return undefined */
export declare const getMessageAddonEnvelope: (message: proto.IMessage | null | undefined) => MessageAddonEnvelope | undefined;
export declare const getMessageAddonKind: (message: proto.IMessage | null | undefined) => Exclude<MessageAddonKind, 'botMessage'> | undefined;
/** A messageSecret as stores hand it back: bytes, base64 text, or a JSON-serialised Buffer */
export type StoredMessageSecret = Uint8Array | string | {
    type: 'Buffer';
    data: number[];
} | null | undefined;
export declare const toMessageSecretBytes: (secret: StoredMessageSecret) => Uint8Array | undefined;
/** `messageContextInfo.messageSecret` of a stored message, looking through futureproof wrappers */
export declare const getMessageSecret: (message: proto.IMessage | null | undefined) => Uint8Array | undefined;
export interface MessageAddonParent {
    messageSecret?: StoredMessageSecret;
    /** the parent's send time in seconds; enables the message-edit window check */
    timestampS?: number;
}
export interface MessageAddonDeps {
    /** our account, as in `creds.me` */
    me: {
        id: string;
        lid?: string | null;
    };
    /** called with the parent key as received and, on a miss, with its LID/PN alternate */
    getParent: (key: WAMessageKey) => Promise<MessageAddonParent | undefined>;
    /** parents stored elsewhere; tried before `getParent` */
    getStoredParent?: (key: WAMessageKey) => Promise<MessageAddonParent | undefined>;
    lidMapping?: {
        getLIDForPN(pn: string): Promise<string | null> | string | null;
        getPNForLID(lid: string): Promise<string | null> | string | null;
    };
    logger?: ILogger;
}
/** Adapt the socket's `getMessage` config hook to `MessageAddonDeps.getParent` */
export declare const makeAddonParentLookup: (getMessage: (key: WAMessageKey) => Promise<proto.IMessage | undefined>) => (key: WAMessageKey) => Promise<MessageAddonParent | undefined>;
export interface BotMessageInput {
    /** content of `<enc type="msmsg">`: a `MessageSecretMessage` protobuf */
    ciphertext: Uint8Array;
    /** the bot that wrote the reply (stanza `participant` or `from`) */
    author: string;
    targetId: string;
    targetSenderJid?: string;
    targetChatJid?: string;
    editTargetId?: string;
    /** first, full, inner or last */
    editType?: string;
}
export interface DecryptMessageAddonInput {
    /** the addon's own key, from our perspective */
    key: WAMessageKey;
    message?: proto.IMessage | null;
    /** the addon's timestamp in seconds, for the message-edit window */
    messageTimestamp?: number | Long | null;
    /** set instead of `message` for a Meta AI `<enc type="msmsg">` reply */
    bot?: BotMessageInput;
}
export type DecryptedMessageAddon = {
    kind: 'pollVote';
    message: proto.Message.IPollVoteMessage;
} | {
    kind: 'encReaction';
    message: proto.Message.IReactionMessage;
} | {
    kind: 'eventResponse';
    message: proto.Message.IEventResponseMessage;
} | {
    kind: 'encComment' | 'eventEdit' | 'messageEdit' | 'pollEdit' | 'pollAddOption' | 'botMessage';
    message: proto.IMessage;
};
export type MessageAddonResult = (DecryptedMessageAddon & {
    ok: true;
    /** the parent's key, from our perspective */
    targetKey: WAMessageKey;
    /** the JIDs that authenticated */
    usedJids: {
        original: string;
        addon: string;
    };
    plaintext: Uint8Array;
}) | {
    ok: false;
    kind?: MessageAddonKind;
    targetKey?: WAMessageKey;
    reason: MessageAddonFailureReason;
    error?: unknown;
};
export type AddonJidForms = {
    stored: string;
    lid?: string;
    pn?: string;
};
/** JID pairs to try, in WA Web's order: LID/LID, PN/PN, as stored, then the mixed pairs */
export declare const buildAddonJidCandidates: (original: AddonJidForms, addon: AddonJidForms) => Array<{
    originalSender: string;
    addonSender: string;
}>;
/**
 * Decrypt an addon that uses a message secret: poll votes, encrypted reactions and comments,
 * event responses, secret-encrypted event, message and poll edits, poll option additions,
 * and Meta AI `msmsg` replies. Failures carry a reason.
 */
export declare function decryptMessageAddon(input: DecryptMessageAddonInput, deps: MessageAddonDeps): Promise<MessageAddonResult>;
