import * as z from 'zod';

import { actionableShape } from '../Actionable.js';
import { RichTextBlockSchema } from '../layout/RichTextBlock.js';
import { PlainTextSchema } from '../text/PlainText.js';

/** A multi-line field where the user types Markdown; its value is a `rich_text` block. */
export const RichTextInputElementSchema = z
	.object({
		type: z.literal('rich_text_input'),
		placeholder: PlainTextSchema.optional(),
		get initial_value() {
			return RichTextBlockSchema.optional();
		},
		focus_on_load: z.boolean().optional(),
		...actionableShape,
	})
	.describe('A multi-line field where the user types Markdown; its value is a `rich_text` block.');

export type RichTextInputElement = z.infer<typeof RichTextInputElementSchema>;
