import * as z from 'zod';

export const ImageElementSchema = z.object({
	type: z.literal('image'),
	imageUrl: z.string(),
	altText: z.string(),
});

export type ImageElement = z.infer<typeof ImageElementSchema>;
