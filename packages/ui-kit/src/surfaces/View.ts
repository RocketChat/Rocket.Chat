import * as z from 'zod';

import { LayoutBlockSchema } from '../blocks/LayoutBlock.js';

/**
 * An instance of a UiKit surface and its metadata.
 */
export const ViewSchema = z.object({
	/** The ID of the app that created this view. */
	appId: z.string().describe('The ID of the app that created this view.'),
	/** The blocks that make up the content of the view. */
	blocks: z.array(LayoutBlockSchema),
});

export type View = z.infer<typeof ViewSchema>;

export const isView = (input: unknown): input is View => ViewSchema.safeParse(input).success;
