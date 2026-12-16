import type { hostContract } from '@rocket.chat/apps/protocol/dist/contracts/hostContract';
import type { Handlers } from '@rocket.chat/apps/protocol/dist/rpc/server';

import type { HostContext } from './context';

export const cloudWorkspaceHandlers: Handlers<(typeof hostContract)['cloudWorkspace'], HostContext> = {
	getWorkspaceToken: ({ ctx, input }) => ctx.bridges.getCloudWorkspaceBridge().doGetWorkspaceToken(input.scope, ctx.appId),
};
