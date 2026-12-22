import * as z from 'zod';

import { actionableShape } from '../Actionable.js';
import { PlainTextSchema } from '../text/PlainText.js';
import { ConversationsSelectFilterSchema } from './ConversationsSelectFilter.js';

/** Picks one conversation the user belongs to: a channel, a private group or a direct message. Its value is the room id. */
export const ConversationsSelectElementSchema = z.object({
	type: z.literal('conversations_select'),
	placeholder: PlainTextSchema.optional(),
	/** Id of the room selected when the view opens. */
	initial_conversation: z.string().optional(),
	/** Starts with the conversation the view was opened from when nothing else is selected. */
	default_to_current_conversation: z.boolean().optional(),
	/** Which kinds of conversation to list: `im` is a direct message with one person, `mpim` one with several. */
	filter: ConversationsSelectFilterSchema.optional(),
	focus_on_load: z.boolean().optional(),
	...actionableShape,
});

export type ConversationsSelectElement = z.infer<typeof ConversationsSelectElementSchema>;
