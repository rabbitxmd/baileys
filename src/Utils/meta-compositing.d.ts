/* RabbitXmd Baileys maintained distribution. Upstream notices and license are preserved in LICENSE and NOTICE.md. */
export declare const PlanningStepStatus: { IN_PROGRESS: 0; DONE: 1; FAILED: 2 };
export type PlanningStep = { title: string; body?: string; status?: number; isReasoning?: boolean; isEnhancedSearch?: boolean };
export declare const buildProgressIndicator: (description?: string, steps?: PlanningStep[], estimatedMs?: number) => any;
export declare const buildCompositingPlaceholder: (options?: { description?: string; steps?: PlanningStep[]; estimatedMs?: number; placeholderText?: string; verificationMetadata?: any }) => any;
export declare const buildPlainPlaceholder: (description?: string, steps?: PlanningStep[], placeholderText?: string) => { text: string };
export declare const metaTyping: (sock: any, jid: string, options?: any) => Promise<any>;
export declare const sendMetaComposited: (sock: any, jid: string, content: any, options?: any) => Promise<any>;
export declare const buildSteps: (titles: string[], status?: number) => PlanningStep[];
