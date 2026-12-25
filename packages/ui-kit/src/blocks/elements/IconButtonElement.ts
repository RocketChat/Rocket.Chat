import * as z from 'zod';

import { actionableShape } from '../Actionable.js';
import { IconElementSchema } from './IconElement.js';

export const IconButtonElementSchema = z.object({
	type: z.literal('icon_button'),
	icon: IconElementSchema,
	label: z.string().optional(),
	url: z.string().optional(),
	value: z.string().optional(),
	...actionableShape,
});

export type IconButtonElement = z.infer<typeof IconButtonElementSchema>;
