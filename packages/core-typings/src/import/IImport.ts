import * as z from 'zod';

import { IRocketChatRecordSchema } from '../IRocketChatRecord.js';
import { TimestampSchema } from '../utils.js';
import { ProgressStepSchema } from './IImportProgress.js';

export const IImportSchema = IRocketChatRecordSchema.extend({
	type: z.string(),
	importerKey: z.string(),
	ts: TimestampSchema,
	status: ProgressStepSchema,
	valid: z.boolean(),
	user: z.string(),
	contentType: z.string().optional(),
	file: z.string().optional(),
	count: z
		.object({
			total: z.number().optional(),
			completed: z.number().optional(),
			error: z.number().optional(),
			users: z.number().optional(),
			messages: z.number().optional(),
			channels: z.number().optional(),
			contacts: z.number().optional(),
		})
		.optional(),
});

export type IImport = z.infer<typeof IImportSchema>;
