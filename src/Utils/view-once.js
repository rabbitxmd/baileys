/* RabbitXmd Baileys maintained distribution. Upstream notices and license are preserved in LICENSE. */

// Reading the media of a view-once message you received.
//
// WhatsApp usually does not send the media of a view-once message to a linked device, only an
// "unavailable" placeholder. The primary phone has it, so the way to get it is to ask the phone to
// resend the message (sock.requestPlaceholderResend, enabled with `viewOnce.placeholderResend` in
// the socket config) and read it from your own message store once it arrives.
// The approach follows elaina-baileys 1.5.x by rexxhayanasi (MIT).

const WRAPPERS = ['viewOnceMessage', 'viewOnceMessageV2', 'viewOnceMessageV2Extension', 'ephemeralMessage', 'deviceSentMessage'];
const NOT_CONTENT = new Set(['messageContextInfo', 'senderKeyDistributionMessage']);

const unwrap = (raw) => {
    let content = raw;
    for (let depth = 0; depth < 6 && content && typeof content === 'object'; depth++) {
        const wrapper = WRAPPERS.find((key) => content[key]?.message);
        if (!wrapper) {
            break;
        }
        content = content[wrapper].message;
    }
    return content;
};

// A message carries its content in `.message` (even when empty); anything without a key or message is the content itself.
const messageOf = (value) => (value && typeof value === 'object' && ('key' in value || 'message' in value) ? value.message : value);
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Describes the content of a (possibly view-once wrapped) message:
 * `{ type, body, hasMedia }`, or null when there is no content. `hasMedia` is true only when the
 * message carries what is needed to download it (a media key and a path or url), which a
 * placeholder does not.
 */
export const viewOnceInfo = (raw) => {
    const content = unwrap(raw);
    if (!content || typeof content !== 'object') {
        return null;
    }
    const type = Object.keys(content).find((key) => !NOT_CONTENT.has(key) && content[key] != null);
    if (!type) {
        return null;
    }
    const body = content[type];
    const hasMedia = !!(body && typeof body === 'object' && body.mediaKey && (body.directPath || body.url));
    return { type, body, hasMedia };
};

/**
 * Reads the media of a view-once message, given the message (or its key) and the socket.
 *
 * It looks in the message itself, then in `options.store`, and if the media is not there and the
 * socket can `requestPlaceholderResend`, asks the phone to resend it and waits for it to show up in the store.
 *
 * `options.store`   - optional, `{ loadMessage(jid, id), loadMessageById?(id) }` returning a message
 * `options.key`     - the message key, when `quoted` has none
 * `options.tries`   - how many times to look after asking for a resend (default 25)
 * `options.intervalMs` - wait between looks (default 1200)
 * `options.logger`  - passed to the download
 *
 * Resolves to `{ type, body, hasMedia, buffer }` (buffer is null when the media could not be found),
 * or null when there is no message content at all.
 */
export const readViewOnce = async (sock, quoted, options = {}) => {
    const { store } = options;
    const key = quoted?.key || options.key;
    let info = viewOnceInfo(messageOf(quoted));
    const fromStore = async (id, jid) => {
        if (!store || !id) {
            return null;
        }
        let found = jid && store.loadMessage ? await store.loadMessage(jid, id) : undefined;
        if (!found && store.loadMessageById) {
            found = await store.loadMessageById(id);
        }
        return found ? viewOnceInfo(messageOf(found)) : null;
    };
    if (!info?.hasMedia) {
        const stored = await fromStore(key?.id, key?.remoteJid);
        if (stored?.hasMedia) {
            info = stored;
        }
    }
    if (!info?.hasMedia && key?.id && typeof sock?.requestPlaceholderResend === 'function') {
        const requestId = await sock
            .requestPlaceholderResend({
            remoteJid: key.remoteJid,
            id: key.id,
            fromMe: !!key.fromMe,
            participant: key.participant
        })
            .catch(() => null);
        const tries = options.tries ?? 25;
        const intervalMs = options.intervalMs ?? 1200;
        for (let attempt = 0; attempt < tries && !info?.hasMedia; attempt++) {
            await sleep(intervalMs);
            const candidate = (await fromStore(key.id, key.remoteJid)) || (requestId ? await fromStore(requestId) : null);
            if (candidate?.hasMedia) {
                info = candidate;
            }
        }
    }
    if (!info) {
        return null;
    }
    if (!info.hasMedia) {
        return { ...info, buffer: null };
    }
    const { downloadMediaMessage } = await import('./messages.js');
    const buffer = await downloadMediaMessage({ key, message: { [info.type]: info.body } }, 'buffer', {}, {
        logger: options.logger,
        reuploadRequest: sock?.updateMediaMessage
    });
    return { ...info, buffer };
};
