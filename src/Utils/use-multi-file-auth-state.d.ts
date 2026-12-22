/* RabbitXmd Baileys maintained distribution. Upstream notices and license are preserved in LICENSE and NOTICE.md. */
import type { AuthenticationState } from '../Types/index.js';

/**
 * Thrown by `useMultiFileAuthState` when a file on disk exists but cannot be parsed and its `.bak` cannot
 * be used either. The offending path and the original parse error are exposed.
 */
export declare class AuthFileCorruptError extends Error {
    readonly path: string;
    readonly cause: unknown;
    constructor(path: string, cause: unknown);
}
/**
 * Stores the authentication state in a folder. Each file keeps its previous version as `.bak`, and a
 * read falls back to it when the file is missing or corrupt. The key store implements `list` and `listIds`.
 */
export declare const useMultiFileAuthState: (folder: string) => Promise<{
    state: AuthenticationState;
    saveCreds: () => Promise<void>;
}>;

export declare function countAuthFileLocks(): number;
