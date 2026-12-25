import * as z from 'zod';

import { actionableShape } from '../Actionable.js';
import { OptionSchema } from '../Option.js';
import { PlainTextSchema } from '../text/PlainText.js';

export const ExternalSelectElementSchema = z.object({
	type: z.literal('external_select'),
	placeholder: PlainTextSchema.optional(),
	/** Option selected when the view opens. */
	initial_option: OptionSchema.optional().describe('Option selected when the view opens.'),
	/** Characters the user types before the app is asked for options. Defaults to 3. */
	min_query_length: z.number().optional().describe('Characters the user types before the app is asked for options. Defaults to 3.'),
	focus_on_load: z.boolean().optional(),
	...actionableShape,
});

export type ExternalSelectElement = z.infer<typeof ExternalSelectElementSchema>;
