import type { hostContract } from '@rocket.chat/apps/protocol/dist/contracts/hostContract';
import type { Handlers } from '@rocket.chat/apps/protocol/dist/rpc/server';

import type { HostContext } from './context';

export const httpHandlers: Handlers<(typeof hostContract)['http'], HostContext> = {
	call: ({ ctx, input }) => ctx.bridges.getHttpBridge().doCall({ ...input.info, appId: ctx.appId }),
};
