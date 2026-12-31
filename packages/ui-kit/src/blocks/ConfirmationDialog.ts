import * as z from 'zod';

import { PlainTextSchema } from './text/PlainText.js';
import { TextObjectSchema } from './TextObject.js';

export const ConfirmationDialogSchema = z.object({
	title: PlainTextSchema,
	text: TextObjectSchema,
	confirm: PlainTextSchema,
	deny: PlainTextSchema,
	style: z.enum(['primary', 'danger']),
});

export type ConfirmationDialog = z.infer<typeof ConfirmationDialogSchema>;
