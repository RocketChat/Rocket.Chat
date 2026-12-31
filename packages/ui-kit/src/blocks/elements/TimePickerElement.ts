import * as z from 'zod';

import { actionableShape } from '../Actionable.js';
import { TextObjectSchema } from '../TextObject.js';

export const TimePickerElementSchema = z.object({
	type: z.enum(['time_picker', 'timepicker']),
	placeholder: TextObjectSchema.optional(),
	initialTime: z.string().optional(),
	/** IANA name of the time zone `initialTime` and the picked time are in; the user's own when absent. */
	timezone: z
		.string()
		.optional()
		.describe("IANA name of the time zone `initialTime` and the picked time are in; the user's own when absent."),
	focus_on_load: z.boolean().optional(),
	...actionableShape,
});

export type TimePickerElement = z.infer<typeof TimePickerElementSchema>;
