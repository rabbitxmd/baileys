/* RabbitXmd Baileys maintained distribution. Upstream notices and license are preserved in LICENSE and NOTICE.md. */
export type LockRef = {
    namespace: string;
    id: string;
};
export type LockManager = {
    /** Run `work` while holding the lock on a single ref. */
    withLock<T>(ref: LockRef, work: () => Promise<T> | T): Promise<T>;
    /** Run `work` while holding every lock, acquired in sorted order (deadlock-free, duplicates coalesced). */
    withLocks<T>(refs: readonly LockRef[], work: () => Promise<T> | T): Promise<T>;
    /** Diagnostics and tests only. */
    isLocked(ref: LockRef): boolean;
};
export declare const makeLockManager: () => LockManager;
