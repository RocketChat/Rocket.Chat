import type { hostContract } from '@rocket.chat/apps/protocol/dist/contracts/hostContract';
import type { Handlers } from '@rocket.chat/apps/protocol/dist/rpc/server';

import type { HostContext } from './context';

export const videoConferenceHandlers: Handlers<(typeof hostContract)['videoConference'], HostContext> = {
	getById: ({ ctx, input }) => ctx.bridges.getVideoConferenceBridge().doGetById(input.callId, ctx.appId),
	create: ({ ctx, input }) => ctx.bridges.getVideoConferenceBridge().doCreate(input.call, ctx.appId),
	update: ({ ctx, input }) => ctx.bridges.getVideoConferenceBridge().doUpdate(input.call, ctx.appId),
};
