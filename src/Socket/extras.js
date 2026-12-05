/* RabbitXmd Baileys maintained distribution. Upstream notices and license are preserved in LICENSE and NOTICE.md. */
import { generateMessageIDV2 } from '../Utils/generics.js';
import { USyncQuery, USyncUser } from '../WAUSync/index.js';
import { getBinaryNodeChild, getBinaryNodeChildren, isJidGroup, isLidUser, isPnUser, jidNormalizedUser, S_WHATSAPP_NET } from '../WABinary/index.js';
import { createReportingInfoStore } from '../Store/reporting-info-store.js';
import { REPORT_REASON_CODES, REPORT_SPAM_FLOWS, buildSimpleReportNode, buildSpamReportIq, parseSpamReportResponse, resolveReportContext } from '../Utils/spam-report-utils.js';
import { checkStatusWA } from '../Utils/ban-check.js';
import { buildZervoShorthands } from '../MessageBuilder/zervo-builders.js';
import { metaTyping, sendMetaComposited } from '../Utils/meta-compositing.js';
import { replayPlanning, replayPlanningOnly } from '../Utils/bot-planning-replay.js';
import { createGroupPrivateApi } from '../Utils/group-private.js';
import { executeWMexQuery } from './mex.js';
import { extractGroupMetadata } from './groups.js';

/** GraphQL (w:mex) query ids used by the account, trusted-device and profile helpers. */
export const PRIVACY_MEX_IDS = Object.freeze({
    FETCH_USER_PICTURE: '24983561624604410',
    PROFILE_PICTURE_MUT: '24714239711610700',
    ACCOUNT_LOGIN: '27298465499757130',
    ACCOUNT_LOGOUT: '26863447609979190',
    MULTI_ACCOUNT_REVOKE: '25846242091639660',
    ADD_MULTI_ACCOUNT: '25502812266025190',
    ADD_TRUSTED_DEVICE: '24522952587403290',
    GET_TRUSTED_DEVICES: '25123358920671964',
    UNTRUST_DEVICE: '26574930682133620',
    DELETE_TRUSTED_DEVICE: '33867503889559536',
    MOBILE_CONFIG_FETCH: '25676911271914596',
    LINKED_PROFILES_SET: '25013968611531010',
    LINKED_PROFILES_REMOVE: '24537675509265524',
    LINKED_PROFILES_UPDATE: '24876967165297616',
    MIGRATE_BLOCKLIST_LID: '25028600226770430'
});

export const USERNAME_EXTRA_QUERY_IDS = Object.freeze({
    CHECK_MULTI: '27134626522840286',
    GET_RECOMMENDATIONS: '26077456248616957'
});

export { REPORT_REASON_CODES };

const DEFAULT_AI_BOT = '867051314767696';

const extractAIGroupMetadata = (result) => {
    const create = getBinaryNodeChild(result, 'create');
    const group = getBinaryNodeChild(create || result, 'group') || getBinaryNodeChild(result, 'group');
    if (!group) throw new Error('Group node not found in result');
    return { ...extractGroupMetadata({ tag: 'result', attrs: {}, content: [group] }), isAIGroup: true };
};

const participantResults = (result, action) => {
    const node = getBinaryNodeChild(result, action);
    return getBinaryNodeChildren(node, 'participant').map((p) => ({ status: p.attrs.error || '200', jid: p.attrs.jid }));
};

/**
 * Adds the extra helpers to a finished socket: account/trusted-device calls, username lookups,
 * AI groups, user/message reports and newsletter status aliases. Mutates and returns `sock`.
 */
export const attachExtras = (sock, config = {}) => {
    const { query, generateMessageTag, signalRepository } = sock;
    const logger = sock.logger || config.logger;
    const mex = (variables, queryId, dataPath) => executeWMexQuery(variables, queryId, dataPath, query, generateMessageTag);

    // ── Account, trusted devices, linked profiles ────────────────────────────
    const accountApi = {
        fetchUserPictureInfo: (jid) => mex({ jid }, PRIVACY_MEX_IDS.FETCH_USER_PICTURE, 'xwa2_fetch_user_picture_info'),
        setProfilePictureMex: (imageBase64, type = 'image') => mex({ input: { image: imageBase64, type } }, PRIVACY_MEX_IDS.PROFILE_PICTURE_MUT, 'xwa2_profile_picture_mutation'),
        accountLogin: (phoneNumber) => mex({ input: { phone_number: phoneNumber } }, PRIVACY_MEX_IDS.ACCOUNT_LOGIN, 'xwa2_account_login'),
        accountLogout: (phoneNumber, enabledBiometric = false) => mex({ input: { phone_number: phoneNumber, enabled_biometric: enabledBiometric } }, PRIVACY_MEX_IDS.ACCOUNT_LOGOUT, 'xwa2_account_logout'),
        addMultiAccountLink: (phoneNumber) => mex({ input: { phone_number: phoneNumber } }, PRIVACY_MEX_IDS.ADD_MULTI_ACCOUNT, 'xwa2_add_multi_account_link'),
        revokeMultiAccount: (accountJid) => mex({ account_jid: accountJid }, PRIVACY_MEX_IDS.MULTI_ACCOUNT_REVOKE, 'xwa2_multi_account_revoke'),
        addTrustedDevice: (deviceId, deviceName) => mex({ device_id: deviceId, device_name: deviceName }, PRIVACY_MEX_IDS.ADD_TRUSTED_DEVICE, 'xwa2_add_trusted_device'),
        getTrustedDevices: () => mex({}, PRIVACY_MEX_IDS.GET_TRUSTED_DEVICES, 'xwa2_get_trusted_devices'),
        untrustTrustedDevice: (deviceId, reason = 'USER_INITIATED') => mex({ device_id: deviceId, reason }, PRIVACY_MEX_IDS.UNTRUST_DEVICE, 'xwa2_untrust_trusted_device'),
        deleteTrustedDevice: (deviceId) => mex({ device_id: deviceId }, PRIVACY_MEX_IDS.DELETE_TRUSTED_DEVICE, 'xwa2_delete_trusted_device'),
        fetchMobileConfig: (apiVersion = 0, epRefreshId = 0, flags = '') => mex({ api_version: apiVersion, ep_refresh_id: epRefreshId, flags }, PRIVACY_MEX_IDS.MOBILE_CONFIG_FETCH, 'xwa2_mobile_config_fetch'),
        linkedProfilesSet: (profiles) => mex({ profiles: profiles.map((p) => ({ type: p.type, ...(p.vid ? { vid: p.vid } : p.username ? { username: p.username } : {}) })) }, PRIVACY_MEX_IDS.LINKED_PROFILES_SET, 'xwa2_linked_profiles_set'),
        linkedProfilesRemove: (types) => mex({ profiles: types.map((type) => ({ type })) }, PRIVACY_MEX_IDS.LINKED_PROFILES_REMOVE, 'xwa2_linked_profiles_remove'),
        linkedProfilesUpdate: (profiles) => mex({ profiles: profiles.map(({ type, showOnProfile }) => ({ type, show_on_profile: showOnProfile })) }, PRIVACY_MEX_IDS.LINKED_PROFILES_UPDATE, 'xwa2_linked_profiles_update'),
        migrateBlocklistLid: (jids, dhash = '', dirtyAck = true) => mex({ input: { blocklist: jids.map((jid) => ({ jid })), dhash, dirty_ack: dirtyAck } }, PRIVACY_MEX_IDS.MIGRATE_BLOCKLIST_LID, 'xwa2_migrate_blocklist_lid')
    };

    // ── Username lookups ─────────────────────────────────────────────────────
    const usernameApi = {
        findUserByUsername: async (username, pin) => {
            const usync = new USyncQuery().withContactProtocol();
            const user = new USyncUser().withUsername(username);
            if (pin) user.withUsernameKey(pin);
            usync.withUser(user);
            const result = await sock.executeUSyncQuery(usync);
            if (!result?.list?.length) return null;
            const entry = result.list[0];
            return { jid: entry.id, contact: entry.contact ?? false };
        },
        fetchContactUsernames: async (...jids) => {
            const usync = new USyncQuery().withUsernameProtocol();
            for (const jid of jids) usync.withUser(new USyncUser().withId(jid));
            const result = await sock.executeUSyncQuery(usync);
            return result?.list ?? [];
        },
        checkUsernameMulti: (usernames) => mex({ usernames }, USERNAME_EXTRA_QUERY_IDS.CHECK_MULTI, 'xwa2_username_check_multi'),
        getUsernameRecommendations: (source = null) => mex(source ? { source } : {}, USERNAME_EXTRA_QUERY_IDS.GET_RECOMMENDATIONS, 'xwa2_username_get_recommendations')
    };

    // ── AI groups ────────────────────────────────────────────────────────────
    const groupQuery = sock.groupQuery;
    const botJid = (botUser) => `${botUser}@bot`;
    const aiGroupApi = groupQuery ? {
        aiGroupMetadata: async (jid) => extractAIGroupMetadata(await groupQuery(jid, 'get', [{ tag: 'query', attrs: { request: 'interactive' } }])),
        aiGroupCreate: async (subject, participants = [], options = {}) => {
            const { autoAddBot = true, botUser = DEFAULT_AI_BOT } = options;
            const result = await groupQuery('@g.us', 'set', [{
                tag: 'create',
                attrs: { subject, key: generateMessageIDV2() },
                content: participants.map((jid) => ({ tag: 'participant', attrs: { jid } }))
            }]);
            const metadata = extractAIGroupMetadata(result);
            if (autoAddBot !== false && metadata?.id) {
                try {
                    await groupQuery(metadata.id, 'set', [{ tag: 'add', attrs: {}, content: [{ tag: 'participant', attrs: { jid: botJid(botUser) } }] }]);
                } catch (err) {
                    logger?.warn?.({ err, jid: metadata.id }, 'failed to add the AI bot after group creation');
                }
            }
            return metadata;
        },
        aiGroupAddBot: async (jid, botUser = DEFAULT_AI_BOT) => participantResults(await groupQuery(jid, 'set', [{ tag: 'add', attrs: {}, content: [{ tag: 'participant', attrs: { jid: botJid(botUser) } }] }]), 'add'),
        aiGroupParticipantsUpdate: async (jid, participants, action) => participantResults(await groupQuery(jid, 'set', [{ tag: action, attrs: {}, content: participants.map((p) => ({ tag: 'participant', attrs: { jid: p } })) }]), action),
        aiGroupLeave: (id) => groupQuery('@g.us', 'set', [{ tag: 'leave', attrs: {}, content: [{ tag: 'group', attrs: { id } }] }]),
        aiGroupUpdateSubject: (jid, subject) => groupQuery(jid, 'set', [{ tag: 'subject', attrs: {}, content: Buffer.from(subject, 'utf-8') }]),
        aiGroupInviteCode: async (jid) => getBinaryNodeChild(await groupQuery(jid, 'get', [{ tag: 'invite', attrs: {} }]), 'invite')?.attrs.code,
        aiGroupRevokeInvite: async (jid) => getBinaryNodeChild(await groupQuery(jid, 'set', [{ tag: 'invite', attrs: {} }]), 'invite')?.attrs.code,
        aiGroupAcceptInvite: async (code) => getBinaryNodeChild(await groupQuery('@g.us', 'set', [{ tag: 'invite', attrs: { code } }]), 'group')?.attrs.jid,
        aiGroupSettingUpdate: (jid, setting) => groupQuery(jid, 'set', [{ tag: setting, attrs: {} }]),
        aiGroupToggleEphemeral: (jid, expiration) => groupQuery(jid, 'set', [expiration ? { tag: 'ephemeral', attrs: { expiration: String(expiration) } } : { tag: 'not_ephemeral', attrs: {} }])
    } : {};

    // ── Reports ─────────────
    const store = config.reportingInfoStore ?? (config.reportingInfoStore = createReportingInfoStore());
    const simpleReportQuery = (jid, messageKeys) => query({
        tag: 'iq',
        attrs: { type: 'set', xmlns: 'spam', to: S_WHATSAPP_NET },
        content: [buildSimpleReportNode(jid, messageKeys)]
    });
    const wReportQuery = async (node, label, meta, waitForAckMs = 5000) => {
        try {
            await query(node, waitForAckMs);
            logger?.info?.(meta, `${label} (ack received)`);
            return true;
        } catch (err) {
            const code = err?.output?.statusCode || err?.statusCode;
            if (code === 408 || err?.message?.toLowerCase?.().includes('timed out')) {
                logger?.warn?.(meta, `${label} (no ack; request likely sent)`);
                return false;
            }
            throw err;
        }
    };
    const resolveToPN = async (jid) => {
        if (!isLidUser(jid)) return jidNormalizedUser(jid);
        const pn = await signalRepository?.lidMapping?.getPNForLID?.(jid);
        if (!pn) {
            logger?.error?.({ jid }, 'resolveToPN: could not resolve LID to PN');
            throw new Error(`resolveToPN: no PN found for LID ${jid}`);
        }
        logger?.debug?.({ lid: jid, pn }, 'resolveToPN: resolved LID to PN');
        return jidNormalizedUser(pn);
    };
    const reportSpam = async (jid, options = {}) => {
        const { spamFlow: manualFlow, messages: manualMessages, maxMessages = 5 } = options;
        const { reportJid, spamFlow: autoFlow, isGroup } = await resolveReportContext(jid, signalRepository?.lidMapping);
        const spamFlow = manualFlow ?? autoFlow;
        let messages = manualMessages;
        if (!messages?.length) {
            messages = store.getForJid(reportJid, maxMessages);
            if (!messages.length && !isGroup) {
                messages = store.getForJid(jid, maxMessages);
                if (messages.length) logger?.debug?.({ jid, reportJid }, 'reportSpam: fell back to raw JID for store lookup');
            }
        }
        if (!messages?.length) {
            logger?.error?.({ jid, reportJid }, 'reportSpam: no reporting_tag stored, receive at least one message first');
            throw new Error(`reportSpam: no reporting_tag stored for ${jid}`);
        }
        const normalized = messages.slice(0, maxMessages).map((m) => ({
            stanzaId: m.stanzaId || m.id,
            timestamp: Number(m.timestamp || m.sendTimestamp || m.t) || Math.floor(Date.now() / 1000),
            reportingTag: m.reportingTag || m.tag,
            text: m.text != null ? String(m.text) : m.raw != null ? String(m.raw) : '',
            pushName: m.pushName || m.reportedPushName || '',
            messageType: m.messageType || m.type || 'text',
            fromJid: m.fromJid || m.from || reportJid
        }));
        logger?.debug?.({ jid: reportJid, spamFlow, count: normalized.length }, 'reportSpam: raw sending IQ');
        const result = await query(buildSpamReportIq(reportJid, normalized, spamFlow, logger));
        return { ...parseSpamReportResponse(result), messageCount: normalized.length };
    };
    const reportContact = async (jid, messageKeys = []) => {
        if (!isPnUser(jid) && !isLidUser(jid)) {
            logger?.error?.({ jid }, 'reportContact: invalid contact JID');
            throw new Error('reportContact requires a valid contact JID');
        }
        const pnJid = await resolveToPN(jid);
        return parseSpamReportResponse(await simpleReportQuery(pnJid, messageKeys));
    };
    const reportGroup = async (jid, messageKeys = []) => {
        if (!isJidGroup(jid)) {
            logger?.error?.({ jid }, 'reportGroup: invalid group JID');
            throw new Error('reportGroup requires a valid group JID');
        }
        const parsed = parseSpamReportResponse(await simpleReportQuery(jid, messageKeys));
        if (parsed.success) {
            try {
                await query({ tag: 'iq', attrs: { type: 'set', xmlns: 'w:g2', to: '@g.us' }, content: [{ tag: 'leave', attrs: {}, content: [{ tag: 'group', attrs: { id: jid } }] }] });
                logger?.info?.({ jid }, 'reportGroup: left group after successful report');
            } catch (err) {
                logger?.warn?.({ jid, err: err?.message }, 'reportGroup: leave failed after successful report');
            }
        }
        return parsed;
    };
    const reportUser = async (jid, reason = 'spam', waitForAckMs = 5000) => {
        const pnJid = await resolveToPN(jid);
        return wReportQuery({ tag: 'iq', attrs: { id: generateMessageTag(), xmlns: 'w:report', to: 's.whatsapp.net', type: 'set' }, content: [{ tag: 'user', attrs: { jid: pnJid, reason: String(REPORT_REASON_CODES[reason] ?? 1) } }] }, 'reported user', { jid: pnJid, reason }, waitForAckMs);
    };
    const reportMessage = async (jid, messageId, reason = 'spam', participantJid, waitForAckMs = 5000) => {
        const pnJid = await resolveToPN(jid);
        const participant = participantJid ? await resolveToPN(participantJid) : undefined;
        const attrs = { id: String(messageId), reason: String(REPORT_REASON_CODES[reason] ?? 1), ...(participant ? { participant } : {}) };
        return wReportQuery({ tag: 'iq', attrs: { id: generateMessageTag(), xmlns: 'w:report', to: 's.whatsapp.net', type: 'set' }, content: [{ tag: 'message', attrs }] }, 'reported message', { jid: pnJid, messageId, reason, participant }, waitForAckMs);
    };
    const reportAndBlockUser = async (jid, reason = 'spam', options = {}) => {
        const { waitForAckMs = 5000, maxAttempts = 4, delayMs = 1500 } = options;
        const pnJid = await resolveToPN(jid);
        let attempts = 0;
        while (attempts < maxAttempts) {
            await reportUser(pnJid, reason, waitForAckMs);
            attempts++;
            logger?.debug?.({ jid: pnJid, attempts }, 'reportAndBlockUser: attempt sent');
            await new Promise((r) => setTimeout(r, delayMs));
        }
        return { attempts };
    };
    const reportApi = {
        reportSpam,
        reportSpamTagged: reportSpam,
        reportContact,
        reportGroup,
        reportUser,
        reportMessage,
        reportAndBlockUser,
        getStoredReportingInfo: (jid, max = 5) => store.getForJid(jid, max),
        clearStoredReportingInfo: (jid) => store.clear(jid),
        reportingInfoStore: store,
        SPAM_FLOWS: REPORT_SPAM_FLOWS,
        REPORT_REASON_CODES
    };

    // ── Newsletter status aliases (our implementations live in Utils/newsletter-status.js) ──
    const statusApi = {};
    if (sock.sendNewsletterStatus) statusApi.newsletterSendStatus = (jid, content, options) => sock.sendNewsletterStatus(jid, content, options);
    if (sock.sendNewsletterStatusReaction) statusApi.newsletterReactStatus = (jid, parentServerId, reaction, options) => sock.sendNewsletterStatusReaction(jid, parentServerId, reaction, options);
    if (sock.revokeNewsletterStatus) statusApi.newsletterRevokeStatus = (jid, statusId, options) => sock.revokeNewsletterStatus(jid, statusId, options);
    if (sock.getNewsletterStatuses) statusApi.newsletterFetchStatus = (jid, options) => sock.getNewsletterStatuses(jid, options);
    if (sock.getNewsletterStatusUpdates) statusApi.newsletterFetchStatusUpdates = (jid, options) => sock.getNewsletterStatusUpdates(jid, options);

    const banApi = { checkStatusWA };
    const builderApi = buildZervoShorthands(sock);
    const privateApi = createGroupPrivateApi(sock, config);
    const metaApi = {
        metaTyping: (jid, opts) => metaTyping(sock, jid, opts),
        sendMetaComposited: (jid, content, opts) => sendMetaComposited(sock, jid, content, opts),
        replayPlanning: (jid, steps, finalContent, opts) => replayPlanning(sock, jid, steps, finalContent, opts),
        replayPlanningOnly: (jid, steps, opts) => replayPlanningOnly(sock, jid, steps, opts)
    };
    for (const api of [accountApi, usernameApi, aiGroupApi, reportApi, statusApi, banApi, metaApi, builderApi, privateApi]) {
        for (const [name, fn] of Object.entries(api)) {
            // keep real functions that already exist, but replace missing or undefined placeholders
            if (sock[name] === undefined || (typeof fn === 'function' && typeof sock[name] !== 'function')) sock[name] = fn;
        }
    }
    return sock;
};
