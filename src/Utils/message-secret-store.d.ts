/* RabbitXmd Baileys maintained distribution. Upstream notices and license are preserved in LICENSE and NOTICE.md. */
import type { proto } from '../../WAProto/index.js';
import type { SignalKeyStore, WAMessage, WAMessageKey } from '../Types/index.js';
import type { ILogger } from './logger.js';
import type { MessageAddonParent } from './message-addon.js';

/** Disappearing-message timer of a message in seconds, from its context info */
export declare const getEphemeralExpiration: (message: proto.IMessage | null | undefined) => number | undefined;
/** Key store id of the `message-secret` record for a message, or undefined when the key is incomplete */
export declare const getMessageSecretKeyId: (key: WAMessageKey, meId: string | undefined) => string | undefined;
/**
 * Persists message secrets in the auth key store (`message-secret` type) so addons (poll votes, event responses,
 * encrypted reactions and comments, edits) decrypt after a restart without `getMessage`.
 */
export declare class MessageSecretStore {
    constructor(keys: SignalKeyStore, getMeId: () => string | undefined, logger?: ILogger, lidMapping?: {
        getLIDForPN(pn: string): Promise<string | null>;
        getPNForLID(lid: string): Promise<string | null>;
    });
    /** Store the secret of one message, if it carries one. Never throws */
    remember(key: WAMessageKey, message: proto.IMessage | null | undefined, timestampS?: number, ephemeralS?: number): void;
    rememberMessages(messages: Iterable<WAMessage>): void;
    get(key: WAMessageKey): Promise<MessageAddonParent | undefined>;
    flush(): Promise<void>;
    close(): void;
    reopen(): void;
    forget(keys: WAMessageKey[]): Promise<void>;
    forgetChat(jid: string, untilS?: number): Promise<void>;
    applySyncAction(mutation: { syncAction?: any; index?: string[] }): Promise<void>;
}
