/* RabbitXmd Baileys maintained distribution. Upstream notices and license are preserved in LICENSE and NOTICE.md. */
import { Boom } from '@hapi/boom';
import { proto } from '../../WAProto/index.js';
import { areJidsSameUser, isHostedLidUser, isHostedPnUser, isJidBroadcast, isJidGroup, isJidMetaAI, isJidNewsletter, isJidStatusBroadcast, isLidUser, isPnUser

 } from '../WABinary/index.js';
import { unpadRandomMax16 } from './generics.js';
import { RetryReason } from './message-retry-manager.js';
const findChildByTag = (node, tag) => {
    if (!node || !Array.isArray(node.content)) {
        return undefined;
    }
    return node.content.find(child => child?.tag === tag);
};
const readIntAttr = (attrs, key) => {
    const raw = attrs?.[key];
    if (raw === undefined || raw === null || raw === '') {
        return undefined;
    }
    const parsed = Number.parseInt(String(raw), 10);
    return Number.isFinite(parsed) ? parsed : undefined;
};
export const extractNewsletterMessageMeta = (stanza) => {
    const meta = findChildByTag(stanza, 'meta');
    if (!meta) {
        return undefined;
    }
    const result = {};
    const adminProfile = findChildByTag(meta, 'admin_profile');
    if (adminProfile) {
        const name = findChildByTag(adminProfile, 'name');
        const picture = findChildByTag(adminProfile, 'picture');
        const content = name?.content;
        result.adminProfile = {
            id: adminProfile.attrs?.id,
            name: typeof content === 'string'
                ? content
                : content instanceof Uint8Array
                    ? Buffer.from(content).toString('utf-8')
                    : undefined,
            pictureId: picture?.attrs?.id,
            pictureDirectPath: picture?.attrs?.direct_path
        };
    }
    if (findChildByTag(meta, 'paid_partnership')) {
        result.paidPartnership = true;
    }
    if (findChildByTag(meta, 'ai_content')) {
        result.aiContent = true;
    }
    const editTimestamp = readIntAttr(meta.attrs, 'msg_edit_t');
    if (editTimestamp !== undefined) {
        result.editTimestamp = editTimestamp;
    }
    const originalTimestamp = readIntAttr(meta.attrs, 'original_msg_t');
    if (originalTimestamp !== undefined) {
        result.originalTimestamp = originalTimestamp;
    }
    return Object.keys(result).length ? result : undefined;
};
export const getDecryptionJid = async (sender, repository) => {
    if (isLidUser(sender) || isHostedLidUser(sender)) {
        return sender;
    }
    const mapped = await repository.lidMapping.getLIDForPN(sender);
    return mapped || sender;
};
const storeMappingFromEnvelope = async (stanza, sender, repository, decryptionJid, logger) => {

    const { senderAlt } = extractAddressingContext(stanza);
    if (senderAlt && isLidUser(senderAlt) && isPnUser(sender) && decryptionJid === sender) {
        try {
            await repository.lidMapping.storeLIDPNMappings([{ lid: senderAlt, pn: sender }]);
            await repository.migrateSession(sender, senderAlt);
            logger.debug({ sender, senderAlt }, 'Stored LID mapping from envelope');
        }
        catch (error) {
            logger.warn({ sender, senderAlt, error }, 'Failed to store LID mapping');
        }
    }
};
export const NO_MESSAGE_FOUND_ERROR_TEXT = 'Message absent from node';
export const MISSING_KEYS_ERROR_TEXT = 'Key used already or never filled';
export const ACCOUNT_RESTRICTED_TEXT = 'Your account has been restricted';

export const DECRYPTION_RETRY_CONFIG = {
    maxRetries: 3,
    baseDelayMs: 100,
    sessionRecordErrors: ['No session record', 'SessionError: No session record']
};

/** Maps a decryption error to the retry reason sent back to the sender. */
export const getDecryptionRetryReason = (error) => {
    const errorMessage = error?.message || error?.toString() || '';
    if (errorMessage.includes('Bad MAC') || errorMessage.includes('No matching sessions found for message')) {
        return RetryReason.SignalErrorBadMac;
    }
    if (DECRYPTION_RETRY_CONFIG.sessionRecordErrors.some(pattern => errorMessage.includes(pattern)) ||
        errorMessage.includes('No sessions') ||
        errorMessage.includes('No open session') ||
        errorMessage.includes('No session found to decrypt message') ||
        errorMessage.includes('No SenderKeyRecord found for decryption')) {
        return RetryReason.SignalErrorNoSession;
    }
    return RetryReason.UnknownError;
};

const GROUP_STATUS_WRAPPERS = ['groupStatusMessage', 'groupStatusMessageV2'];
const findStanzaNode = (node, predicate, depth = 0) => {
    if (!node || typeof node !== 'object' || depth > 6)
        return undefined;
    if (predicate(node))
        return node;
    if (Array.isArray(node.content)) {
        for (const child of node.content) {
            const hit = findStanzaNode(child, predicate, depth + 1);
            if (hit)
                return hit;
        }
    }
    return undefined;
};

/**
 * True when a raw stanza is a NEW group status post: a `<status from="group@g.us">` stanza, or a `<message>`
 * carrying `<meta is_group_status="true"/>`. Reactions, edits, pins, revokes and "group was mentioned" notices are not.
 */
const findGroupStatusMeta = (stanza) => findStanzaNode(stanza, node => node.tag === 'meta' &&
    !!node.attrs &&
    Object.entries(node.attrs).some(([key, value]) => /group.?status/i.test(key) && !/mention/i.test(key) && !/^(false|0|)$/i.test(String(value))));
/**
 * True when the stanza itself says "group status": a `<status>` stanza from a group, or a message carrying
 * `<meta is_group_status="true"/>`. Unlike `isGroupStatusStanza` this also holds for reactions, edits and other
 * add-ons sent to a group status, so it is the right check for flagging a received message.
 */
export const isGroupStatusFlagStanza = (stanza) => {
    const attrs = stanza?.attrs;
    if (!attrs?.id || !isJidGroup(attrs.from))
        return false;
    return stanza.tag === 'status' || !!findGroupStatusMeta(stanza);
};
/**
 * The sending device can put message-level context beside `deviceSentMessage`.
 * Keep it on the unwrapped message so linked devices can resolve associations and message secrets.
 */
export const unwrapDeviceSentMessage = (msg) => {
    const inner = msg.deviceSentMessage?.message;
    if (!inner) {
        return msg;
    }
    const outerContext = msg.messageContextInfo;
    if (!outerContext) {
        return inner;
    }
    const innerContext = inner.messageContextInfo;
    const context = {
        ...outerContext,
        ...Object.fromEntries(Object.entries(innerContext ?? {}).filter(([, value]) => value !== null && value !== undefined))
    };
    // Protobuf decoding initializes an absent repeated field to an empty array.
    if (!innerContext?.threadId?.length && outerContext.threadId?.length) {
        context.threadId = outerContext.threadId;
    }
    inner.messageContextInfo = context;
    return inner;
};
export const isGroupStatusStanza = (stanza) => {
    const attrs = stanza?.attrs;
    if (!attrs?.id || !isJidGroup(attrs.from))
        return false;
    const flagged = findGroupStatusMeta(stanza);
    if (stanza.tag !== 'status' && !flagged)
        return false;
    const meta = flagged || findStanzaNode(stanza, node => node.tag === 'meta');
    if (/add_on/i.test(String(meta?.attrs?.content_type || '')))
        return false;
    if (attrs.edit && String(attrs.edit) !== '0')
        return false;
    if (attrs.category === 'peer')
        return false;
    if (attrs.type && /^(reaction|poll_update|poll_vote|event_response|pin|keep|revoke)$/i.test(String(attrs.type)))
        return false;
    return true;
};

/** True when the proto carries a group status post wrapper. */
export const hasGroupStatusWrapper = (message) => !!message?.groupStatusMessageV2?.message || !!message?.groupStatusMessage?.message;
/** True for a group status post, or for an add-on (reaction, edit, ...) that arrived flagged as a group status. */
export const isGroupStatusMessage = (msg) => msg?.isGroupStatus === true || hasGroupStatusWrapper(msg?.message);
/** Puts a decoded message inside the group status wrapper, unless it already is. */
export const wrapGroupStatusMessage = (message) => {
    if (!message || typeof message !== 'object')
        return message;
    if (GROUP_STATUS_WRAPPERS.some(key => message[key]))
        return message;
    return { groupStatusMessageV2: { message } };
};

export const NACK_REASONS = {
    StaleGroupAddressingMode: 421,
    SenderReachoutTimelocked: 463,
    NewChatMessagesCapped: 475,
    ParsingError: 487,
    UnrecognizedStanza: 488,
    UnrecognizedStanzaClass: 489,
    UnrecognizedStanzaType: 490,
    InvalidProtobuf: 491,
    InvalidHostedCompanionStanza: 493,
    MissingMessageSecret: 495,
    SignalErrorOldCounter: 496,
    MessageDeletedOnPeer: 499,
    UnhandledError: 500,
    UnsupportedAdminRevoke: 550,
    UnsupportedLIDGroup: 551,
    DBOperationFailed: 552
};

export const SERVER_ERROR_CODES = {

    MessageAccountRestriction: '463',

    SmaxInvalid: '479',

    NewChatMessagesCapped: '475'
};

export const RETRYABLE_ACK_CODES = new Set(['408', '429', '500', '503']);
export const extractAddressingContext = (stanza) => {
    let senderAlt;
    let recipientAlt;
    const sender = stanza.attrs.participant || stanza.attrs.from;
    const addressingMode = stanza.attrs.addressing_mode || (sender?.endsWith('lid') ? 'lid' : 'pn');
    if (addressingMode === 'lid') {

        senderAlt = stanza.attrs.participant_pn || stanza.attrs.sender_pn || stanza.attrs.peer_recipient_pn;
        recipientAlt = stanza.attrs.recipient_pn;

    }
    else {

        senderAlt = stanza.attrs.participant_lid || stanza.attrs.sender_lid || stanza.attrs.peer_recipient_lid;
        recipientAlt = stanza.attrs.recipient_lid;

    }
    return {
        addressingMode,
        senderAlt,
        recipientAlt
    };
};

export function decodeMessageNode(stanza, meId, meLid) {
    let msgType;
    let chatId;
    let author;
    let fromMe = false;
    const msgId = stanza.attrs.id;
    const from = stanza.attrs.from;
    const participant = stanza.attrs.participant;
    const recipient = stanza.attrs.recipient;
    if (!msgId) {
        throw new Boom('Invalid message stanza: missing id attribute', { data: stanza });
    }
    if (!from) {
        throw new Boom('Invalid message stanza: missing from attribute', { data: stanza });
    }
    const addressingContext = extractAddressingContext(stanza);
    const isMe = (jid) => areJidsSameUser(jid, meId);
    const isMeLid = (jid) => areJidsSameUser(jid, meLid);
    if (isPnUser(from) || isLidUser(from) || isHostedLidUser(from) || isHostedPnUser(from)) {
        if (recipient && !isJidMetaAI(recipient)) {
            if (!isMe(from) && !isMeLid(from)) {
                throw new Boom('receipient present, but msg not from me', { data: stanza });
            }
            if (isMe(from) || isMeLid(from)) {
                fromMe = true;
            }
            chatId = recipient;
        }
        else {

            if (isMe(from) || isMeLid(from)) {
                fromMe = true;
            }
            chatId = from;
        }
        msgType = 'chat';
        author = from;
    }
    else if (isJidGroup(from)) {
        if (!participant) {
            throw new Boom('No participant in group message');
        }
        if (isMe(participant) || isMeLid(participant)) {
            fromMe = true;
        }
        msgType = 'group';
        author = participant;
        chatId = from;
    }
    else if (isJidBroadcast(from)) {
        if (!participant) {
            throw new Boom('No participant in group message');
        }
        const isParticipantMe = isMe(participant);
        if (isJidStatusBroadcast(from)) {
            msgType = isParticipantMe ? 'direct_peer_status' : 'other_status';
        }
        else {
            msgType = isParticipantMe ? 'peer_broadcast' : 'other_broadcast';
        }
        fromMe = isParticipantMe;
        chatId = from;
        author = participant;
    }
    else if (isJidNewsletter(from)) {
        msgType = 'newsletter';
        chatId = from;
        author = from;
        if (isMe(from) || isMeLid(from)) {
            fromMe = true;
        }
    }
    else {
        throw new Boom('Unknown message type', { data: stanza });
    }
    const pushname = stanza?.attrs?.notify;
    const key = {
        remoteJid: chatId,
        remoteJidAlt: !isJidGroup(chatId) ? addressingContext.senderAlt : undefined,
        remoteJidUsername: !isJidGroup(chatId)
            ? stanza.attrs.peer_recipient_username || stanza.attrs.recipient_username
            : undefined,
        fromMe,
        id: msgId,
        participant,
        participantAlt: isJidGroup(chatId) ? addressingContext.senderAlt : undefined,
        participantUsername: stanza.attrs.participant ? stanza.attrs.participant_username : undefined,
        addressingMode: addressingContext.addressingMode,
        ...(msgType === 'newsletter' && stanza.attrs.server_id ? { server_id: stanza.attrs.server_id } : {})
    };
    const fullMessage = {
        key,
        category: stanza.attrs.category,
        messageTimestamp: +stanza.attrs.t,
        pushName: pushname,
        broadcast: isJidBroadcast(from)
    };
    if (msgType === 'newsletter') {
        const meta = extractNewsletterMessageMeta(stanza);
        if (meta) {
            fullMessage.newsletterMeta = meta;
            if (meta.adminProfile?.name) {
                fullMessage.pushName = fullMessage.pushName || meta.adminProfile.name;
            }
        }
        if (stanza.attrs.is_sender === 'true') {
            fullMessage.key.fromMe = true;
            fullMessage.key.isNewsletterSender = true;
        }
    }
    // what kind of status this is: a personal status (status@broadcast), or a <status> stanza from a group or channel
    const statusKind = isJidStatusBroadcast(from)
        ? 'personal'
        : stanza.tag === 'status'
            ? isJidGroup(from)
                ? 'group'
                : isJidNewsletter(from)
                    ? 'channel'
                    : undefined
            : undefined;
    if (statusKind) {
        fullMessage.statusKind = statusKind;
    }
    if (isGroupStatusFlagStanza(stanza)) {
        fullMessage.isGroupStatus = true;
    }
    if (key.fromMe) {
        fullMessage.status = proto.WebMessageInfo.Status.SERVER_ACK;
    }
    return {
        fullMessage,
        author,
        sender: msgType === 'chat' ? author : chatId
    };
}
export const decryptMessageNode = (stanza, meId, meLid, repository, logger) => {
    const { fullMessage, author, sender } = decodeMessageNode(stanza, meId, meLid);
    return {
        fullMessage,
        category: stanza.attrs.category,
        author,
        async decrypt() {
            let decryptables = 0;
            let decryptionErrorCode;
            if (Array.isArray(stanza.content)) {
                for (const { tag, attrs, content } of stanza.content) {
                    if (tag === 'verified_name' && content instanceof Uint8Array) {
                        try {
                            const cert = proto.VerifiedNameCertificate.decode(content);
                            const details = proto.VerifiedNameCertificate.Details.decode(cert.details);
                            fullMessage.verifiedBizName = details.verifiedName;
                        }
                        catch (err) {
                            logger?.warn?.({ err, key: fullMessage.key }, 'could not read the verified business name, leaving it unset');
                        }
                    }
                    if (tag === 'unavailable' && attrs.type === 'view_once') {
                        fullMessage.key.isViewOnce = true;
                    }
                    if (attrs.count && tag === 'enc') {
                        fullMessage.retryCount = Number(attrs.count);
                    }
                    if (tag === 'enc' && attrs.type === 'msmsg' && stanza.attrs._msmsgDecrypted) {
                        // Meta AI bot message, already decrypted by the receive handler
                        decryptables += 1;
                        let botMsg = stanza.attrs._msmsgDecrypted;
                        botMsg = botMsg.deviceSentMessage?.message || botMsg;
                        if (fullMessage.message) {
                            Object.assign(fullMessage.message, botMsg);
                        }
                        else {
                            fullMessage.message = botMsg;
                        }
                        continue;
                    }
                    if (tag !== 'enc' && tag !== 'plaintext') {
                        continue;
                    }
                    if (!(content instanceof Uint8Array)) {
                        continue;
                    }
                    decryptables += 1;
                    let msgBuffer;
                    const decryptionJid = await getDecryptionJid(author, repository);
                    if (tag !== 'plaintext') {

                        await storeMappingFromEnvelope(stanza, author, repository, decryptionJid, logger);
                    }
                    try {
                        const e2eType = tag === 'plaintext' ? 'plaintext' : attrs.type;
                        switch (e2eType) {
                            case 'skmsg':
                                msgBuffer = await repository.decryptGroupMessage({
                                    group: sender,
                                    authorJid: author,
                                    msg: content
                                });
                                break;
                            case 'pkmsg':
                            case 'msg':
                                msgBuffer = await repository.decryptMessage({
                                    jid: decryptionJid,
                                    type: e2eType,
                                    ciphertext: content
                                });
                                break;
                            case 'plaintext':
                                msgBuffer = content;
                                break;
                            default:
                                throw new Error(`Unknown e2e type: ${e2eType}`);
                        }
                        let msg = proto.Message.decode(e2eType !== 'plaintext' ? unpadRandomMax16(msgBuffer) : msgBuffer);
                        msg = unwrapDeviceSentMessage(msg);
                        if (msg.senderKeyDistributionMessage) {

                            try {
                                await repository.processSenderKeyDistributionMessage({
                                    authorJid: author,
                                    item: msg.senderKeyDistributionMessage
                                });
                            }
                            catch (err) {
                                logger.error({ key: fullMessage.key, err }, 'failed to process sender key distribution message');
                            }
                        }
                        if (fullMessage.message) {
                            Object.assign(fullMessage.message, msg);
                        }
                        else {
                            fullMessage.message = msg;
                        }
                    }
                    catch (err) {
                        decryptionErrorCode = getDecryptionRetryReason(err);
                        const errorContext = {
                            key: fullMessage.key,
                            err,
                            messageType: tag === 'plaintext' ? 'plaintext' : attrs.type,
                            sender,
                            author,
                            decryptionErrorCode,
                            isSessionRecordError: isSessionRecordError(err)
                        };
                        if (decryptionErrorCode === RetryReason.SignalErrorBadMac || decryptionErrorCode === RetryReason.SignalErrorNoSession) {
                            logger.debug(errorContext, 'session decryption failed');
                        }
                        else {
                            logger.error(errorContext, 'failed to decrypt message');
                        }
                        fullMessage.messageStubType = proto.WebMessageInfo.StubType.CIPHERTEXT;
                        fullMessage.messageStubParameters = [(err?.message || err?.toString() || 'Unknown decryption error').toString()];
                    }
                }
            }

            // a group status the sender already wrapped carries no stanza flag
            if (isJidGroup(fullMessage.key?.remoteJid) && hasGroupStatusWrapper(fullMessage.message)) {
                fullMessage.isGroupStatus = true;
            }
            if (!decryptables && !fullMessage.key?.isViewOnce) {
                fullMessage.messageStubType = proto.WebMessageInfo.StubType.CIPHERTEXT;
                fullMessage.messageStubParameters = [NO_MESSAGE_FOUND_ERROR_TEXT];
            }
            return decryptionErrorCode;
        }
    };
};

function isSessionRecordError(error) {
    const errorMessage = error?.message || error?.toString() || '';
    return DECRYPTION_RETRY_CONFIG.sessionRecordErrors.some(errorPattern => errorMessage.includes(errorPattern));
}
