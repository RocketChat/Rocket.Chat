import * as z from 'zod';

import { actionableShape } from '../Actionable.js';
import { PlainTextSchema } from '../text/PlainText.js';

/** A field for an email address. */
export const EmailTextInputElementSchema = z
	.object({
		type: z.literal('email_text_input'),
		placeholder: PlainTextSchema.optional(),
		initial_value: z.string().optional(),
		focus_on_load: z.boolean().optional(),
		...actionableShape,
	})
	.describe('A field for an email address.');

export type EmailTextInputElement = z.infer<typeof EmailTextInputElementSchema>;
