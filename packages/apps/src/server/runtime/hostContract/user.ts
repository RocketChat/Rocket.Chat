import type { hostContract } from '@rocket.chat/apps/protocol/dist/contracts/hostContract';
import type { Handlers } from '@rocket.chat/apps/protocol/dist/rpc/server';

import type { HostContext } from './context';

/** The descriptor of a new user: an app id that it carries is the one of the caller. */
const withCallerAppId = <T extends { appId?: string | null }>(data: T, appId: string): T =>
	data.appId === undefined || data.appId === null ? data : { ...data, appId };

export const userHandlers: Handlers<(typeof hostContract)['user'], HostContext> = {
	getById: ({ ctx, input }) => ctx.bridges.getUserBridge().doGetById(input.id, ctx.appId),
	getByUsername: ({ ctx, input }) => ctx.bridges.getUserBridge().doGetByUsername(input.username, ctx.appId),
	getBySipExtension: ({ ctx, input }) => ctx.bridges.getUserBridge().doGetBySipExtension(input.extension, ctx.appId),
	getAppUser: ({ ctx }) => ctx.bridges.getUserBridge().doGetAppUser(ctx.appId),
	create: ({ ctx, input }) => ctx.bridges.getUserBridge().doCreate(withCallerAppId(input.data, ctx.appId), ctx.appId, input.options),
	update: ({ ctx, input }) => ctx.bridges.getUserBridge().doUpdate(input.user, input.updates, ctx.appId),
	getUserUnreadMessageCount: ({ ctx, input }) => ctx.bridges.getUserBridge().doGetUserUnreadMessageCount(input.uid, ctx.appId),
	getUserRoomIds: ({ ctx, input }) => ctx.bridges.getUserBridge().doGetUserRoomIds(input.userId, ctx.appId),
	deleteUsersCreatedByApp: ({ ctx, input }) => ctx.bridges.getUserBridge().doDeleteUsersCreatedByApp(input.targetAppId, input.type),
	deactivate: ({ ctx, input }) => ctx.bridges.getUserBridge().doDeactivate(input.userId, input.confirmRelinquish, ctx.appId),
	setActiveState: ({ ctx, input }) => ctx.bridges.getUserBridge().doSetActiveState(input.userId, input.state, ctx.appId),
	endActiveState: ({ ctx, input }) => ctx.bridges.getUserBridge().doEndActiveState(input.userId, ctx.appId, input.statusId),
};
