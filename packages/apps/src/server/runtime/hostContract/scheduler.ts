import type { hostContract } from '@rocket.chat/apps/protocol/dist/contracts/hostContract';
import type { Handlers } from '@rocket.chat/apps/protocol/dist/rpc/server';

import type { HostContext } from './context';

export const schedulerHandlers: Handlers<(typeof hostContract)['scheduler'], HostContext> = {
	scheduleOnce: ({ ctx, input }) => ctx.bridges.getSchedulerBridge().doScheduleOnce(input.job, ctx.appId),
	scheduleRecurring: ({ ctx, input }) => ctx.bridges.getSchedulerBridge().doScheduleRecurring(input.job, ctx.appId),
	cancelJob: ({ ctx, input }) => ctx.bridges.getSchedulerBridge().doCancelJob(input.jobId, ctx.appId),
	cancelAllJobs: ({ ctx }) => ctx.bridges.getSchedulerBridge().doCancelAllJobs(ctx.appId),
};
