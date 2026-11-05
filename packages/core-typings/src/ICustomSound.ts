import * as z from 'zod';

import { IRocketChatRecordSchema } from './IRocketChatRecord.js';

export const ICustomSoundSchema = IRocketChatRecordSchema.extend({
	name: z.string(),
	extension: z.string(),
	src: z.string().optional(),
	random: z.unknown().optional(),
});

export type ICustomSound = z.infer<typeof ICustomSoundSchema>;
