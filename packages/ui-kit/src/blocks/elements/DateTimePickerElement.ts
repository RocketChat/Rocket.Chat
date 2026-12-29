import * as z from 'zod';

import { actionableShape } from '../Actionable.js';

/** Picks a date and a time together; the value is a Unix timestamp in seconds, shown in the user's time zone. */
export const DateTimePickerElementSchema = z
	.object({
		type: z.literal('datetimepicker'),
		initial_date_time: z.number().optional(),
		focus_on_load: z.boolean().optional(),
		...actionableShape,
	})
	.describe("Picks a date and a time together; the value is a Unix timestamp in seconds, shown in the user's time zone.");

export type DateTimePickerElement = z.infer<typeof DateTimePickerElementSchema>;
