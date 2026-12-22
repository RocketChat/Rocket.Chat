import * as z from 'zod';

import { actionableShape } from '../Actionable.js';
import { TextObjectSchema } from '../TextObject.js';

export const ExperimentalTabElementSchema = z.object({
	type: z.literal('tab'),
	title: TextObjectSchema,
	disabled: z.boolean().optional(),
	selected: z.boolean().optional(),
	...actionableShape,
});

export type ExperimentalTabElement = z.infer<typeof ExperimentalTabElementSchema>;
