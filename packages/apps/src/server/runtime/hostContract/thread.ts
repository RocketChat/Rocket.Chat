import type { hostContract } from '@rocket.chat/apps/protocol/dist/contracts/hostContract';
import type { Handlers } from '@rocket.chat/apps/protocol/dist/rpc/server';

import type { HostContext } from './context';

export const threadHandlers: Handlers<(typeof hostContract)['thread'], HostContext> = {
	getById: ({ ctx, input }) => ctx.bridges.getThreadBridge().doGetById(input.messageId, ctx.appId),
};
