import * as z from 'zod';

import { actionableShape } from '../Actionable.js';
import { PlainTextSchema } from '../text/PlainText.js';

export const ChannelsSelectElementSchema = z.object({
	type: z.literal('channels_select'),
	placeholder: PlainTextSchema.optional(),
	/** Id of the room selected when the view opens. */
	initial_channel: z.string().optional().describe('Id of the room selected when the view opens.'),
	focus_on_load: z.boolean().optional(),
	...actionableShape,
});

export type ChannelsSelectElement = z.infer<typeof ChannelsSelectElementSchema>;
