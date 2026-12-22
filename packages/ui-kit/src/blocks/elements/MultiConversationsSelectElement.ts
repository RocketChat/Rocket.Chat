import * as z from 'zod';

import { actionableShape } from '../Actionable.js';
import { PlainTextSchema } from '../text/PlainText.js';
import { ConversationsSelectFilterSchema } from './ConversationsSelectFilter.js';

/** Picks several conversations the user belongs to: channels, private groups or direct messages. Its value is the list of room ids. */
export const MultiConversationsSelectElementSchema = z
	.object({
		type: z.literal('multi_conversations_select'),
		placeholder: PlainTextSchema.optional(),
		/** Ids of the rooms selected when the view opens. */
		initial_conversations: z.array(z.string()).optional().describe('Ids of the rooms selected when the view opens.'),
		/** Most conversations that can be selected. */
		max_selected_items: z.number().optional().describe('Most conversations that can be selected.'),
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
	.describe(
		'Picks several conversations the user belongs to: channels, private groups or direct messages. Its value is the list of room ids.',
	);

export type MultiConversationsSelectElement = z.infer<typeof MultiConversationsSelectElementSchema>;
