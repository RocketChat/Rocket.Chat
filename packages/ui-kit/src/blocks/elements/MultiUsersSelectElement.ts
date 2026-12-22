import * as z from 'zod';

import { actionableShape } from '../Actionable.js';
import { PlainTextSchema } from '../text/PlainText.js';

export const MultiUsersSelectElementSchema = z.object({
	type: z.literal('multi_users_select'),
	placeholder: PlainTextSchema.optional(),
	/** Usernames of the users selected when the view opens. */
	initial_users: z.array(z.string()).optional().describe('Usernames of the users selected when the view opens.'),
	/** Most users that can be selected. */
	max_selected_items: z.number().optional().describe('Most users that can be selected.'),
	focus_on_load: z.boolean().optional(),
	...actionableShape,
});

export type MultiUsersSelectElement = z.infer<typeof MultiUsersSelectElementSchema>;
