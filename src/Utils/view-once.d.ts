/* RabbitXmd Baileys maintained distribution. Upstream notices and license are preserved in LICENSE. */
import type { Logger } from 'pino';
export interface ViewOnceInfo {
    /** The content type, such as `imageMessage` or `videoMessage`. */
    type: string;
    body: any;
    /** True when the message has what is needed to download the media (not a placeholder). */
    hasMedia: boolean;
}
export interface ViewOnceMessageStore {
    loadMessage?(jid: string, id: string): Promise<any> | any;
    loadMessageById?(id: string): Promise<any> | any;
}
export interface ReadViewOnceOptions {
    store?: ViewOnceMessageStore;
    key?: { remoteJid?: string | null; id?: string | null; fromMe?: boolean | null; participant?: string | null };
    /** How many times to look in the store after asking the phone to resend. Default 25. */
    tries?: number;
    /** Wait between looks, in milliseconds. Default 1200. */
    intervalMs?: number;
    logger?: Logger;
}
export declare const viewOnceInfo: (raw: any) => ViewOnceInfo | null;
export declare const readViewOnce: (sock: any, quoted: any, options?: ReadViewOnceOptions) => Promise<(ViewOnceInfo & { buffer: Buffer | null }) | null>;
