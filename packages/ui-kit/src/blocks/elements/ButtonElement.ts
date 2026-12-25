import * as z from 'zod';

import { actionableShape } from '../Actionable.js';
import { PlainTextSchema } from '../text/PlainText.js';

export const ButtonElementSchema = z.object({
	type: z.literal('button'),
	text: PlainTextSchema,
	url: z.string().optional(),
	value: z.string().optional(),
	style: z.enum(['primary', 'secondary', 'danger', 'warning', 'success']).optional(),
	secondary: z.boolean().optional(),
	/** What assistive technology announces instead of `text`, when the visible text alone is ambiguous. */
	accessibility_label: z
		.string()
		.optional()
		.describe('What assistive technology announces instead of `text`, when the visible text alone is ambiguous.'),
	...actionableShape,
});

export type ButtonElement = z.infer<typeof ButtonElementSchema>;
