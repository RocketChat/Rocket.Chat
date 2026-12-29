import * as z from 'zod';

import { actionableShape } from '../Actionable.js';
import { PlainTextSchema } from '../text/PlainText.js';

/** A field that only takes numbers; the value is the number as typed, as a string. */
export const NumberInputElementSchema = z
	.object({
		type: z.literal('number_input'),
		is_decimal_allowed: z.boolean(),
		placeholder: PlainTextSchema.optional(),
		initial_value: z.string().optional(),
		min_value: z.string().optional(),
		max_value: z.string().optional(),
		focus_on_load: z.boolean().optional(),
		...actionableShape,
	})
	.describe('A field that only takes numbers; the value is the number as typed, as a string.');

export type NumberInputElement = z.infer<typeof NumberInputElementSchema>;
