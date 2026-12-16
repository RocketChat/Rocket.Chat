import type { hostContract } from '@rocket.chat/apps/protocol/dist/contracts/hostContract';
import type { Handlers } from '@rocket.chat/apps/protocol/dist/rpc/server';

import type { HostContext } from './context';

export const callHistoryHandlers: Handlers<(typeof hostContract)['callHistory'], HostContext> = {
	getById: ({ ctx, input }) => ctx.bridges.getCallHistoryBridge().doGetById(input.id, input.uid, ctx.appId),
	getByCallId: ({ ctx, input }) => ctx.bridges.getCallHistoryBridge().doGetByCallId(input.callId, input.uid, ctx.appId),
	search: ({ ctx, input }) => ctx.bridges.getCallHistoryBridge().doSearch(input.uid, input.filters, input.pagination, ctx.appId),
};
