/* RabbitXmd Baileys maintained distribution. Upstream notices and license are preserved in LICENSE and NOTICE.md. */
import crypto from 'crypto';
import { proto } from '../../WAProto/index.js';
import { generateWAMessageFromContent, prepareStickerPackMessage, prepareWAMessageMedia } from '../Utils/messages.js';
import { getBizBinaryNode } from '../WABinary/generic-utils.js';
import { A2UI, buildA2UIShorthands } from './a2ui.js';

const q = (quoted) => (quoted ? { quoted } : {});

/** Small chainable base: keeps the socket and a plain data bag. */
class ChainBuilder {
    #client;
    #data = {};
    constructor(client) {
        if (!client) throw new Error('Socket client is required');
        this.#client = client;
    }
    from(data = {}, opts = {}) {
        this.#data = { ...(data || {}), ...Object.fromEntries(Object.entries(opts).filter(([, v]) => v != null)) };
        return this;
    }
    get data() { return this.#data; }
    get client() { return this.#client; }
}

const toMedia = (v) => (typeof v === 'string' ? { url: v } : v);

// ─── Poll ─────────────────────────────────────────────────────────────────────
export class Poll extends ChainBuilder {
    #poll = { name: '', values: [], selectableCount: 1, toAnnouncementGroup: false };

    name(n) { this.#poll.name = n; return this; }
    options(list) { this.#poll.values = [...list]; return this; }
    addOption(o) { this.#poll.values.push(o); return this; }
    multiSelect(max = 0) { this.#poll.selectableCount = max; return this; }
    toAnnouncement(v = true) { this.#poll.toAnnouncementGroup = v; return this; }

    async send(jid, opts = {}) {
        if (!this.#poll.name) throw new Error('Poll name is required');
        if (this.#poll.values.length < 2) throw new Error('Poll requires at least 2 options');
        return this.client.sendMessage(jid, { poll: this.#poll }, opts);
    }
}

// ─── Album (sends each item after the album header, like the WA client) ─────────
export class Album extends ChainBuilder {
    #items = [];
    #delay = 1500;

    image(src, caption = '') { this.#items.push({ image: toMedia(src), caption }); return this; }
    video(src, caption = '') { this.#items.push({ video: toMedia(src), caption }); return this; }
    add(items) { this.#items.push(...items); return this; }
    setDelay(ms) { this.#delay = ms; return this; }

    async send(jid, opts = {}) {
        const items = this.#items.length ? this.#items : (this.data.items ?? []);
        if (items.length < 2) throw new Error('Album requires at least 2 items');
        return this.client.sendMessage(jid, { album: items }, { ...opts, albumDelay: opts.albumDelay ?? this.#delay });
    }
}

// ─── Event ────────────────────────────────────────────────────────────────────
export class Event extends ChainBuilder {
    #event = { name: '', description: '', startTime: Math.floor(Date.now() / 1000), extraGuestsAllowed: true, isCanceled: false };

    setName(n) { this.#event.name = n; return this; }
    setDescription(d) { this.#event.description = d; return this; }
    setLocation(loc) { this.#event.location = loc; return this; }
    setJoinLink(link) { this.#event.joinLink = link; return this; }
    setStartTime(t) { this.#event.startTime = Math.floor((t instanceof Date ? t : new Date(t)).getTime() / 1000); return this; }
    setEndTime(t) { this.#event.endTime = Math.floor((t instanceof Date ? t : new Date(t)).getTime() / 1000); return this; }
    setCanceled(v = true) { this.#event.isCanceled = v; return this; }

    async send(jid, opts = {}) {
        const event = { ...this.#event, ...this.data };
        if (!event.name) throw new Error('Event name is required');
        return this.client.sendMessage(jid, { event }, opts);
    }
}

// ─── Payment (request payment) ────────────────────────────────────────────────
export class Payment extends ChainBuilder {
    setAmount(a) { this.data.amount = a; return this; }
    setCurrency(c) { this.data.currency = c; return this; }
    setExpiry(t) { this.data.expiry = t; return this; }
    setNote(n) { this.data.note = n; return this; }
    setFrom(j) { this.data.from = j; return this; }

    async send(jid, opts = {}) {
        const d = this.data;
        const currency = d.currency ?? 'USD';
        const amount = Number(d.amount ?? 0);
        const ctx = opts.quoted ? { stanzaId: opts.quoted.key?.id, participant: opts.quoted.key?.participant, quotedMessage: opts.quoted.message } : {};
        const noteMessage = d.note ? { extendedTextMessage: { text: d.note, contextInfo: ctx } } : {};
        const msg = await generateWAMessageFromContent(jid, {
            requestPaymentMessage: proto.Message.RequestPaymentMessage.fromObject({
                expiryTimestamp: d.expiry ?? 0,
                amount1000: amount * 1000,
                currencyCodeIso4217: currency,
                requestFrom: d.from ?? '0@s.whatsapp.net',
                noteMessage,
                amount: proto.Money.create({ value: amount, offset: 1000, currencyCode: currency })
            })
        }, { userJid: this.client.user?.id, quoted: opts.quoted });
        const bizNode = getBizBinaryNode(msg.message);
        await this.client.relayMessage(jid, msg.message, { messageId: msg.key.id, additionalNodes: bizNode ? [bizNode] : [] });
        return msg;
    }
}

// ─── Order ────────────────────────────────────────────────────────────────────
export class Order extends ChainBuilder {
    setOrderId(id) { this.data.orderId = id; return this; }
    setTitle(t) { this.data.orderTitle = t; return this; }
    setItemCount(n) { this.data.itemCount = n; return this; }
    setTotal(amount, currency = 'USD') { this.data.totalAmount1000 = Number(amount) * 1000; this.data.totalCurrencyCode = currency; return this; }
    setThumbnail(buf) { this.data.thumbnail = buf; return this; }
    setSeller(jid) { this.data.sellerJid = jid; return this; }
    setToken(token) { this.data.token = token; return this; }

    async send(jid, opts = {}) {
        const o = this.data;
        const userJid = this.client.user?.id;
        const clean = (id) => { if (!id) return null; const [user] = id.split(':'); return user.includes('@') ? user : `${user}@s.whatsapp.net`; };
        const seller = clean(o.sellerJid) ?? clean(userJid) ?? clean(jid);
        const msg = await generateWAMessageFromContent(jid, {
            orderMessage: proto.Message.OrderMessage.create({
                orderId: o.orderId ?? `order${Date.now()}`,
                thumbnail: Buffer.isBuffer(o.thumbnail) ? o.thumbnail : undefined,
                itemCount: o.itemCount ?? 0,
                status: proto.Message.OrderMessage.OrderStatus.INQUIRY,
                surface: proto.Message.OrderMessage.OrderSurface.CATALOG,
                orderTitle: o.orderTitle,
                sellerJid: seller,
                token: o.token ?? '',
                totalAmount1000: o.totalAmount1000 ?? 0,
                totalCurrencyCode: o.totalCurrencyCode ?? 'USD',
                messageVersion: 2
            })
        }, { userJid, quoted: opts.quoted });
        const bizNode = getBizBinaryNode(msg.message);
        await this.client.relayMessage(jid, msg.message, { messageId: msg.key.id, additionalNodes: bizNode ? [bizNode] : [] });
        return msg;
    }
}

// ─── Interactive (native-flow buttons with optional header media) ────────────
/** Accepts { name, buttonParamsJson } or shorthands { text, url | call | id }. */
const toNativeButtons = (buttons = []) => buttons.map((b) => {
    if (b.name) return { name: b.name, buttonParamsJson: b.buttonParamsJson ?? JSON.stringify(b.params ?? {}) };
    if (b.url) return { name: 'cta_url', buttonParamsJson: JSON.stringify({ display_text: b.text, url: b.url, merchant_url: b.url }) };
    if (b.call) return { name: 'cta_call', buttonParamsJson: JSON.stringify({ display_text: b.text, phone_number: b.call }) };
    return { name: 'quick_reply', buttonParamsJson: JSON.stringify({ display_text: b.text ?? b.label ?? '', id: b.id ?? b.text ?? '' }) };
});

export class Interactive extends ChainBuilder {
    async send(jid, opts = {}) {
        const i = this.data;
        const upload = this.client.waUploadToServer;
        let media = null;
        if (i.image) media = await prepareWAMessageMedia({ image: i.image }, { upload });
        else if (i.video) media = await prepareWAMessageMedia({ video: i.video }, { upload });
        else if (i.document) media = await prepareWAMessageMedia({ document: i.document }, { upload });
        const header = { title: typeof i.header === 'string' ? i.header : (i.header?.title ?? ''), hasMediaAttachment: !!media, ...(media?.imageMessage ? { imageMessage: media.imageMessage } : {}), ...(media?.videoMessage ? { videoMessage: media.videoMessage } : {}), ...(media?.documentMessage ? { documentMessage: media.documentMessage } : {}) };
        const interactive = {
            header,
            body: { text: i.body?.text ?? i.body ?? i.title ?? '' },
            footer: { text: typeof i.footer === 'string' ? i.footer : (i.footer?.text ?? '') },
            ...(i.buttons?.length ? { nativeFlowMessage: { buttons: toNativeButtons(i.buttons), messageParamsJson: i.messageParamsJson ?? '' } } : {})
        };
        const msg = await generateWAMessageFromContent(jid, { interactiveMessage: interactive }, { userJid: this.client.user?.id, quoted: opts.quoted });
        const bizNode = getBizBinaryNode(msg.message);
        await this.client.relayMessage(jid, msg.message, { messageId: msg.key.id, additionalNodes: bizNode ? [bizNode] : [] });
        return msg;
    }
}

// ─── StickerPack (batched automatically when large) ──────────────────────────
export class StickerPack extends ChainBuilder {
    setStickers(s) { this.data.stickers = s; return this; }

    async send(jid, opts = {}) {
        const userJid = this.client.user?.id;
        const { quoted, ...passOpts } = opts;
        const result = await prepareStickerPackMessage(this.data, { upload: this.client.waUploadToServer, logger: this.client.logger, ...passOpts });
        const parts = result.isBatched ? result.stickerPackMessage : [result.stickerPackMessage];
        let last;
        for (let i = 0; i < parts.length; i++) {
            const msg = await generateWAMessageFromContent(jid, { stickerPackMessage: parts[i] }, { userJid, quoted });
            await this.client.relayMessage(jid, msg.message, { messageId: msg.key.id });
            last = msg;
            if (i < parts.length - 1) await new Promise((r) => setTimeout(r, 2000));
        }
        return last;
    }
}

// ─── Rich grids (AI rich response, unified sections) ─────────────────────────
const RICH_EXPIRY_MS = 30 * 24 * 60 * 60 * 1000;
const BOT_JID = '867051314767696@bot';

const richEnvelope = (unified, submessages = []) => ({
    messageContextInfo: { botMetadata: { pluginMetadata: {}, botRenderingConfigMetadata: { bloksVersioningId: '6e955f4ffe31e9c45cd7702090f9b02107f6ef04bbbae6062a2d9c9b99e03f05', pixelDensity: 2.75 } } },
    botForwardedMessage: {
        message: {
            richResponseMessage: {
                messageType: 1,
                submessages,
                unifiedResponse: { data: Buffer.from(JSON.stringify(unified), 'utf8') },
                contextInfo: { isForwarded: true, forwardingScore: 1, forwardedAiBotMessageInfo: { botJid: BOT_JID }, forwardOrigin: 4 }
            }
        }
    }
});

const mediaRef = (u, w, h, expiration, mime = 'image/png') => ({ url: u, url_fallback: u, mime_type: mime, expiration_timestamp_ms: expiration, width: w, height: h });

const imagePrimitive = (img, expiration) => {
    const url = typeof img === 'string' ? img : (img?.imageHighResUrl ?? img?.highResUrl ?? img?.fullUrl ?? img?.imagePreviewUrl ?? img?.previewUrl ?? img?.url ?? '');
    if (!url) throw new Error('image item requires a URL');
    const w = Number(img?.width ?? 600), h = Number(img?.height ?? 400);
    const mime = img?.mimeType ?? img?.mime_type ?? 'image/png';
    return {
        preview_image: mediaRef(url, w, h, expiration, mime),
        full_image: mediaRef(img?.highResUrl ?? url, w, h, expiration, mime),
        dark_mode_preview_image: mediaRef(img?.darkModePreviewUrl ?? url, w, h, expiration, mime),
        dark_mode_full_image: mediaRef(img?.darkModeHighResUrl ?? url, w, h, expiration, mime),
        asset_query_status: 'FETCHED',
        __typename: 'GenAIImagePrimitive'
    };
};

const sendRich = async (builder, jid, content, opts = {}) => {
    const userJid = builder.client.user?.id;
    const msg = await generateWAMessageFromContent(jid, content, { userJid, waUploadToServer: builder.client.waUploadToServer });
    const bizNode = getBizBinaryNode(msg.message);
    await builder.client.relayMessage(jid, msg.message, { messageId: msg.key.id, additionalNodes: bizNode ? [bizNode] : [] });
    return msg;
};

export class VerticalAlbum extends ChainBuilder {
    async send(jid, opts = {}) {
        const items = this.data.items ?? [];
        if (!Array.isArray(items) || items.length < 2) throw new Error('VerticalAlbum requires at least 2 items');
        const expiration = String(Date.now() + RICH_EXPIRY_MS);
        const primitives = items.map((item, i) => {
            if (item?.video) {
                const v = typeof item.video === 'string' ? { url: item.video } : item.video;
                if (!v.url) throw new Error(`VerticalAlbum item ${i}: video requires a URL`);
                return { media: { url: v.url, mime_type: v.mimeType ?? 'video/mp4', file_length: v.fileLength ?? 0, duration: v.duration ?? 0 }, imagine_type: 'ANIMATE', status: { status: 'READY' }, __typename: 'GenAIImaginePrimitive' };
            }
            return { ...imagePrimitive(item.image ?? item, expiration), display_mode: 'FULL_WIDTH', full_width: true };
        });
        const unified = { response_id: crypto.randomUUID(), sections: [{ view_model: { primitives, display_mode: 'FULL_WIDTH', full_width: true, __typename: 'GenAIVStackLayoutViewModel' } }] };
        return sendRich(this, jid, richEnvelope(unified), opts);
    }
}

export class GridImage extends ChainBuilder {
    async send(jid, opts = {}) {
        const images = this.data.images ?? this.data.imageUrls ?? [];
        if (!Array.isArray(images) || images.length < 2) throw new Error('GridImage requires at least 2 images');
        const expiration = String(Date.now() + RICH_EXPIRY_MS);
        const primitives = images.map((img) => imagePrimitive(img, expiration));
        const unified = { response_id: crypto.randomUUID(), sections: [{ view_model: { primitives, __typename: 'GenAIGridLayoutViewModel' } }] };
        const submessages = [{ messageType: 6, gridImageMetadata: { imageUrls: images.map((x) => (typeof x === 'string' ? x : (x.url ?? x.imageHighResUrl ?? ''))) } }];
        return sendRich(this, jid, richEnvelope(unified, submessages), opts);
    }
}

export class VideoGrid extends ChainBuilder {
    async send(jid, opts = {}) {
        const videos = this.data.videos ?? [];
        if (!Array.isArray(videos) || videos.length < 2) throw new Error('VideoGrid requires at least 2 videos');
        const primitives = videos.map((v, i) => {
            const item = typeof v === 'string' ? { url: v } : v;
            const url = item.url ?? item.videoUrl ?? item.reelsUrl;
            if (!url) throw new Error(`VideoGrid item ${i}: requires a URL`);
            return {
                reels_url: url,
                reels_title: item.title,
                thumbnail_url: item.thumbnailUrl ?? item.thumbnail,
                creator: item.creator,
                avatar_url: item.avatarUrl,
                likes_count: item.likes,
                comments_count: item.comments,
                shares_count: item.shares,
                is_verified: item.isVerified,
                video_delivery_response: {
                    progressive_urls: (item.progressiveUrls ?? []).map((u) => ({ progressive_url: u, __typename: 'GenAIProgressiveUrlResponse' })),
                    dash_manifests: (item.dashManifests ?? []).map((m) => ({ manifest_xml: m, __typename: 'GenAIDashManifestResponse' })),
                    __typename: 'GenAIVideoDeliveryResponse'
                },
                __typename: 'GenAIVideoPrimitive'
            };
        });
        const unified = { response_id: crypto.randomUUID(), sections: [{ view_model: { primitives, __typename: 'GenAIGridLayoutViewModel' } }] };
        return sendRich(this, jid, richEnvelope(unified), opts);
    }
}

export const ZERVO_BUILDERS = Object.freeze({ Poll, Album, Event, Payment, Order, Interactive, StickerPack, VerticalAlbum, GridImage, VideoGrid, A2UI });

/** Shorthand methods, added to the socket only where the name is free. */
export const buildZervoShorthands = (sock) => ({
    ...buildA2UIShorthands(sock),
    sendPoll: (jid, name, values, multiSelect = false, opts = {}) =>
        new Poll(sock).name(name).options(values).multiSelect(multiSelect ? 0 : 1).send(jid, opts),
    sendAlbum: (jid, items, quoted, opts = {}) =>
        new Album(sock).add(items).send(jid, { ...q(quoted), ...opts }),
    sendEvent: (jid, data, quoted, opts = {}) =>
        new Event(sock).from(data).send(jid, { ...q(quoted), ...opts }),
    sendPaymentRequest: (jid, data, quoted) =>
        new Payment(sock).from(data).send(jid, q(quoted)),
    sendOrder: (jid, data, quoted) =>
        new Order(sock).from(data).send(jid, q(quoted)),
    sendInteractive: (jid, data, quoted) =>
        new Interactive(sock).from(data).send(jid, q(quoted)),
    sendStickerPack: (jid, data, opts = {}) =>
        new StickerPack(sock).from(data).send(jid, opts),
    sendVerticalAlbum: (jid, items, opts = {}) =>
        new VerticalAlbum(sock).from({ items }).send(jid, opts),
    sendGridImage: (jid, images, opts = {}) =>
        new GridImage(sock).from({ images }).send(jid, opts),
    sendVideoGrid: (jid, videos, opts = {}) =>
        new VideoGrid(sock).from({ videos }).send(jid, opts)
});
