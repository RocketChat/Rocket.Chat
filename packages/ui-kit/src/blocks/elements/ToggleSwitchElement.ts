import * as z from 'zod';

import { actionableShape } from '../Actionable.js';
import { OptionSchema } from '../Option.js';

export const ToggleSwitchElementSchema = z.object({
	type: z.literal('toggle_switch'),
	options: z.array(OptionSchema),
	initialOptions: z.array(OptionSchema).optional(),
	...actionableShape,
});

export type ToggleSwitchElement = z.infer<typeof ToggleSwitchElementSchema>;
