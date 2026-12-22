import * as z from 'zod';

import { layoutBlockishShape } from '../LayoutBlockish.js';
import { PlainTextSchema } from '../text/PlainText.js';

/** A video shown as its thumbnail, which plays in place once clicked. */
export const VideoBlockSchema = z
	.object({
		type: z.literal('video'),
		/** An embeddable page that plays the video, loaded in a frame; only absolute `https` URLs from another origin than the workspace play. */
		video_url: z
			.string()
			.describe(
				'An embeddable page that plays the video, loaded in a frame; only absolute `https` URLs from another origin than the workspace play.',
			),
		thumbnail_url: z.string(),
		/** Describes the video for screen readers and when the thumbnail does not load. */
		alt_text: z.string().describe('Describes the video for screen readers and when the thumbnail does not load.'),
		title: PlainTextSchema,
		/** Opened when the title is clicked. */
		title_url: z.string().optional().describe('Opened when the title is clicked.'),
		description: PlainTextSchema.optional(),
		author_name: z.string().optional(),
		provider_name: z.string().optional(),
		provider_icon_url: z.string().optional(),
		...layoutBlockishShape,
	})
	.describe('A video shown as its thumbnail, which plays in place once clicked.');

export type VideoBlock = z.infer<typeof VideoBlockSchema>;
