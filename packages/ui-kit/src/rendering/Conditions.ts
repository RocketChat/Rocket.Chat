import * as z from 'zod';

export const ConditionsSchema = z.object({
	engine: z.enum(['rocket.chat', 'livechat']).optional(),
});

export type Conditions = z.infer<typeof ConditionsSchema>;
