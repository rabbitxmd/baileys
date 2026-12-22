/* RabbitXmd Baileys maintained distribution. Upstream notices and license are preserved in LICENSE and NOTICE.md. */
import type { proto } from "../../WAProto/index.js";
/**
 * Decode the received node as a message.
 * @note this will only parse the message, not decrypt it
 */
export function decodeMessageNode(stanza: any, meId: any, meLid: any): {
    fullMessage: {
        key: {
            server_id?: any;
            remoteJid: any;
            remoteJidAlt: any;
            remoteJidUsername: any;
            fromMe: boolean;
            id: any;
            participant: any;
            participantAlt: any;
            participantUsername: any;
            addressingMode: any;
        };
        category: any;
        messageTimestamp: number;
        pushName: any;
        broadcast: any;
    };
    author: any;
    sender: any;
};
export function getDecryptionJid(sender: any, repository: any): Promise<any>;
export function extractNewsletterMessageMeta(stanza: any): {
    adminProfile?: {
        id?: string;
        name?: string;
        pictureId?: string;
        pictureDirectPath?: string;
    };
    paidPartnership?: boolean;
    aiContent?: boolean;
    editTimestamp?: number;
    originalTimestamp?: number;
} | undefined;
export const NO_MESSAGE_FOUND_ERROR_TEXT: "Message absent from node";
export const MISSING_KEYS_ERROR_TEXT: "Key used already or never filled";
export const ACCOUNT_RESTRICTED_TEXT: "Your account has been restricted";
export namespace DECRYPTION_RETRY_CONFIG {
    let maxRetries: number;
    let baseDelayMs: number;
    let sessionRecordErrors: string[];
}
/** Maps a decryption error to the retry reason sent back to the sender. */
export function getDecryptionRetryReason(error: any): any;
/** True when a raw stanza is a new group status post (a group `<status>` stanza or `<meta is_group_status>`). */
export function isGroupStatusStanza(stanza: any): boolean;
/**
 * True when the stanza itself says "group status": a group `<status>` stanza or `<meta is_group_status>`.
 * Also true for reactions, edits and other add-ons sent to a group status.
 */
export function isGroupStatusFlagStanza(stanza: any): boolean;
/** True when the proto carries a group status post wrapper. */
export function hasGroupStatusWrapper(message: any): boolean;
/** True for a group status post, or for an add-on that arrived flagged as a group status. */
export function isGroupStatusMessage(msg: { isGroupStatus?: boolean; message?: any } | null | undefined): boolean;
/** Wraps a decoded message in groupStatusMessageV2 unless it already is. */
export function wrapGroupStatusMessage(message: any): any;
export namespace NACK_REASONS {
    let StaleGroupAddressingMode: number;
    let SenderReachoutTimelocked: number;
    let NewChatMessagesCapped: number;
    let ParsingError: number;
    let UnrecognizedStanza: number;
    let UnrecognizedStanzaClass: number;
    let UnrecognizedStanzaType: number;
    let InvalidProtobuf: number;
    let InvalidHostedCompanionStanza: number;
    let MissingMessageSecret: number;
    let SignalErrorOldCounter: number;
    let MessageDeletedOnPeer: number;
    let UnhandledError: number;
    let UnsupportedAdminRevoke: number;
    let UnsupportedLIDGroup: number;
    let DBOperationFailed: number;
}
export namespace SERVER_ERROR_CODES {
    let MessageAccountRestriction: string;
    let SmaxInvalid: string;
    let NewChatMessagesCapped: string;
}
export const RETRYABLE_ACK_CODES: Set<string>;
export function getDecryptionRetryReason(error: any): any;
export function extractAddressingContext(stanza: any): {
    addressingMode: any;
    senderAlt: any;
    recipientAlt: any;
};
export function decryptMessageNode(stanza: any, meId: any, meLid: any, repository: any, logger: any): {
    fullMessage: {
        key: {
            server_id?: any;
            remoteJid: any;
            remoteJidAlt: any;
            remoteJidUsername: any;
            fromMe: boolean;
            id: any;
            participant: any;
            participantAlt: any;
            participantUsername: any;
            addressingMode: any;
        };
        category: any;
        messageTimestamp: number;
        pushName: any;
        broadcast: any;
    };
    category: any;
    author: any;
    decrypt(): Promise<number | undefined>;
};

/** Unwraps `deviceSentMessage`, keeping the outer `messageContextInfo` (merged over by the inner one). */
export declare const unwrapDeviceSentMessage: (msg: proto.IMessage) => proto.IMessage;
