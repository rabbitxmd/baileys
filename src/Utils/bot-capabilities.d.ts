/* RabbitXmd Baileys maintained distribution. Upstream notices and license are preserved in LICENSE and NOTICE.md. */
export declare const BotCapabilityType: Record<string, number>;
export declare const RichSubMessageType: Record<string, number>;
export declare const normalizeBotCapabilities: (capabilities?: (string | number)[]) => number[];
export declare const buildBotCapabilityMetadata: (capabilities?: (string | number)[]) => { capabilities: number[] };
export declare const buildBotRichResponse: (options?: { text?: string; submessages?: any[]; capabilities?: (string | number)[]; botMetadata?: any; botJid?: string; richResponse?: any }) => any;
export declare const capability: (name: string) => number;
