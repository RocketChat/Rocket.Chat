import * as z from 'zod';

import { actionableShape } from '../Actionable.js';
import { TextObjectSchema } from '../TextObject.js';

export const DatePickerElementSchema = z.object({
	type: z.literal('datepicker'),
	placeholder: TextObjectSchema.optional(),
	initialDate: z.string().optional(),
	focus_on_load: z.boolean().optional(),
	...actionableShape,
});

export type DatePickerElement = z.infer<typeof DatePickerElementSchema>;
