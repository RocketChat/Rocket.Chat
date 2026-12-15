import type { hostContract } from '@rocket.chat/apps/protocol/dist/contracts/hostContract';
import type { Handlers } from '@rocket.chat/apps/protocol/dist/rpc/server';

import type { HostContext } from './context';

/** The external id without an app id: the stored entry carries the app id of the caller only. */
const withoutAppId = <T extends object>(externalId: T): Omit<T, 'appId'> => {
	const { appId: _appId, ...rest } = externalId as T & { appId?: unknown };
	return rest;
};

export const livechatHandlers: Handlers<(typeof hostContract)['livechat'], HostContext> = {
	isOnline: ({ ctx, input }) => ctx.bridges.getLivechatBridge().doIsOnline(input.departmentId, ctx.appId),
	isOnlineAsync: ({ ctx, input }) => ctx.bridges.getLivechatBridge().doIsOnlineAsync(input.departmentId, ctx.appId),
	createMessage: ({ ctx, input }) => ctx.bridges.getLivechatBridge().doCreateMessage(input.message, ctx.appId),
	createVisitor: ({ ctx, input }) => ctx.bridges.getLivechatBridge().doCreateVisitor(input.visitor, ctx.appId),
	createAndReturnVisitor: ({ ctx, input }) => ctx.bridges.getLivechatBridge().doCreateAndReturnVisitor(input.visitor, ctx.appId),
	findVisitors: ({ ctx, input }) => ctx.bridges.getLivechatBridge().doFindVisitors(input.query, ctx.appId),
	findVisitorById: ({ ctx, input }) => ctx.bridges.getLivechatBridge().doFindVisitorById(input.id, ctx.appId),
	findVisitorByEmail: ({ ctx, input }) => ctx.bridges.getLivechatBridge().doFindVisitorByEmail(input.email, ctx.appId),
	findVisitorByToken: ({ ctx, input }) => ctx.bridges.getLivechatBridge().doFindVisitorByToken(input.token, ctx.appId),
	findVisitorByPhoneNumber: ({ ctx, input }) => ctx.bridges.getLivechatBridge().doFindVisitorByPhoneNumber(input.phoneNumber, ctx.appId),
	resolveVisitor: ({ ctx, input }) =>
		ctx.bridges.getLivechatBridge().doResolveVisitor(withoutAppId(input.externalId), input.contactData, ctx.appId),
	transferVisitor: ({ ctx, input }) => ctx.bridges.getLivechatBridge().doTransferVisitor(input.visitor, input.transferData, ctx.appId),
	updateVisitorExternalId: ({ ctx, input }) =>
		ctx.bridges.getLivechatBridge().doUpdateVisitorExternalId(input.visitorId, withoutAppId(input.externalId), ctx.appId),
	createRoom: ({ ctx, input }) => ctx.bridges.getLivechatBridge().doCreateRoom(input.visitor, input.agent, ctx.appId, input.extraParams),
	closeRoom: ({ ctx, input }) => ctx.bridges.getLivechatBridge().doCloseRoom(input.room, input.comment, input.closer, ctx.appId),
	countOpenRoomsByAgentId: ({ ctx, input }) => ctx.bridges.getLivechatBridge().doCountOpenRoomsByAgentId(input.agentId, ctx.appId),
	findOpenRoomsByAgentId: ({ ctx, input }) => ctx.bridges.getLivechatBridge().doFindOpenRoomsByAgentId(input.agentId, ctx.appId),
	findRooms: ({ ctx, input }) => ctx.bridges.getLivechatBridge().doFindRooms(input.visitor, input.departmentId, ctx.appId),
	findDepartmentByIdOrName: ({ ctx, input }) => ctx.bridges.getLivechatBridge().doFindDepartmentByIdOrName(input.value, ctx.appId),
	findDepartmentsEnabledWithAgents: ({ ctx }) => ctx.bridges.getLivechatBridge().doFindDepartmentsEnabledWithAgents(ctx.appId),
	fetchLivechatRoomMessages: ({ ctx, input }) => ctx.bridges.getLivechatBridge().do_fetchLivechatRoomMessages(ctx.appId, input.roomId),
	setCustomFields: ({ ctx, input }) => ctx.bridges.getLivechatBridge().doSetCustomFields(input.data, ctx.appId),
};
