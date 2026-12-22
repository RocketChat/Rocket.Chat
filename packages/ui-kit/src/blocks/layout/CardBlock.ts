import * as z from 'zod';

import { ButtonElementSchema } from '../elements/ButtonElement.js';
import { layoutBlockishShape } from '../LayoutBlockish.js';
import { TextObjectSchema } from '../TextObject.js';

/** An image given by its URL; the URL has at most 3000 characters and `alt_text` at most 2000. */
export const CardImageSchema = z.object({
	type: z.literal('image'),
	image_url: z.string(),
	alt_text: z.string(),
});

export type CardImage = z.infer<typeof CardImageSchema>;

/** A self-contained card with an optional image, heading, text and up to 3 buttons. */
export const CardBlockSchema = z.object({
	type: z.literal('card'),
	/** A wide image across the top of the card. */
	hero_image: CardImageSchema.optional(),
	/** A small image beside the title and subtitle. */
	icon: CardImageSchema.optional(),
	/** At most 150 characters. */
	title: TextObjectSchema.optional(),
	/** At most 150 characters. */
	subtitle: TextObjectSchema.optional(),
	/** At most 200 characters. */
	body: TextObjectSchema.optional(),
	/** Small text under the body; at most 200 characters. */
	subtext: TextObjectSchema.optional(),
	/** At most 3 buttons. */
	actions: z.array(ButtonElementSchema).readonly().optional(),
	...layoutBlockishShape,
});

export type CardBlock = z.infer<typeof CardBlockSchema>;
