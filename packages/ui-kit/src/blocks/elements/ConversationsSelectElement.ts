import * as z from 'zod';

import { actionableShape } from '../Actionable.js';
import { PlainTextSchema } from '../text/PlainText.js';
import { ConversationsSelectFilterSchema } from './ConversationsSelectFilter.js';

/** Picks one conversation the user belongs to: a channel, a private group or a direct message. Its value is the room id. */
export const ConversationsSelectElementSchema = z
	.object({
		type: z.literal('conversations_select'),
		placeholder: PlainTextSchema.optional(),
		/** Id of the room selected when the view opens. */
		initial_conversation: z.string().optional().describe('Id of the room selected when the view opens.'),
		/** Starts with the conversation the view was opened from when nothing else is selected. */
		default_to_current_conversation: z
			.boolean()
			.optional()
			.describe('Starts with the conversation the view was opened from when nothing else is selected.'),
		/** Which kinds of conversation to list: `im` is a direct message with one person, `mpim` one with several. */
		filter: ConversationsSelectFilterSchema.optional().describe(
			'Which kinds of conversation to list: `im` is a direct message with one person, `mpim` one with several.',
		),
		focus_on_load: z.boolean().optional(),
		...actionableShape,
	})
	.describe('Picks one conversation the user belongs to: a channel, a private group or a direct message. Its value is the room id.');

export type ConversationsSelectElement = z.infer<typeof ConversationsSelectElementSchema>;
