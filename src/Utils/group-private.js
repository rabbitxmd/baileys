/* RabbitXmd Baileys maintained distribution. Upstream notices and license are preserved in LICENSE and NOTICE.md. */
import { jidDecode } from '../WABinary/index.js';
import { encodeSignedDeviceIdentity } from './validate-connection.js';
import { encodeWAMessage, generateMessageIDV2 } from './generics.js';
import { generateWAMessageContent, prepareWAMessageMedia } from './messages.js';

const userOf = (jid) => (jid ? jidDecode(jid)?.user ?? String(jid).split('@')[0].split(':')[0] : undefined);
const sameSource = (a, b) => a === b || (a?.url && a.url === b?.url);

const toMember = (p) => {
    const id = p.id || p.jid;
    const pn = [p.phoneNumber, p.pn, p.pnJid, id].find((j) => typeof j === 'string' && j.endsWith('@s.whatsapp.net'));
    const lid = [p.lid, id].find((j) => typeof j === 'string' && j.endsWith('@lid'));
    const mention = pn ?? id;
    return { id, pn, lid, jid: mention, mention, number: userOf(mention), tag: `@${userOf(mention)}`, admin: p.admin ?? null };
};

/**
 * Per-member private delivery inside a group.
 *
 * The group stanza carries a public placeholder (sender key message) that everyone can open,
 * plus a pairwise encrypted copy per device. Members that get a pairwise copy see that message,
 * the rest only see the placeholder.
 */
export const createGroupPrivateApi = (sock, config = {}) => {
    const logger = config.logger;

    const buildMessage = async (content, mediaCache) => {
        if (!content) return null;
        // image and video are prepared once per unique source and shared between members
        const kind = content.image ? 'image' : content.video ? 'video' : null;
        if (kind && !content.viewOnce) {
            const source = content[kind];
            let entry = mediaCache.find((e) => e.kind === kind && sameSource(e.source, source));
            if (!entry) {
                entry = { kind, source, prepared: prepareWAMessageMedia({ [kind]: source, ...(content.mimetype ? { mimetype: content.mimetype } : {}) }, { upload: sock.waUploadToServer, logger, mediaCache: config.mediaCache, options: config.options }) };
                mediaCache.push(entry);
            }
            const prepared = await entry.prepared;
            const key = `${kind}Message`;
            return {
                [key]: {
                    ...prepared[key],
                    ...(content.caption ? { caption: content.caption } : {}),
                    contextInfo: { ...(prepared[key].contextInfo || {}), ...(content.mentions?.length ? { mentionedJid: content.mentions } : {}), ...(content.contextInfo || {}) }
                }
            };
        }
        return generateWAMessageContent(content, { logger, upload: sock.waUploadToServer, mediaCache: config.mediaCache, options: config.options });
    };

    const run = async (groupJid, pickContent, { publicContent = { text: ' ' }, useCache = false, messageId, concurrency = 20, only } = {}) => {
        if (!groupJid?.endsWith('@g.us')) throw new TypeError('group jid required');
        const meId = sock.authState.creds.me?.id;
        const meLid = sock.authState.creds.me?.lid;
        const metadata = await sock.groupMetadata(groupJid);
        const addressingMode = metadata.addressingMode || 'lid';
        const members = (metadata.participants || []).map(toMember);
        if (!members.length) throw new Error('No group members found');

        const onlyUsers = only ? new Set(only.map(userOf)) : null;
        const deviceList = await sock.getUSyncDevices(members.map((m) => m.id), !!useCache, false);
        const devices = deviceList.map((d) => d.jid).filter((j) => jidDecode(j)?.device !== 99 && j !== meId && j !== meLid);

        const mediaCache = [];
        const jobs = [];
        for (const member of members) {
            if (onlyUsers && ![member.id, member.pn, member.lid].some((j) => j && onlyUsers.has(userOf(j)))) continue;
            const content = await pickContent(member);
            if (!content) continue;
            const users = new Set([member.id, member.pn, member.lid].filter(Boolean).map(userOf));
            const memberDevices = devices.filter((j) => users.has(userOf(j)));
            jobs.push({ member, content, jids: memberDevices.length ? memberDevices : [member.id] });
        }
        if (!jobs.length) throw new Error('No target members');

        const allJids = [...new Set(jobs.flatMap((j) => j.jids))];
        try { await sock.assertSessions(allJids, false); } catch (err) { logger?.warn?.({ err }, 'assertSessions failed for private group send'); }

        const nodes = [];
        let needsIdentity = false;
        for (let i = 0; i < jobs.length; i += concurrency) {
            const part = await Promise.all(jobs.slice(i, i + concurrency).map(async (job) => {
                const message = await buildMessage(job.content, mediaCache);
                return sock.createParticipantNodes(job.jids, message);
            }));
            for (const r of part) { nodes.push(...r.nodes); needsIdentity ||= r.shouldIncludeDeviceIdentity; }
        }
        if (!nodes.length) throw new Error('PRIVATE_ENCRYPTION_FAILED');

        const publicMsg = await buildMessage(publicContent || { text: ' ' }, []);
        const identity = addressingMode === 'lid' && meLid ? meLid : meId;
        const { ciphertext } = await sock.signalRepository.encryptGroupMessage({ group: groupJid, data: encodeWAMessage(publicMsg), meId: identity });

        const id = messageId || generateMessageIDV2(sock.user?.id);
        const content = [
            { tag: 'enc', attrs: { v: '2', type: 'skmsg' }, content: ciphertext },
            { tag: 'participants', attrs: {}, content: nodes }
        ];
        if (needsIdentity) content.push({ tag: 'device-identity', attrs: {}, content: encodeSignedDeviceIdentity(sock.authState.creds.account, true) });
        await sock.sendNode({ tag: 'message', attrs: { id, to: groupJid, type: 'text', addressing_mode: addressingMode }, content });
        return { id, delivered: jobs.length, devices: nodes.length };
    };

    return {
        /**
         * Every member gets their own message. `build(member)` returns message content
         * (the same objects sendMessage takes) or nothing to skip that member.
         * member = { id, pn, lid, jid, mention, number, tag, admin }
         */
        sendGroupPerUser: (groupJid, build, opts = {}) => {
            if (typeof build !== 'function') throw new TypeError('sendGroupPerUser needs a (member) => content function');
            return run(groupJid, build, opts);
        },
        /** Only the listed numbers or jids get the message, everyone else only sees the placeholder. */
        sendGroupPrivate: (groupJid, content, { to, ...opts } = {}) => {
            const list = [].concat(to ?? []);
            if (!list.length) throw new TypeError('sendGroupPrivate needs `to` (a jid, a number, or a list)');
            return run(groupJid, () => content, { ...opts, only: list });
        }
    };
};
