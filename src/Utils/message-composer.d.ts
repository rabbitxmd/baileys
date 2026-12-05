/* RabbitXmd Baileys maintained distribution. Upstream notices and license are preserved in LICENSE and NOTICE.md. */
type Composed = { message: any; messageId: string };
export declare const generateTableContent: (title: string, headers: string[], rows: any[][], quoted?: any, options?: any) => Composed;
export declare const generateListContent: (title: string, items: any[], quoted?: any, options?: any) => Composed;
export declare const generateCodeBlockContent: (code: string, quoted?: any, options?: { title?: string; footer?: string; language?: string; botJid?: string }) => Composed;
export declare const generateLatexContent: (quoted?: any, options?: any) => Composed;
export declare const captureUnifiedResponse: (msg: any) => { unifiedResponse: any; submessages: any[]; contextInfo: any } | null;
export declare const generateUnifiedResponseContent: (quoted: any, captured: any) => Composed;
export declare const generateRichMessageContent: (submessages: any[], quoted?: any, options?: any) => Composed;
