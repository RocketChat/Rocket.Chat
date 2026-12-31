import * as z from 'zod';

import { actionableShape } from '../Actionable.js';
import { PlainTextSchema } from '../text/PlainText.js';

export const PlainTextInputElementSchema = z.object({
	type: z.literal('plain_text_input'),
	placeholder: PlainTextSchema.optional(),
	initialValue: z.string().optional(),
	multiline: z.boolean().optional(),
	minLength: z.number().optional(),
	maxLength: z.number().optional(),
	focus_on_load: z.boolean().optional(),
	...actionableShape,
});

export type PlainTextInputElement = z.infer<typeof PlainTextInputElementSchema>;
