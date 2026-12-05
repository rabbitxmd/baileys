/* RabbitXmd Baileys maintained distribution. Upstream notices and license are preserved in LICENSE and NOTICE.md. */
import crypto from 'crypto';
import { generateWAMessageFromContent, prepareWAMessageMedia } from '../Utils/messages.js';
import { getBizBinaryNode } from '../WABinary/generic-utils.js';

const isHttp = (v) => typeof v === 'string' && /^https?:\/\//i.test(v);

const VALID = {
    imgVariant: ['icon', 'avatar', 'smallFeature', 'mediumFeature', 'largeFeature', 'header'],
    imgFit: ['contain', 'cover', 'fill', 'none', 'scaleDown'],
    textVariant: ['h1', 'h2', 'h3', 'h4', 'h5', 'caption', 'body'],
    btnVariant: ['default', 'primary', 'borderless'],
    colJustify: ['start', 'center', 'end', 'spaceBetween', 'spaceAround', 'spaceEvenly', 'stretch'],
    rowJustify: ['center', 'end', 'spaceAround', 'spaceBetween', 'spaceEvenly', 'start', 'stretch'],
    align: ['start', 'center', 'end', 'stretch'],
    listDir: ['vertical', 'horizontal'],
    tfVariant: ['longText', 'number', 'shortText', 'obscured'],
    cpVariant: ['mutuallyExclusive', 'multipleSelection'],
    cpDisplay: ['checkbox', 'chips'],
    divAxis: ['horizontal', 'vertical'],
    icons: ['accountCircle', 'add', 'arrowBack', 'arrowForward', 'attachFile', 'calendarToday', 'call', 'camera', 'check', 'close', 'delete', 'download', 'edit', 'event', 'error', 'fastForward', 'favorite', 'favoriteOff', 'folder', 'help', 'home', 'info', 'locationOn', 'lock', 'lockOpen', 'mail', 'menu', 'moreVert', 'moreHoriz', 'notificationsOff', 'notifications', 'pause', 'payment', 'person', 'phone', 'photo', 'play', 'print', 'refresh', 'rewind', 'search', 'send', 'settings', 'share', 'shoppingCart', 'skipNext', 'skipPrevious', 'star', 'starHalf', 'starOff', 'stop', 'upload', 'visibility', 'visibilityOff', 'volumeDown', 'volumeMute', 'volumeOff', 'volumeUp', 'warning']
};
const pick = (val, list, def) => (list.includes(val) ? val : def);
const need = (id, name) => { if (!id) throw new TypeError(`${name} requires an id`); return id; };
const strs = (a) => a.map(String);

/**
 * A2UI surface builder (catalog v0.9). Components are plain objects made with the static helpers,
 * a surface must contain a component with id "root". The catalog wants at least one Image component.
 */
export class A2UI {
    static VERSION = 'v0.9';
    static get CATALOG() { return `https://a2ui.org/specification/${this.VERSION}/catalogs/basic/catalog.json`; }
    static ICONS = VALID.icons;

    static text(id, text, { variant = 'body' } = {}) {
        return { id: need(id, 'text'), component: 'Text', text: String(text), variant: pick(variant, VALID.textVariant, 'body') };
    }
    static image(id, input, { variant = 'mediumFeature', fit = 'fill' } = {}) {
        if (!input) throw new TypeError('image requires a url, buffer, or file path');
        return { id: need(id, 'image'), component: 'Image', url: '', _raw: input, variant: pick(variant, VALID.imgVariant, 'mediumFeature'), fit: pick(fit, VALID.imgFit, 'fill') };
    }
    static icon(id, name) {
        if (!name) throw new TypeError('icon requires a name');
        if (typeof name === 'string' && !VALID.icons.includes(name)) throw new TypeError(`invalid icon: ${name}`);
        return { id: need(id, 'icon'), component: 'Icon', name };
    }
    static video(id, url) {
        if (!url) throw new TypeError('video requires a url');
        return { id: need(id, 'video'), component: 'Video', url: String(url) };
    }
    static audio(id, url, { description = '' } = {}) {
        if (!url) throw new TypeError('audio requires a url');
        return { id: need(id, 'audio'), component: 'AudioPlayer', url: String(url), ...(description ? { description: String(description) } : {}) };
    }
    static column(id, children = [], { justify = 'start', align = 'stretch' } = {}) {
        if (!children.length) throw new TypeError('column requires at least one child');
        return { id: need(id, 'column'), component: 'Column', children: strs(children), justify: pick(justify, VALID.colJustify, 'start'), align: pick(align, VALID.align, 'stretch') };
    }
    static row(id, children = [], { justify = 'start', align = 'stretch' } = {}) {
        if (!children.length) throw new TypeError('row requires at least one child');
        return { id: need(id, 'row'), component: 'Row', children: strs(children), justify: pick(justify, VALID.rowJustify, 'start'), align: pick(align, VALID.align, 'stretch') };
    }
    static list(id, children = [], { direction = 'vertical', align = 'stretch' } = {}) {
        if (!children.length) throw new TypeError('list requires at least one child');
        return { id: need(id, 'list'), component: 'List', children: strs(children), direction: pick(direction, VALID.listDir, 'vertical'), align: pick(align, VALID.align, 'stretch') };
    }
    static card(id, child) {
        if (!child) throw new TypeError('card requires a child id');
        return { id: need(id, 'card'), component: 'Card', child: String(child) };
    }
    static tabs(id, tabs = []) {
        if (!tabs.length) throw new TypeError('tabs requires at least one tab');
        return { id: need(id, 'tabs'), component: 'Tabs', tabs: tabs.map((t, i) => ({ title: String(t.title ?? t.label ?? `Tab ${i + 1}`), child: String(t.child) })) };
    }
    static modal(id, trigger, content) {
        if (!trigger) throw new TypeError('modal requires a trigger id');
        if (!content) throw new TypeError('modal requires a content id');
        return { id: need(id, 'modal'), component: 'Modal', trigger: String(trigger), content: String(content) };
    }
    static divider(id, { axis = 'horizontal' } = {}) {
        return { id: need(id, 'divider'), component: 'Divider', axis: pick(axis, VALID.divAxis, 'horizontal') };
    }
    static button(id, child, action, { variant = 'default' } = {}) {
        if (!child) throw new TypeError('button requires a child id');
        if (!action) throw new TypeError('button requires an action');
        return { id: need(id, 'button'), component: 'Button', child: String(child), action, variant: pick(variant, VALID.btnVariant, 'default') };
    }
    static textField(id, label, { value = '', variant = 'shortText', validationRegexp = '' } = {}) {
        if (!label) throw new TypeError('textField requires a label');
        return { id: need(id, 'textField'), component: 'TextField', label: String(label), value: String(value), variant: pick(variant, VALID.tfVariant, 'shortText'), ...(validationRegexp ? { validationRegexp: String(validationRegexp) } : {}) };
    }
    static checkBox(id, label, value = false) {
        if (!label) throw new TypeError('checkBox requires a label');
        return { id: need(id, 'checkBox'), component: 'CheckBox', label: String(label), value: Boolean(value) };
    }
    static choicePicker(id, options = [], value = [], { label = '', variant = 'mutuallyExclusive', displayStyle = 'checkbox', filterable = false } = {}) {
        if (!options.length) throw new TypeError('choicePicker requires at least one option');
        return {
            id: need(id, 'choicePicker'), component: 'ChoicePicker',
            options: options.map((o) => (typeof o === 'string' ? { label: o, value: o } : { label: String(o.label), value: String(o.value) })),
            value: (Array.isArray(value) ? value : [value]).map(String),
            ...(label ? { label: String(label) } : {}),
            variant: pick(variant, VALID.cpVariant, 'mutuallyExclusive'),
            displayStyle: pick(displayStyle, VALID.cpDisplay, 'checkbox'),
            filterable: Boolean(filterable)
        };
    }
    static slider(id, value, max, { label = '', min = 0 } = {}) {
        if (max == null) throw new TypeError('slider requires a max');
        return { id: need(id, 'slider'), component: 'Slider', value: Number(value), max: Number(max), min: Number(min), ...(label ? { label: String(label) } : {}) };
    }
    static dateTimeInput(id, value = '', { label = '', enableDate = false, enableTime = false, min = '', max = '' } = {}) {
        return {
            id: need(id, 'dateTimeInput'), component: 'DateTimeInput', value: String(value),
            enableDate: Boolean(enableDate), enableTime: Boolean(enableTime),
            ...(label ? { label: String(label) } : {}), ...(min ? { min: String(min) } : {}), ...(max ? { max: String(max) } : {})
        };
    }
    /** Serialises components into the surface payload carried by the bloksWidget. */
    static surface(components, { surfaceId, catalogId = A2UI.CATALOG, version = A2UI.VERSION } = {}) {
        const id = surfaceId ?? `a2ui-${crypto.randomUUID()}`;
        return Buffer.from(JSON.stringify({ version, createSurface: { surfaceId: id, catalogId, sendDataModel: false, components } }), 'utf8');
    }

    #client; #data = {};
    #components = []; #buttons = []; #surfaceId = `a2ui-${crypto.randomUUID()}`; #fallback = ''; #imageMessage = null;

    constructor(client) {
        if (!client) throw new Error('Socket client is required');
        this.#client = client;
    }
    from(data = {}, opts = {}) {
        this.#data = { ...(data || {}), ...Object.fromEntries(Object.entries(opts).filter(([, v]) => v != null)) };
        return this;
    }

    addComponent(obj) {
        if (!obj?.id) throw new TypeError('addComponent requires an object with an id');
        this.#components.push(obj);
        return this;
    }
    addComponents(arr) {
        if (!Array.isArray(arr)) throw new TypeError('addComponents requires an array');
        for (const c of arr) this.addComponent(c);
        return this;
    }
    addText(id, text, o = {}) { return this.addComponent(A2UI.text(id, text, o)); }
    addImage(id, input, o = {}) { return this.addComponent(A2UI.image(id, input, o)); }
    addIcon(id, name) { return this.addComponent(A2UI.icon(id, name)); }
    addVideo(id, url) { return this.addComponent(A2UI.video(id, url)); }
    addAudio(id, url, o = {}) { return this.addComponent(A2UI.audio(id, url, o)); }
    addColumn(id, children = [], o = {}) { return this.addComponent(A2UI.column(id, children, o)); }
    addRow(id, children = [], o = {}) { return this.addComponent(A2UI.row(id, children, o)); }
    addList(id, children = [], o = {}) { return this.addComponent(A2UI.list(id, children, o)); }
    addCard(id, child) { return this.addComponent(A2UI.card(id, child)); }
    addTabs(id, tabs = []) { return this.addComponent(A2UI.tabs(id, tabs)); }
    addModal(id, trigger, content) { return this.addComponent(A2UI.modal(id, trigger, content)); }
    addDivider(id, o = {}) { return this.addComponent(A2UI.divider(id, o)); }
    addButtonComponent(id, child, action, o = {}) { return this.addComponent(A2UI.button(id, child, action, o)); }
    addTextField(id, label, o = {}) { return this.addComponent(A2UI.textField(id, label, o)); }
    addCheckBox(id, label, value = false) { return this.addComponent(A2UI.checkBox(id, label, value)); }
    addChoicePicker(id, options, value, o = {}) { return this.addComponent(A2UI.choicePicker(id, options, value, o)); }
    addSlider(id, value, max, o = {}) { return this.addComponent(A2UI.slider(id, value, max, o)); }
    addDateTimeInput(id, value, o = {}) { return this.addComponent(A2UI.dateTimeInput(id, value, o)); }

    /** Adds a native flow button below the surface: a name plus params, or a ready { name, buttonParamsJson } object. */
    addButton(nameOrButton, params = {}) {
        if (!nameOrButton) throw new TypeError('addButton requires a name or button object');
        if (typeof nameOrButton === 'object') this.#buttons.push(nameOrButton);
        else this.#buttons.push({ name: nameOrButton, buttonParamsJson: typeof params === 'string' ? params : JSON.stringify(params) });
        return this;
    }
    setFallback(text) { this.#fallback = String(text); return this; }
    setSurfaceId(id) { this.#surfaceId = String(id); return this; }
    setImage(input) {
        if (!input) throw new TypeError('setImage requires a url, buffer, or file path');
        this.#imageMessage = input;
        return this;
    }

    // http(s) URLs pass through, anything else is uploaded to WhatsApp media and its url is used
    async #imageUrl(input) {
        if (isHttp(input)) return input;
        if (isHttp(input?.url)) return input.url;
        const prepared = await prepareWAMessageMedia({ image: input }, { upload: this.#client.waUploadToServer });
        const url = prepared.imageMessage?.url;
        if (!url) throw new TypeError('Could not resolve image to a url');
        return url;
    }
    async #resolveComponents() {
        return Promise.all(this.#components.map(async (c) => {
            if (c.component !== 'Image' || !c._raw) return c;
            const { _raw, ...rest } = c;
            try { return { ...rest, url: await this.#imageUrl(_raw) }; } catch { return { ...rest, url: '' }; }
        }));
    }
    async #buildHeader() {
        const input = this.#imageMessage;
        if (!input) return { hasMediaAttachment: false };
        if (Buffer.isBuffer(input) || input?.image) {
            const p = await prepareWAMessageMedia({ image: input?.image ?? input }, { upload: this.#client.waUploadToServer });
            return { ...p, hasMediaAttachment: true };
        }
        const url = input?.url ?? (typeof input === 'string' ? input : null);
        return url ? { imageMessage: { url }, hasMediaAttachment: true } : { hasMediaAttachment: false };
    }
    async #headerFrom(d) {
        if (d.imageMessage) return { imageMessage: d.imageMessage, hasMediaAttachment: true };
        if (d.image) return { imageMessage: { url: await this.#imageUrl(d.image) }, hasMediaAttachment: true };
        return { hasMediaAttachment: false };
    }

    async #relay(jid, content) {
        const msg = await generateWAMessageFromContent(jid, content, { userJid: this.#client.user?.id, waUploadToServer: this.#client.waUploadToServer });
        const bizNode = getBizBinaryNode(msg.message);
        await this.#client.relayMessage(jid, msg.message, { messageId: msg.key.id, additionalNodes: bizNode ? [bizNode] : [] });
        return msg;
    }

    #commandMenuComponents(d) {
        const rows = (d.rows ?? []).map((r, i) => ({
            title: String(r?.[0] ?? r?.title ?? `Command ${i + 1}`),
            description: String(r?.[1] ?? r?.description ?? ''),
            id: String(r?.[2] ?? r?.id ?? r?.[0] ?? `command_${i + 1}`)
        }));
        const buttons = (d.buttons ?? []).map((b, i) => ({ label: String(b?.text ?? b?.label ?? `Button ${i + 1}`), url: String(b?.url ?? '') }));
        const components = [
            { id: 'root', component: 'Column', align: 'center', children: ['title', 'divider', 'tableCard', 'footer', ...(buttons.length ? ['buttonRow'] : [])] },
            { id: 'title', component: 'Text', text: String(d.title ?? 'Menu'), variant: 'h2' },
            { id: 'divider', component: 'Divider' },
            { id: 'tableCard', component: 'Card', child: 'tableColumn' },
            { id: 'tableColumn', component: 'Column', children: ['headerRow', ...rows.flatMap((_, i) => [`divider_${i}`, `row_${i}`])] },
            { id: 'headerRow', component: 'Row', children: ['headerCommand', 'headerFunction'] },
            { id: 'headerCommand', component: 'Text', text: 'Command', variant: 'h5' },
            { id: 'headerFunction', component: 'Text', text: 'Function', variant: 'h5' },
            ...rows.flatMap((r, i) => [
                { id: `divider_${i}`, component: 'Divider' },
                { id: `row_${i}`, component: 'Row', children: [`command_${i}`, `description_${i}`] },
                { id: `command_${i}`, component: 'Text', text: r.title },
                { id: `description_${i}`, component: 'Text', text: r.description }
            ]),
            { id: 'footer', component: 'Text', text: String(d.footer ?? 'Powered by Baileys'), variant: 'caption' }
        ];
        if (buttons.length) {
            components.push({ id: 'buttonRow', component: 'Row', justify: 'spaceEvenly', children: buttons.flatMap((_, i) => [`buttonLabel_${i}`, `button_${i}`]) });
            buttons.forEach((b, i) => {
                components.push({ id: `buttonLabel_${i}`, component: 'Text', text: b.label });
                components.push({ id: `button_${i}`, component: 'Button', child: `buttonLabel_${i}`, variant: 'primary', action: { call: 'openUrl', args: { url: b.url } } });
            });
        }
        return { components, rows, buttons };
    }

    async send(jid, opts = {}) {
        const d = this.#data;
        if (d.components?.length) {
            this.addComponents(d.components);
            for (const b of d.buttons ?? []) this.#buttons.push(b);
        }
        if (this.#components.length) {
            if (!this.#components.some((c) => c.id === 'root')) throw new Error('A2UI components must include one with id "root"');
            const [components, header] = await Promise.all([this.#resolveComponents(), this.#buildHeader()]);
            const buttons = [...this.#buttons, ...(opts.buttons ?? [])];
            return this.#relay(jid, {
                interactiveMessage: {
                    header,
                    body: { text: d.body ?? d.text ?? '​' },
                    bloksWidget: { uuid: this.#surfaceId, type: 'im_a2ui', data: A2UI.surface(components, { surfaceId: this.#surfaceId }), fallback: this.#fallback },
                    ...(buttons.length ? { nativeFlowMessage: { messageParamsJson: JSON.stringify(opts.nativeFlowParams ?? {}), buttons, messageVersion: 1 } } : {})
                }
            });
        }
        if (d.__commandMenu) {
            const { components, rows, buttons } = this.#commandMenuComponents(d);
            const surfaceId = `a2ui-${crypto.randomUUID()}`;
            return this.#relay(jid, {
                interactiveMessage: {
                    header: await this.#headerFrom(d),
                    body: { text: d.body ?? d.text ?? '​' },
                    bloksWidget: { uuid: surfaceId, type: 'im_a2ui', data: A2UI.surface(components, { surfaceId }), fallback: String(d.fallback ?? d.title ?? '') },
                    nativeFlowMessage: {
                        messageParamsJson: JSON.stringify({ limited_time_offer: { text: String(d.title ?? ''), url: buttons[0]?.url ?? '', copy_code: String(d.title ?? ''), expiration_time: Date.now() * 1000 } }),
                        buttons: [{ name: 'single_select', buttonParamsJson: JSON.stringify({ title: String(d.title ?? ''), sections: [{ title: 'Available Commands', rows }] }) }],
                        messageVersion: 1
                    }
                }
            });
        }
        // raw form: { bloksWidget: { uuid, type, data, fallback }, nativeFlowMessage, body, image }
        const { imageMessage, image, bloksWidget = {}, nativeFlowMessage, fallback = '', __commandMenu, ...rest } = d;
        const widgetData = bloksWidget.data;
        return this.#relay(jid, {
            interactiveMessage: {
                ...rest,
                header: await this.#headerFrom({ imageMessage, image }),
                body: { text: d.body ?? d.text ?? '​' },
                bloksWidget: {
                    uuid: bloksWidget.uuid ?? crypto.randomUUID(),
                    type: bloksWidget.type ?? 'im_a2ui',
                    data: Buffer.isBuffer(widgetData) ? widgetData : Buffer.from(typeof widgetData === 'string' ? widgetData : JSON.stringify(widgetData ?? {}), 'utf8'),
                    ...(bloksWidget.fallback || fallback ? { fallback: String(bloksWidget.fallback ?? fallback) } : {})
                },
                ...(nativeFlowMessage ? { nativeFlowMessage: { ...nativeFlowMessage, messageVersion: nativeFlowMessage.messageVersion ?? 1 } } : {})
            }
        });
    }
}

/** Socket shorthands: sendA2UI, sendA2UIMessage and sendA2UICommandMenu. */
export const buildA2UIShorthands = (sock) => ({
    sendA2UI: (jid, components, opts = {}) => new A2UI(sock).addComponents(components).send(jid, opts),
    sendA2UIMessage: (jid, data, opts = {}) => new A2UI(sock).from(data, opts).send(jid, opts),
    sendA2UICommandMenu: (jid, data, opts = {}) => new A2UI(sock).from(data, { __commandMenu: true, ...opts }).send(jid, opts)
});
