import * as z from 'zod';

import { IRocketChatRecordSchema } from './IRocketChatRecord.js';
import { TimestampSchema } from './utils.js';

export const IOAuthAppsSchema = IRocketChatRecordSchema.extend({
	name: z.string(),
	active: z.boolean(),
	clientId: z.string(),
	clientSecret: z.string().optional(),
	redirectUri: z.string(),
	_createdAt: TimestampSchema,
	_createdBy: z.object({
		_id: z.string(),
		username: z.string(),
	}),
	_updatedBy: z
		.object({
			_id: z.string(),
			username: z.string().optional(),
		})
		.nullable()
		.optional(),
	appId: z.string().optional(),
});

export type IOAuthApps = z.infer<typeof IOAuthAppsSchema>;
