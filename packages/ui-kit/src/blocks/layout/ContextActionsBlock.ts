import * as z from 'zod';

import { FeedbackButtonsElementSchema } from '../elements/FeedbackButtonsElement.js';
import { IconButtonElementSchema } from '../elements/IconButtonElement.js';
import { layoutBlockishShape } from '../LayoutBlockish.js';

/** A compact row of actions about the message it closes, such as copying or reporting it. */
export const ContextActionsBlockSchema = z
	.object({
		type: z.literal('context_actions'),
		elements: z.array(z.discriminatedUnion('type', [FeedbackButtonsElementSchema, IconButtonElementSchema])).readonly(),
		...layoutBlockishShape,
	})
	.describe('A compact row of actions about the message it closes, such as copying or reporting it.');

export type ContextActionsBlock = z.infer<typeof ContextActionsBlockSchema>;
