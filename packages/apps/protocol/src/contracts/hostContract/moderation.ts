import { z } from 'zod';

import { request, type } from '../../rpc/contract';

/** The moderation calls of an app. Each names the app it acts for as targetAppId. */
export const moderation = {
	report: request({
		input: z.strictObject({ messageId: z.string(), description: z.string(), userId: z.string(), targetAppId: z.string() }),
		output: type<void>(),
	}),
	dismissReportsByMessageId: request({
		input: z.strictObject({ messageId: z.string(), reason: z.string(), action: z.string(), targetAppId: z.string() }),
		output: type<void>(),
	}),
	dismissReportsByUserId: request({
		input: z.strictObject({ userId: z.string(), reason: z.string(), action: z.string(), targetAppId: z.string() }),
		output: type<void>(),
	}),
};
