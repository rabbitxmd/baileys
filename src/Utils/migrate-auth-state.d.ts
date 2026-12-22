/* RabbitXmd Baileys maintained distribution. Upstream notices and license are preserved in LICENSE and NOTICE.md. */
import type { AuthenticationState, SignalDataTypeMap } from '../Types/index.js';
import type { ILogger } from './logger.js';
export type MigrateAuthStateResult = {
    creds: { copied: boolean };
    /** records copied per type */
    counts: Partial<Record<keyof SignalDataTypeMap, number>>;
    /** true when the id sets of source and destination match after copying */
    verified: boolean;
    warnings: string[];
};
export type MigrateAuthStateOptions = {
    from: AuthenticationState;
    to: AuthenticationState;
    /** Max records per `to.keys.set` call. Default 100. */
    batchSize?: number;
    /** Skip ids the destination already lists (needs `to.keys.listIds`). Default true. */
    skipExisting?: boolean;
    logger?: ILogger;
    /** Compare id sets of both sides after copying. Default true. */
    verify?: boolean;
};
export declare function migrateAuthState(options: MigrateAuthStateOptions): Promise<MigrateAuthStateResult>;
