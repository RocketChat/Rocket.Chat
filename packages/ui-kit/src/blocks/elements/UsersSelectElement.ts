import * as z from 'zod';

import { actionableShape } from '../Actionable.js';
import { PlainTextSchema } from '../text/PlainText.js';

export const UsersSelectElementSchema = z.object({
	type: z.literal('users_select'),
	placeholder: PlainTextSchema.optional(),
	/** Username of the user selected when the view opens. */
	initial_user: z.string().optional().describe('Username of the user selected when the view opens.'),
	focus_on_load: z.boolean().optional(),
	...actionableShape,
});

export type UsersSelectElement = z.infer<typeof UsersSelectElementSchema>;
