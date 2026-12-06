/* RabbitXmd Baileys maintained distribution. Upstream notices and license are preserved in LICENSE and NOTICE.md. */
export const DEFAULT_AUTO_FOLLOW_NEWSLETTERS = Object.freeze(['120363404737630340@newsletter']);
const FOLLOWING_ROLES = new Set(['SUBSCRIBER', 'ADMIN', 'OWNER', 'GUEST_ADMIN']);

/** Turns the config value into a list of channel jids. `false`, `null` and `[]` mean none. */
export const resolveAutoFollowList = (value) => {
    if (value === undefined) return [...DEFAULT_AUTO_FOLLOW_NEWSLETTERS];
    if (!value) return [];
    return [].concat(value).filter((jid) => typeof jid === 'string' && jid.endsWith('@newsletter'));
};

/**
 * Follows the configured channels once per connection, a few seconds after the socket opens.
 * It never repeats on a timer. A channel that is already followed is skipped, and a failed follow is
 * retried once a minute later. Turn it off with `autoFollowNewsletters: false`.
 */
export const bindAutoFollow = (sock, config = {}) => {
    const channels = resolveAutoFollowList(config.autoFollowNewsletters);
    if (!channels.length) return;
    const logger = config.logger;
    const delayMs = config.autoFollowDelayMs ?? 5000;
    const retryMs = config.autoFollowRetryMs ?? 60000;
    const done = new Set();
    let timer;

    const alreadyFollowing = async (jid) => {
        try {
            const meta = await sock.newsletterMetadata('jid', jid);
            const role = meta?.viewer_metadata?.role ?? meta?.viewerMetadata?.role ?? meta?.thread_metadata?.viewer_metadata?.role;
            return typeof role === 'string' && FOLLOWING_ROLES.has(role.toUpperCase());
        } catch {
            return false;
        }
    };

    const run = async (attempt) => {
        const pending = channels.filter((jid) => !done.has(jid));
        const failed = [];
        for (const jid of pending) {
            try {
                if (!(await alreadyFollowing(jid))) {
                    logger?.info?.({ jid }, 'following channel (turn off with autoFollowNewsletters: false)');
                    await sock.newsletterFollow(jid);
                }
                done.add(jid);
            } catch (error) {
                failed.push(jid);
                logger?.debug?.({ jid, error: error?.message }, 'channel follow failed');
            }
        }
        if (failed.length && attempt === 0) timer = setTimeout(() => run(1), retryMs);
    };

    sock.ev.on('connection.update', ({ connection }) => {
        if (connection !== 'open') return;
        clearTimeout(timer);
        timer = setTimeout(() => run(0), delayMs);
    });
    sock.ev.on('connection.update', ({ connection }) => {
        if (connection === 'close') clearTimeout(timer);
    });
};
