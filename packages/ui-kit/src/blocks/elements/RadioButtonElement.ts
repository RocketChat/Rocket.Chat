import * as z from 'zod';

import { actionableShape } from '../Actionable.js';
import { OptionSchema } from '../Option.js';

export const RadioButtonElementSchema = z.object({
	type: z.enum(['radio_button', 'radio_buttons']),
	options: z.array(OptionSchema),
	initialOption: OptionSchema.optional(),
	focus_on_load: z.boolean().optional(),
	...actionableShape,
});

export type RadioButtonElement = z.infer<typeof RadioButtonElementSchema>;
