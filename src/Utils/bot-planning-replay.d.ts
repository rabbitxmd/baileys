/* RabbitXmd Baileys maintained distribution. Upstream notices and license are preserved in LICENSE and NOTICE.md. */
import type { PlanningStep } from './meta-compositing.js';
export declare const replayPlanning: (sock: any, jid: string, steps: PlanningStep[], finalContent: any, options?: { description?: string; placeholderText?: string; stepDelayMs?: number; finalPauseMs?: number; abortOnDisconnect?: boolean; sendOptions?: any }) => Promise<any>;
export declare const replayPlanningOnly: (sock: any, jid: string, steps: PlanningStep[], options?: any) => Promise<any>;
export declare const buildReasoningSteps: (titles: string[]) => PlanningStep[];
export declare const buildSearchSteps: (titles: string[]) => PlanningStep[];
export declare const mixedSteps: (defs: { title: string; body?: string; type?: 'reasoning' | 'search' }[]) => PlanningStep[];
