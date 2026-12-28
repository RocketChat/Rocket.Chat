import type { Agenda } from '@rocket.chat/agenda';

/**
 * Registers the handler of a scheduler's jobs, so jobs saved before a restart still run.
 * Jobs saved under one name per room are registered too, as they may still be pending.
 */
export const defineScheduledJobs = async (scheduler: Agenda, name: string, handler: Parameters<Agenda['define']>[1]): Promise<void> => {
	const pendingJobs = await scheduler.jobs({ nextRunAt: { $ne: null } });

	new Set([name, ...pendingJobs.map((job) => job.attrs.name)]).forEach((jobName) => scheduler.define(jobName, handler));
};
