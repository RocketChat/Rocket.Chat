import type { hostContract } from '@rocket.chat/apps/protocol/dist/contracts/hostContract';
import type { Handlers } from '@rocket.chat/apps/protocol/dist/rpc/server';

import type { HostContext } from './context';

export const persistenceHandlers: Handlers<(typeof hostContract)['persistence'], HostContext> = {
	create: ({ ctx, input }) => ctx.bridges.getPersistenceBridge().doCreate(input.data, ctx.appId),
	createWithAssociations: ({ ctx, input }) =>
		ctx.bridges.getPersistenceBridge().doCreateWithAssociations(input.data, input.associations, ctx.appId),
	readById: ({ ctx, input }) => ctx.bridges.getPersistenceBridge().doReadById(input.id, ctx.appId),
	readByAssociations: ({ ctx, input }) => ctx.bridges.getPersistenceBridge().doReadByAssociations(input.associations, ctx.appId),
	remove: ({ ctx, input }) => ctx.bridges.getPersistenceBridge().doRemove(input.id, ctx.appId),
	removeByAssociations: ({ ctx, input }) => ctx.bridges.getPersistenceBridge().doRemoveByAssociations(input.associations, ctx.appId),
	update: ({ ctx, input }) => ctx.bridges.getPersistenceBridge().doUpdate(input.id, input.data, input.upsert, ctx.appId),
	updateByAssociations: ({ ctx, input }) =>
		ctx.bridges.getPersistenceBridge().doUpdateByAssociations(input.associations, input.data, input.upsert, ctx.appId),
};
