import * as z from 'zod';

import { actionableShape } from '../Actionable.js';
import { PlainTextSchema } from '../text/PlainText.js';

export const FeedbackButtonSchema = z.object({
	/** Names the button for screen readers and shows on hover. */
	text: PlainTextSchema.describe('Names the button for screen readers and shows on hover.'),
	/** Sent in the block action when the button is clicked. */
	value: z.string().describe('Sent in the block action when the button is clicked.'),
	/** Replaces `text` for screen readers. */
	accessibility_label: z.string().optional().describe('Replaces `text` for screen readers.'),
});

export type FeedbackButton = z.infer<typeof FeedbackButtonSchema>;

/** A thumbs up and a thumbs down button, to rate the message they close. */
export const FeedbackButtonsElementSchema = z
	.object({
		type: z.literal('feedback_buttons'),
		positive_button: FeedbackButtonSchema,
		negative_button: FeedbackButtonSchema,
		...actionableShape,
	})
	.describe('A thumbs up and a thumbs down button, to rate the message they close.');

export type FeedbackButtonsElement = z.infer<typeof FeedbackButtonsElementSchema>;
