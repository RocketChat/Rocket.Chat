import type { hostContract } from '@rocket.chat/apps/protocol/dist/contracts/hostContract';
import type { Handlers } from '@rocket.chat/apps/protocol/dist/rpc/server';

import type { HostContext } from './context';

export const messageHandlers: Handlers<(typeof hostContract)['message'], HostContext> = {
	create: ({ ctx, input }) => ctx.bridges.getMessageBridge().doCreate(input.message, ctx.appId),
	update: ({ ctx, input }) => ctx.bridges.getMessageBridge().doUpdate(input.message, ctx.appId),
	notifyUser: ({ ctx, input }) => ctx.bridges.getMessageBridge().doNotifyUser(input.user, input.message, ctx.appId),
	notifyRoom: ({ ctx, input }) => ctx.bridges.getMessageBridge().doNotifyRoom(input.room, input.message, ctx.appId),
	typing: ({ ctx, input }) => ctx.bridges.getMessageBridge().doTyping(input.options, ctx.appId),
	getById: ({ ctx, input }) => ctx.bridges.getMessageBridge().doGetById(input.messageId, ctx.appId),
	delete: ({ ctx, input }) => ctx.bridges.getMessageBridge().doDelete(input.message, input.user, ctx.appId),
	addReaction: ({ ctx, input }) => ctx.bridges.getMessageBridge().doAddReaction(input.messageId, input.userId, input.reaction, ctx.appId),
	removeReaction: ({ ctx, input }) =>
		ctx.bridges.getMessageBridge().doRemoveReaction(input.messageId, input.userId, input.reaction, ctx.appId),
};
