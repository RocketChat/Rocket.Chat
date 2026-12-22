import * as z from 'zod';

import { IRocketChatRecordSchema } from './IRocketChatRecord';

export const IEmojiCustomSchema = IRocketChatRecordSchema.extend({
	name: z.string(),
	aliases: z.array(z.string()),
	extension: z.string(),
	etag: z.string().optional(),
});

export type IEmojiCustom = z.infer<typeof IEmojiCustomSchema>;
