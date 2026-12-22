/* RabbitXmd Baileys maintained distribution. Upstream notices and license are preserved in LICENSE and NOTICE.md. */
import { makeKeyedMutex } from './make-mutex.js';
const refKey = (ref) => `${ref.namespace}\0${ref.id}`;
/**
 * Lock manager on top of `makeKeyedMutex`. `withLocks` sorts and de-duplicates the refs, so two callers asking
 * for overlapping sets can never deadlock against each other.
 */
export const makeLockManager = () => {
    const km = makeKeyedMutex();
    const heldCounts = new Map();
    const noteHeld = (key) => heldCounts.set(key, (heldCounts.get(key) ?? 0) + 1);
    const noteReleased = (key) => {
        const next = (heldCounts.get(key) ?? 1) - 1;
        if (next <= 0) {
            heldCounts.delete(key);
        }
        else {
            heldCounts.set(key, next);
        }
    };
    const withSingleLock = (key, work) => km.mutex(key, async () => {
        noteHeld(key);
        try {
            return await work();
        }
        finally {
            noteReleased(key);
        }
    });
    return {
        withLock: (ref, work) => withSingleLock(refKey(ref), work),
        withLocks(refs, work) {
            if (refs.length === 0) {
                return Promise.resolve().then(work);
            }
            const keys = [...new Set(refs.map(refKey))].sort();
            const acquire = (i) => withSingleLock(keys[i], i === keys.length - 1 ? work : () => acquire(i + 1));
            return acquire(0);
        },
        isLocked: (ref) => heldCounts.has(refKey(ref))
    };
};
