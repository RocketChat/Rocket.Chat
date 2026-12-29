import * as z from 'zod';

import { actionableShape } from '../Actionable.js';
import { OptionSchema } from '../Option.js';
import { PlainTextSchema } from '../text/PlainText.js';

export const MultiExternalSelectElementSchema = z.object({
	type: z.literal('multi_external_select'),
	placeholder: PlainTextSchema.optional(),
	/** Options selected when the view opens. */
	initial_options: z.array(OptionSchema).optional().describe('Options selected when the view opens.'),
	/** Characters the user types before the app is asked for options. Defaults to 3. */
	min_query_length: z.number().optional().describe('Characters the user types before the app is asked for options. Defaults to 3.'),
	/** Most options that can be selected. */
	max_selected_items: z.number().optional().describe('Most options that can be selected.'),
	focus_on_load: z.boolean().optional(),
	...actionableShape,
});

export type MultiExternalSelectElement = z.infer<typeof MultiExternalSelectElementSchema>;
