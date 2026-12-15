import type { hostContract } from '@rocket.chat/apps/protocol/dist/contracts/hostContract';
import type { Handlers } from '@rocket.chat/apps/protocol/dist/rpc/server';

import type { HostContext } from './context';

export const roleHandlers: Handlers<(typeof hostContract)['role'], HostContext> = {
	getOneByIdOrName: ({ ctx, input }) => ctx.bridges.getRoleBridge().doGetOneByIdOrName(input.idOrName, ctx.appId),
	getCustomRoles: ({ ctx }) => ctx.bridges.getRoleBridge().doGetCustomRoles(ctx.appId),
};
