import Icons, { type Keys as IconName } from '@rocket.chat/icons';
import * as z from 'zod';

import { TextObjectSchema } from '../../blocks/TextObject.js';
import { BannerSurfaceLayoutSchema } from './UiKitParserBanner.js';

/**
 * A view that is displayed as a banner.
 */
export const BannerViewSchema = z
	.object({
		appId: z.string(),
		viewId: z.string(),
		inline: z.boolean().optional(),
		variant: z.enum(['neutral', 'info', 'success', 'warning', 'danger']).optional(),
		icon: z.enum(Object.keys(Icons) as [IconName, ...IconName[]]).optional(),
		/** Title as plain string (legacy) or UiKit text object (e.g. { type: 'mrkdwn', text: '...' }). */
		title: z
			.union([z.string(), TextObjectSchema])
			.optional()
			.describe("Title as plain string (legacy) or UiKit text object (e.g. { type: 'mrkdwn', text: '...' })."),
		blocks: BannerSurfaceLayoutSchema,
	})
	.describe('A view that is displayed as a banner.');

export type BannerView = z.infer<typeof BannerViewSchema>;

export const isBannerView = (input: unknown): input is BannerView => BannerViewSchema.safeParse(input).success;
