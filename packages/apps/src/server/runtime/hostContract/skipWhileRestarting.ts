import type { Middleware } from '@rocket.chat/apps/protocol/dist/rpc/server';

import type { HostContext } from './context';

/** Answer a registration with null while the subprocess restarts, so that its new start does not register a resource twice. */
export const skipWhileRestarting: Middleware<HostContext> = ({ ctx, next }) => (ctx.isRestarting() ? null : next());
