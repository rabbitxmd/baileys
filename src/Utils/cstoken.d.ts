/* RabbitXmd Baileys maintained distribution. Upstream notices and license are preserved in LICENSE and NOTICE.md. */
export declare const shouldSendCsToken: (jid: string) => boolean;
export declare const generateCsToken: (args: { jid: string; nctSalt?: Uint8Array; getLIDForPN: (pn: string) => Promise<string | null | undefined> }) => Promise<Uint8Array | undefined>;
