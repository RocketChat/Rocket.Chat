import * as z from 'zod';

import { ButtonElementSchema } from '../elements/ButtonElement.js';
import { OverflowElementSchema } from '../elements/OverflowElement.js';
import { layoutBlockishShape } from '../LayoutBlockish.js';
import { TextObjectSchema } from '../TextObject.js';

export const CalloutBlockSchema = z.object({
	type: z.literal('callout'),
	title: TextObjectSchema.optional(),
	text: TextObjectSchema,
	variant: z.enum(['info', 'danger', 'warning', 'success']).optional(),
	accessory: z.discriminatedUnion('type', [ButtonElementSchema, OverflowElementSchema]).optional(),
	...layoutBlockishShape,
});

export type CalloutBlock = z.infer<typeof CalloutBlockSchema>;
