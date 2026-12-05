/* RabbitXmd Baileys maintained distribution. Upstream notices and license are preserved in LICENSE and NOTICE.md. */
import type { BanCheckResult } from '../Socket/extras.js';
export declare const splitPhoneNumber: (digits: string) => Promise<{ countryCode: string; nationalNumber: string }>;
export declare const getBanDetails: (appealToken: string, userAgent: string, timeoutMs?: number) => Promise<any>;
export declare const checkStatusWA: (phoneNumber: string, options?: { version?: number[]; timeoutMs?: number }) => Promise<BanCheckResult>;
