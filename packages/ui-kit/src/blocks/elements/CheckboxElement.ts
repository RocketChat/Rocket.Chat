import * as z from 'zod';

import { actionableShape } from '../Actionable.js';
import { OptionSchema } from '../Option.js';

export const CheckboxElementSchema = z.object({
	type: z.enum(['checkbox', 'checkboxes']),
	options: z.array(OptionSchema),
	initialOptions: z.array(OptionSchema).optional(),
	focus_on_load: z.boolean().optional(),
	...actionableShape,
});

export type CheckboxElement = z.infer<typeof CheckboxElementSchema>;
