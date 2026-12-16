import type { hostContract } from '@rocket.chat/apps/protocol/dist/contracts/hostContract';
import type { Handlers } from '@rocket.chat/apps/protocol/dist/rpc/server';

import type { HostContext } from './context';

export const moderationHandlers: Handlers<(typeof hostContract)['moderation'], HostContext> = {
	report: ({ ctx, input }) =>
		ctx.bridges.getModerationBridge().doReport(input.messageId, input.description, input.userId, input.targetAppId),
	dismissReportsByMessageId: ({ ctx, input }) =>
		ctx.bridges.getModerationBridge().doDismissReportsByMessageId(input.messageId, input.reason, input.action, input.targetAppId),
	dismissReportsByUserId: ({ ctx, input }) =>
		ctx.bridges.getModerationBridge().doDismissReportsByUserId(input.userId, input.reason, input.action, input.targetAppId),
};
