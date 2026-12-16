import type { hostContract } from '@rocket.chat/apps/protocol/dist/contracts/hostContract';
import type { Handlers } from '@rocket.chat/apps/protocol/dist/rpc/server';

import type { HostContext } from './context';

export const roomHandlers: Handlers<(typeof hostContract)['room'], HostContext> = {
	create: ({ ctx, input }) => ctx.bridges.getRoomBridge().doCreate(input.room, input.members, ctx.appId),
	getById: ({ ctx, input }) => ctx.bridges.getRoomBridge().doGetById(input.roomId, ctx.appId),
	getByName: ({ ctx, input }) => ctx.bridges.getRoomBridge().doGetByName(input.roomName, ctx.appId),
	getCreatorById: ({ ctx, input }) => ctx.bridges.getRoomBridge().doGetCreatorById(input.roomId, ctx.appId),
	getCreatorByName: ({ ctx, input }) => ctx.bridges.getRoomBridge().doGetCreatorByName(input.roomName, ctx.appId),
	getDirectByUsernames: ({ ctx, input }) => ctx.bridges.getRoomBridge().doGetDirectByUsernames(input.usernames, ctx.appId),
	getMembers: ({ ctx, input }) => ctx.bridges.getRoomBridge().doGetMembers(input.roomId, ctx.appId),
	getAllRooms: ({ ctx, input }) => ctx.bridges.getRoomBridge().doGetAllRooms(input.filters, input.options, ctx.appId),
	update: ({ ctx, input }) => ctx.bridges.getRoomBridge().doUpdate(input.room, input.members, ctx.appId),
	createDiscussion: ({ ctx, input }) =>
		ctx.bridges.getRoomBridge().doCreateDiscussion(input.room, input.parentMessage, input.reply, input.members, ctx.appId),
	delete: ({ ctx, input }) => ctx.bridges.getRoomBridge().doDelete(input.room, ctx.appId),
	getModerators: ({ ctx, input }) => ctx.bridges.getRoomBridge().doGetModerators(input.roomId, ctx.appId),
	getOwners: ({ ctx, input }) => ctx.bridges.getRoomBridge().doGetOwners(input.roomId, ctx.appId),
	getLeaders: ({ ctx, input }) => ctx.bridges.getRoomBridge().doGetLeaders(input.roomId, ctx.appId),
	getMessages: ({ ctx, input }) => ctx.bridges.getRoomBridge().doGetMessages(input.roomId, input.options, ctx.appId),
	removeUsers: ({ ctx, input }) => ctx.bridges.getRoomBridge().doRemoveUsers(input.roomId, input.usernames, ctx.appId),
	getUnreadByUser: ({ ctx, input }) => ctx.bridges.getRoomBridge().doGetUnreadByUser(input.roomId, input.uid, input.options, ctx.appId),
	getUserUnreadMessageCount: ({ ctx, input }) =>
		ctx.bridges.getRoomBridge().doGetUserUnreadMessageCount(input.roomId, input.uid, ctx.appId),
};
