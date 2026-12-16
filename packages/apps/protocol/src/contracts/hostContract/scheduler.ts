import type { IOnetimeSchedule, IRecurringSchedule } from '@rocket.chat/apps-engine/definition/scheduler';
import { z } from 'zod';

import { request, shaped, type } from '../../rpc/contract';

const onetimeJob = shaped<IOnetimeSchedule>()({ id: z.string(), when: z.union([z.string(), z.date()]) });

const recurringJob = shaped<IRecurringSchedule>()({ id: z.string(), interval: z.union([z.string(), z.number()]) });

/** The jobs that an app schedules for the processors it registered. */
export const scheduler = {
	scheduleOnce: request({
		input: z.strictObject({ job: onetimeJob }),
		output: type<void | string>(),
	}),
	scheduleRecurring: request({
		input: z.strictObject({ job: recurringJob }),
		output: type<void | string>(),
	}),
	cancelJob: request({
		input: z.strictObject({ jobId: z.string() }),
		output: type<void>(),
	}),
	cancelAllJobs: request({
		input: z.strictObject({}),
		output: type<void>(),
	}),
};
