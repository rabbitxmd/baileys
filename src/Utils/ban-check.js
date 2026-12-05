/* RabbitXmd Baileys maintained distribution. Upstream notices and license are preserved in LICENSE and NOTICE.md. */
import { createHash, randomBytes, randomUUID } from 'crypto';
import { Curve, signedKeyPair } from './crypto.js';
import { generateRegistrationId } from './generics.js';
import { DEFAULT_CONNECTION_CONFIG } from '../Defaults/index.js';

const MOBILE_REGISTRATION_ENDPOINT = 'https://v.whatsapp.net/v2';
const GRAPHQL_ENDPOINT = 'https://graph.whatsapp.com/graphql';
const GRAPHQL_ACCESS_TOKEN = 'WA|1015890928915437|3201f239340c1c8ec6262a6dad04200e';
const GRAPHQL_BAN_STATUS_DOC_ID = '25573756098908502';
const TOKEN_PREFIX = '0a1mLfGUIBVrMKF1RdvLI5lkRBvof6vn0fD2QRSM';

const TWO_DIGIT_CODES = new Set(['20', '27', '30', '31', '32', '33', '34', '36', '39', '40', '41', '43', '44', '45', '46', '47', '48', '49', '51', '52', '53', '54', '55', '56', '57', '58', '60', '61', '62', '63', '64', '65', '66', '81', '82', '84', '86', '90', '91', '92', '93', '94', '95', '98']);

/** Splits an international number into calling code and national number. */
export const splitPhoneNumber = async (digits) => {
    try {
        const { parsePhoneNumberWithError } = await import('libphonenumber-js');
        const parsed = parsePhoneNumberWithError(`+${digits}`);
        return { countryCode: parsed.countryCallingCode, nationalNumber: parsed.nationalNumber };
    }
    catch {
        // libphonenumber-js is optional, fall back to the calling code table
    }
    const length = digits[0] === '1' || digits[0] === '7' ? 1 : TWO_DIGIT_CODES.has(digits.slice(0, 2)) ? 2 : 3;
    return { countryCode: digits.slice(0, length), nationalNumber: digits.slice(length) };
};

const urlencode = (str) => String(str).replace(/-/g, '%2d').replace(/_/g, '%5f').replace(/~/g, '%7e');
const toUrlHex = (buffer) => Array.from(buffer, (x) => `%${x.toString(16).padStart(2, '0')}`).join('');

const createProbeParams = (countryCode, nationalNumber, waVersion) => {
    const identityKey = Curve.generateKeyPair();
    const signedPreKey = signedKeyPair(identityKey, 1);
    const noiseKey = Curve.generateKeyPair();
    const registrationId = Buffer.alloc(4);
    registrationId.writeInt32BE(generateRegistrationId());
    const signedKeyId = Buffer.alloc(3);
    signedKeyId.writeInt16BE(signedPreKey.keyId);
    const versionHash = createHash('md5').update(waVersion).digest('hex');
    const token = createHash('md5').update(Buffer.concat([Buffer.from(TOKEN_PREFIX + versionHash), Buffer.from(nationalNumber)])).digest('hex');
    return {
        cc: countryCode,
        in: nationalNumber,
        Rc: '0',
        lg: 'en',
        lc: 'GB',
        mistyped: '6',
        authkey: Buffer.from(noiseKey.public).toString('base64url'),
        e_regid: registrationId.toString('base64url'),
        e_keytype: 'BQ',
        e_ident: Buffer.from(identityKey.public).toString('base64url'),
        e_skey_id: signedKeyId.toString('base64url'),
        e_skey_val: Buffer.from(signedPreKey.keyPair.public).toString('base64url'),
        e_skey_sig: Buffer.from(signedPreKey.signature).toString('base64url'),
        fdid: randomUUID(),
        network_ratio_type: '1',
        expid: randomBytes(16).toString('base64url'),
        simnum: '1',
        hasinrc: '1',
        pid: Math.floor(Math.random() * 1000).toString(),
        id: toUrlHex(randomBytes(20)),
        backup_token: toUrlHex(randomBytes(20)),
        token
    };
};

const mobileRegisterExists = async (params, userAgent, timeoutMs) => {
    const query = Object.entries(params).filter(([, v]) => v !== null && v !== undefined).map(([k, v]) => `${k}=${urlencode(v)}`).join('&');
    const response = await fetch(`${MOBILE_REGISTRATION_ENDPOINT}/exist?${query}`, {
        headers: { 'User-Agent': userAgent },
        signal: AbortSignal.timeout(timeoutMs)
    });
    const json = await response.json().catch(() => ({}));
    if (response.status > 300 || json.reason) throw json;
    if (json.status && !['ok', 'sent'].includes(json.status)) throw json;
    return json;
};

/** Looks up the ban and appeal details Meta keeps for an appeal token. */
export const getBanDetails = async (appealToken, userAgent, timeoutMs = 20000) => {
    const response = await fetch(GRAPHQL_ENDPOINT, {
        method: 'POST',
        headers: { 'User-Agent': userAgent, 'Content-Type': 'application/json' },
        body: JSON.stringify({
            variables: JSON.stringify({ app_id: 'dev.app.id', request_token: appealToken }),
            access_token: GRAPHQL_ACCESS_TOKEN,
            doc_id: GRAPHQL_BAN_STATUS_DOC_ID,
            lang: 'en_GB'
        }),
        signal: AbortSignal.timeout(timeoutMs)
    });
    const json = await response.json().catch(() => ({}));
    return json?.data?.whatsapp_support_ban_appeal_status || null;
};

/**
 * Checks whether a WhatsApp number is active, banned or blocked, without a socket or login.
 * Resolves to { number, status, isBanned, isNeedOfficialWa, banInfo } where status is one of
 * 'active', 'banned', 'blocked', 'rate_limited' or 'error'.
 */
export const checkStatusWA = async (phoneNumber, options = {}) => {
    if (!phoneNumber) throw new Error('Please provide a phone number');
    const digits = String(phoneNumber).split('@')[0].split(':')[0].replace(/\D/g, '');
    if (digits.length < 7) throw new Error('Invalid phone number');
    const number = `+${digits}`;
    const waVersion = (options.version || DEFAULT_CONNECTION_CONFIG.version).join('.');
    const userAgent = `WhatsApp/${waVersion} iOS/17.5.1 Device/Apple-iPhone_13`;
    const timeoutMs = options.timeoutMs ?? 20000;
    const build = (status, isBanned, isNeedOfficialWa, banInfo = null) => ({ number, status, isBanned, isNeedOfficialWa, banInfo });
    const { countryCode, nationalNumber } = await splitPhoneNumber(digits);
    try {
        await mobileRegisterExists(createProbeParams(countryCode, nationalNumber, waVersion), userAgent, timeoutMs);
        return build('active', false, false);
    }
    catch (err) {
        if (err?.appeal_token) {
            const details = await getBanDetails(err.appeal_token, userAgent, timeoutMs).catch(() => null);
            const appealStatus = details?.status || null;
            const banType = appealStatus === 'BANNED' ? 'permanent' : 'temporary';
            return build('banned', true, false, {
                banType,
                violationType: err.violation_type || null,
                violationReason: err.violation_type ? `Type ${err.violation_type}` : 'Unknown',
                canAppeal: banType !== 'permanent',
                appealToken: err.appeal_token,
                banTime: details?.ban_time || null,
                banDate: details?.ban_time ? new Date(details.ban_time * 1000).toISOString() : null,
                appealStatus,
                appealCreatedAt: details?.appeal_creation_time ? new Date(details.appeal_creation_time * 1000).toISOString() : null
            });
        }
        if (err?.custom_block_screen) return build('blocked', false, true);
        if (err?.reason === 'incorrect') return build('active', false, false);
        if (err?.reason === 'temporarily_unavailable') return build('rate_limited', false, false);
        return build('error', false, false);
    }
};
