import * as z from 'zod';

import { actionableShape } from '../Actionable.js';
import { PlainTextSchema } from '../text/PlainText.js';

/** A field for a URL. */
export const UrlTextInputElementSchema = z
	.object({
		type: z.literal('url_text_input'),
		placeholder: PlainTextSchema.optional(),
		initial_value: z.string().optional(),
		focus_on_load: z.boolean().optional(),
		...actionableShape,
	})
	.describe('A field for a URL.');

export type UrlTextInputElement = z.infer<typeof UrlTextInputElementSchema>;
