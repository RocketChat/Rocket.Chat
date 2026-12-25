import * as z from 'zod';

export const FilePropSchema = z.object({
	_id: z.string(),
	name: z.string(),
	type: z.string(),
	format: z.string().optional(),
	size: z.number().optional(),
	// used to filter out thumbnails in email notifications
	// may not exist in old messages
	typeGroup: z.string().optional(),
});

export type FileProp = z.infer<typeof FilePropSchema>;
