import { A2UI } from './a2ui.js';
/* RabbitXmd Baileys maintained distribution. Upstream notices and license are preserved in LICENSE and NOTICE.md. */
export declare class Poll {
    constructor(client: any);
    name(n: string): this;
    options(list: string[]): this;
    addOption(o: string): this;
    multiSelect(max?: number): this;
    toAnnouncement(v?: boolean): this;
    send(jid: string, opts?: any): Promise<any>;
}
export declare class Album {
    constructor(client: any);
    image(src: string | { url: string } | Buffer, caption?: string): this;
    video(src: string | { url: string } | Buffer, caption?: string): this;
    add(items: any[]): this;
    setDelay(ms: number): this;
    send(jid: string, opts?: any): Promise<any>;
}
export declare class Event {
    constructor(client: any);
    from(data: any): this;
    setName(n: string): this;
    setDescription(d: string): this;
    setLocation(loc: any): this;
    setJoinLink(link: string): this;
    setStartTime(t: Date | string | number): this;
    setEndTime(t: Date | string | number): this;
    setCanceled(v?: boolean): this;
    send(jid: string, opts?: any): Promise<any>;
}
export declare class Payment {
    constructor(client: any);
    from(data: any): this;
    setAmount(a: number): this;
    setCurrency(c: string): this;
    setExpiry(t: number): this;
    setNote(n: string): this;
    setFrom(j: string): this;
    send(jid: string, opts?: any): Promise<any>;
}
export declare class Order {
    constructor(client: any);
    from(data: any): this;
    setOrderId(id: string): this;
    setTitle(t: string): this;
    setItemCount(n: number): this;
    setTotal(amount: number, currency?: string): this;
    setThumbnail(buf: Buffer): this;
    setSeller(jid: string): this;
    setToken(token: string): this;
    send(jid: string, opts?: any): Promise<any>;
}
export declare class Interactive {
    constructor(client: any);
    from(data: any): this;
    send(jid: string, opts?: any): Promise<any>;
}
export declare class StickerPack {
    constructor(client: any);
    from(data: any): this;
    setStickers(s: any[]): this;
    send(jid: string, opts?: any): Promise<any>;
}
export declare class VerticalAlbum {
    constructor(client: any);
    from(data: any): this;
    send(jid: string, opts?: any): Promise<any>;
}
export declare class GridImage {
    constructor(client: any);
    from(data: any): this;
    send(jid: string, opts?: any): Promise<any>;
}
export declare class VideoGrid {
    constructor(client: any);
    from(data: any): this;
    send(jid: string, opts?: any): Promise<any>;
}
export declare const ZERVO_BUILDERS: { Poll: typeof Poll; Album: typeof Album; Event: typeof Event; Payment: typeof Payment; Order: typeof Order; Interactive: typeof Interactive; StickerPack: typeof StickerPack; VerticalAlbum: typeof VerticalAlbum; GridImage: typeof GridImage; VideoGrid: typeof VideoGrid; A2UI: typeof A2UI };
export declare const buildZervoShorthands: (sock: any) => Record<string, (...args: any[]) => Promise<any>>;
