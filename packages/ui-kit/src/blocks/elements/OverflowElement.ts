import * as z from 'zod';

import { actionableShape } from '../Actionable.js';
import { OptionSchema } from '../Option.js';

export const OverflowElementSchema = z.object({
	type: z.literal('overflow'),
	options: z.array(OptionSchema).readonly(),
	...actionableShape,
});

export type OverflowElement = z.infer<typeof OverflowElementSchema>;
