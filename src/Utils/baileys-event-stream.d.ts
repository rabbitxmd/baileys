/* RabbitXmd Baileys maintained distribution. Upstream notices and license are preserved in LICENSE and NOTICE.md. */
export declare const captureEventStream: (ev: any, filename: string) => void;
export declare const readAndEmitEventStream: (filename: string, delayIntervalMs?: number) => { ev: any; task: Promise<void> };
