import * as z from 'zod';

import { actionableShape } from '../Actionable.js';
import { PlainTextSchema } from '../text/PlainText.js';

export const MultiChannelsSelectElementSchema = z.object({
	type: z.literal('multi_channels_select'),
	placeholder: PlainTextSchema.optional(),
	/** Ids of the rooms selected when the view opens. */
	initial_channels: z.array(z.string()).optional(),
	/** Most rooms that can be selected. */
	max_selected_items: z.number().optional(),
	focus_on_load: z.boolean().optional(),
	...actionableShape,
});

export type MultiChannelsSelectElement = z.infer<typeof MultiChannelsSelectElementSchema>;
