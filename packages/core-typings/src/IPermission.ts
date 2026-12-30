import * as z from 'zod';

import { IRocketChatRecordSchema } from './IRocketChatRecord.js';

export const IPermissionSchema = IRocketChatRecordSchema.extend({
	roles: z.array(z.string()),
	// TODO: migrate settings with group and section with null to undefined
	group: z.string().nullable().optional(),
	section: z.string().nullable().optional(),
	groupPermissionId: z.string().optional(),
	level: z.literal('settings').optional(),
	sectionPermissionId: z.string().optional(),
	settingId: z.string().optional(),
	sorter: z.number().optional(),
});

export type IPermission = z.infer<typeof IPermissionSchema>;
