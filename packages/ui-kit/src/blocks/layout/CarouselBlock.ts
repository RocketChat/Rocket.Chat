import * as z from 'zod';

import { layoutBlockishShape } from '../LayoutBlockish.js';
import { CardBlockSchema } from './CardBlock.js';

/** Cards in a row that scrolls sideways; from 1 to 10 cards. */
export const CarouselBlockSchema = z
	.object({
		type: z.literal('carousel'),
		elements: z.array(CardBlockSchema).readonly(),
		...layoutBlockishShape,
	})
	.describe('Cards in a row that scrolls sideways; from 1 to 10 cards.');

export type CarouselBlock = z.infer<typeof CarouselBlockSchema>;
