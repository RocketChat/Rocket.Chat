import type { hostContract } from '@rocket.chat/apps/protocol/dist/contracts/hostContract';
import type { Handlers } from '@rocket.chat/apps/protocol/dist/rpc/server';

import type { HostContext } from './context';

/** Make a job id name a processor of the app of the connection, which the suffix of the id names. */
const ownJobId = (id: string, appId: string): string => (id.endsWith(`_${appId}`) ? id : `${id}_${appId}`);

export const schedulerHandlers: Handlers<(typeof hostContract)['scheduler'], HostContext> = {
	scheduleOnce: ({ ctx, input }) =>
		ctx.bridges.getSchedulerBridge().doScheduleOnce({ ...input.job, id: ownJobId(input.job.id, ctx.appId) }, ctx.appId),
	scheduleRecurring: ({ ctx, input }) =>
		ctx.bridges.getSchedulerBridge().doScheduleRecurring({ ...input.job, id: ownJobId(input.job.id, ctx.appId) }, ctx.appId),
	cancelJob: ({ ctx, input }) => ctx.bridges.getSchedulerBridge().doCancelJob(ownJobId(input.jobId, ctx.appId), ctx.appId),
	cancelAllJobs: ({ ctx }) => ctx.bridges.getSchedulerBridge().doCancelAllJobs(ctx.appId),
};
