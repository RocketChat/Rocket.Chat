import * as z from 'zod';

export const IUserStatusSchema = z.object({
	_id: z.string(),
	name: z.string(),
	statusType: z.string(),
});

export type IUserStatus = z.infer<typeof IUserStatusSchema>;
