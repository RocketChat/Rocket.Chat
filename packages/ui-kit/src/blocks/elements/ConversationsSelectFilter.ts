import * as z from 'zod';

export const ConversationsSelectFilterSchema = z.object({
	include: z.array(z.enum(['public', 'private', 'im', 'mpim'])).optional(),
});

export type ConversationsSelectFilter = z.infer<typeof ConversationsSelectFilterSchema>;
