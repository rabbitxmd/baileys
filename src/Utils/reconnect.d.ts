/* RabbitXmd Baileys maintained distribution. Upstream notices and license are preserved in LICENSE and NOTICE.md. */
import type { ReconnectContext } from '../Types/index.js';
/**
 * The reconnect policy sockets created with `autoConnect: false` use by default.
 * Returns the delay in ms before reconnecting, or `false` to stay disconnected.
 */
export declare const defaultReconnectPolicy: ({ statusCode, initiatedBy, attempt, isLoggedIn }: ReconnectContext) => number | false;
