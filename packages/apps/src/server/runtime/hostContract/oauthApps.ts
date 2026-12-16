import type { hostContract } from '@rocket.chat/apps/protocol/dist/contracts/hostContract';
import type { Handlers } from '@rocket.chat/apps/protocol/dist/rpc/server';

import type { HostContext } from './context';
import { withOwnAppId } from './ownAppId';

export const oauthAppsHandlers: Handlers<(typeof hostContract)['oauthApps'], HostContext> = {
	create: ({ ctx, input }) => ctx.bridges.getOAuthAppsBridge().doCreate(input.oAuthApp, ctx.appId),
	getById: ({ ctx, input }) => ctx.bridges.getOAuthAppsBridge().doGetByid(input.id, ctx.appId),
	getByName: ({ ctx, input }) => ctx.bridges.getOAuthAppsBridge().doGetByName(input.name, ctx.appId),
	update: ({ ctx, input }) => ctx.bridges.getOAuthAppsBridge().doUpdate(withOwnAppId(input.oAuthApp, ctx.appId), input.id, ctx.appId),
	delete: ({ ctx, input }) => ctx.bridges.getOAuthAppsBridge().doDelete(input.id, ctx.appId),
};
