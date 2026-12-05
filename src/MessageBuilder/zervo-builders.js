/* RabbitXmd Baileys maintained distribution. Upstream notices and license are preserved in LICENSE and NOTICE.md. */
import crypto from 'crypto';
import { proto } from '../../WAProto/index.js';
import { generateWAMessageFromContent } from '../Utils/messages.js';
import { getBizBinaryNode } from '../WABinary/generic-utils.js';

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

export const ZERVO_BUILDERS = Object.freeze({ Poll, Album, Event, Payment, Order });

/** Shorthand methods, added to the socket only where the name is free. */
export const buildZervoShorthands = (sock) => ({
    sendPoll: (jid, name, values, multiSelect = false, opts = {}) =>
        new Poll(sock).name(name).options(values).multiSelect(multiSelect ? 0 : 1).send(jid, opts),
    sendAlbum: (jid, items, quoted, opts = {}) =>
        new Album(sock).add(items).send(jid, { ...q(quoted), ...opts }),
    sendEvent: (jid, data, quoted, opts = {}) =>
        new Event(sock).from(data).send(jid, { ...q(quoted), ...opts }),
    sendPaymentRequest: (jid, data, quoted) =>
        new Payment(sock).from(data).send(jid, q(quoted)),
    sendOrder: (jid, data, quoted) =>
        new Order(sock).from(data).send(jid, q(quoted))
});
