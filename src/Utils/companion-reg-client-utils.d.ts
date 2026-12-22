/* RabbitXmd Baileys maintained distribution. Upstream notices and license are preserved in LICENSE and NOTICE.md. */
export function getCompanionWebClientType(browser: [any, any]): number;
export function getCompanionPlatformId(browser: any): string;
export function buildPairingQRData(ref: any, noiseKeyB64: any, identityKeyB64: any, advB64: any, browser: any): string;
export function getPlatformType(platform: string): number;/** Platform id and display sent with a pairing code request; unknown browser/OS names fall back to Chrome / Mac OS. */
export function getPairingCodePlatform(browser: any): { id: string; display: string };
