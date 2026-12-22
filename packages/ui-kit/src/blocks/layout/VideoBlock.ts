import * as z from 'zod';

import { layoutBlockishShape } from '../LayoutBlockish.js';
import { PlainTextSchema } from '../text/PlainText.js';

/** A video shown as its thumbnail, which plays in place once clicked. */
export const VideoBlockSchema = z.object({
	type: z.literal('video'),
	/** An embeddable page that plays the video, loaded in a frame; only absolute `https` URLs from another origin than the workspace play. */
	video_url: z.string(),
	thumbnail_url: z.string(),
	/** Describes the video for screen readers and when the thumbnail does not load. */
	alt_text: z.string(),
	title: PlainTextSchema,
	/** Opened when the title is clicked. */
	title_url: z.string().optional(),
	description: PlainTextSchema.optional(),
	author_name: z.string().optional(),
	provider_name: z.string().optional(),
	provider_icon_url: z.string().optional(),
	...layoutBlockishShape,
});

export type VideoBlock = z.infer<typeof VideoBlockSchema>;
