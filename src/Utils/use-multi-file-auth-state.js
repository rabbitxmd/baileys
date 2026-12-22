/* RabbitXmd Baileys maintained distribution. Upstream notices and license are preserved in LICENSE and NOTICE.md. */
import { Mutex } from 'async-mutex';
import { randomBytes } from 'crypto';
import { chmod, mkdir, readdir, readFile, rename, stat, unlink, writeFile } from 'fs/promises';
import { join } from 'path';
import { proto } from '../../WAProto/index.js';
import { initAuthCreds } from './auth-utils.js';
import { BufferJSON } from './generics.js';

/**
 * Thrown by `useMultiFileAuthState` when a file on disk exists but cannot be parsed, usually after a torn
 * write from a crash. The original parse error is attached as `cause` and the offending path is exposed
 * so the file can be recovered by hand. A missing file is not an error: it reads as `null`.
 */
export class AuthFileCorruptError extends Error {
    constructor(path, cause) {
        // same wording as the plain Error thrown before, so code matching the message keeps working
        super(`failed to read auth file ${path}: ${cause?.message ?? cause}`);
        this.name = 'AuthFileCorruptError';
        this.path = path;
        this.cause = cause;
    }
}
const errorCode = (error) => typeof error === 'object' && error !== null && typeof error.code === 'string' ? error.code : undefined;
/** Record types whose name is a prefix of another type's name; listing the shorter one must skip the longer. */
const TYPES_WITH_PREFIX_COLLISIONS = ['sender-key', 'sender-key-memory'];
const fileLocks = new Map();

const withFileLock = async (path, work) => {
    let entry = fileLocks.get(path);
    if (!entry) {
        entry = { mutex: new Mutex(), waiting: 0 };
        fileLocks.set(path, entry);
    }
    entry.waiting++;
    const release = await entry.mutex.acquire();
    try {
        return await work();
    }
    finally {
        release();
        entry.waiting--;
        if (entry.waiting === 0) {
            fileLocks.delete(path);
        }
    }
};

const unlinkIgnoreMissing = async (path) => {
    try {
        await unlink(path);
    }
    catch (error) {
        if (errorCode(error) !== 'ENOENT') {
            throw error;
        }
    }
};
/**
 * Writes through a temp file and an atomic rename, and keeps the previous file as `.bak`.
 * A crash between the two renames leaves the `.bak` intact and `readData` falls back to it.
 */
const writeFileAtomic = async (filePath, data) => {
    const tempPath = `${filePath}.${process.pid}.${randomBytes(6).toString('hex')}.tmp`;
    const bakPath = `${filePath}.bak`;
    try {
        await writeFile(tempPath, data, { mode: 0o600 });
        await rename(filePath, bakPath).catch((error) => {
            if (errorCode(error) !== 'ENOENT') {
                throw error;
            }
        });
        await rename(tempPath, filePath);
    }
    catch (error) {
        await unlink(tempPath).catch(() => { });
        throw error;
    }
};

export const countAuthFileLocks = () => fileLocks.size;

export const useMultiFileAuthState = async (folder) => {

    const writeData = async (data, file) => {
        const filePath = join(folder, fixFileName(file));
        return withFileLock(filePath, () => writeFileAtomic(filePath, JSON.stringify(data, BufferJSON.replacer)));
    };
    /** Reads and parses a file: `ok`, `missing` (ENOENT) or `corrupt` (the parse error). Other I/O errors are thrown. */
    const tryReadAndParse = async (path) => {
        let raw;
        try {
            raw = await readFile(path, { encoding: 'utf-8' });
        }
        catch (error) {
            if (errorCode(error) === 'ENOENT') {
                return { kind: 'missing' };
            }
            throw error;
        }
        try {
            return { kind: 'ok', value: JSON.parse(raw, BufferJSON.reviver) };
        }
        catch (error) {
            return { kind: 'corrupt', cause: error };
        }
    };
    const readData = async (file) => {
        const filePath = join(folder, fixFileName(file));
        const bakPath = `${filePath}.bak`;
        return withFileLock(filePath, async () => {
            const primary = await tryReadAndParse(filePath);
            if (primary.kind === 'ok') {
                return primary.value;
            }
            const backup = await tryReadAndParse(bakPath);
            if (backup.kind === 'ok') {
                return backup.value;
            }
            if (primary.kind === 'missing') {
                if (backup.kind === 'missing') {
                    return null;
                }
                // a corrupt backup must not read as "fresh install": that would discard recoverable pairing state
                throw new AuthFileCorruptError(bakPath, backup.cause);
            }
            throw new AuthFileCorruptError(filePath, primary.cause);
        });
    };
    const removeData = async (file) => {
        const filePath = join(folder, fixFileName(file));
        return withFileLock(filePath, async () => {
            // remove the backup too, or the next read would bring the deleted value back
            await Promise.all([unlinkIgnoreMissing(filePath), unlinkIgnoreMissing(`${filePath}.bak`)]);
        });
    };
    const folderInfo = await stat(folder).catch(error => {
        if (error?.code === 'ENOENT') {
            return null;
        }
        throw error;
    });
    if (folderInfo) {
        if (!folderInfo.isDirectory()) {
            throw new Error(`found something that is not a directory at ${folder}, either delete it or specify a different location`);
        }
    }
    else {
        await mkdir(folder, { recursive: true, mode: 0o700 });
    }
    await chmod(folder, 0o700);
    const fixFileName = (file) => file?.replace(/\//g, '__')?.replace(/\\/g, '__')?.replace(/:/g, '-');
    const creds = (await readData('creds.json')) || initAuthCreds();
    /**
     * Reverses `fixFileName` for the two id spaces that use the mangled characters:
     * `sender-key` ids are `group::address` (so `--` in a file name is the mangled `::`) and
     * `app-state-sync-key` ids are base64 (so `__` is the mangled `/`). Other types are unchanged.
     */
    const decodeIdForType = (type, encodedId) => {
        if (type === 'sender-key') {
            return encodedId.replace(/--/g, '::');
        }
        if (type === 'app-state-sync-key') {
            return encodedId.replace(/__/g, '/');
        }
        return encodedId;
    };
    /** Every file in the folder that belongs to `type`, with its decoded id. */
    async function* iterateType(type) {
        const entries = await readdir(folder);
        const prefix = `${fixFileName(type)}-`;
        // a type whose name extends this one (`sender-key-memory` for `sender-key`) shares the prefix
        const longerPrefixes = TYPES_WITH_PREFIX_COLLISIONS.filter(other => other !== type && other.startsWith(`${type}-`)).map(other => `${fixFileName(other)}-`);
        for (const filename of entries) {
            if (!filename.startsWith(prefix) || !filename.endsWith('.json')) {
                continue;
            }
            if (longerPrefixes.some(p => filename.startsWith(p))) {
                continue;
            }
            const encodedId = filename.slice(prefix.length, -'.json'.length);
            yield { id: decodeIdForType(type, encodedId), filename };
        }
    }
    return {
        state: {
            creds,
            keys: {
                get: async (type, ids) => {
                    const data = {};
                    await Promise.all(ids.map(async (id) => {
                        let value = await readData(`${type}-${id}.json`);
                        if (type === 'app-state-sync-key' && value) {
                            value = proto.Message.AppStateSyncKeyData.fromObject(value);
                        }
                        data[id] = value;
                    }));
                    return data;
                },
                set: async (data) => {
                    const tasks = [];
                    for (const category in data) {
                        for (const id in data[category]) {
                            const value = data[category][id];
                            const file = `${category}-${id}.json`;
                            tasks.push(value !== null && value !== undefined ? writeData(value, file) : removeData(file));
                        }
                    }
                    await Promise.all(tasks);
                },
                /** Every (id, value) pair of a type, read from disk one by one. Used by `migrateAuthState`. */
                list: async function* (type) {
                    for await (const entry of iterateType(type)) {
                        let value = await readData(entry.filename);
                        if (type === 'app-state-sync-key' && value) {
                            value = proto.Message.AppStateSyncKeyData.fromObject(value);
                        }
                        if (value !== null && value !== undefined) {
                            yield [entry.id, value];
                        }
                    }
                },
                /** Ids only, without reading the files. */
                listIds: async function* (type) {
                    for await (const entry of iterateType(type)) {
                        yield entry.id;
                    }
                }
            }
        },
        saveCreds: async () => {
            return writeData(creds, 'creds.json');
        }
    };
};
