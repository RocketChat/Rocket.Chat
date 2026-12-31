import * as z from 'zod';

import { ButtonElementSchema } from '../../blocks/elements/ButtonElement.js';
import { TextObjectSchema } from '../../blocks/TextObject.js';
import { ContextualBarSurfaceLayoutSchema } from './UiKitParserContextualBar.js';

/**
 * A view that is displayed as a contextual bar.
 */
export const ContextualBarViewSchema = z.object({
	appId: z.string(),
	id: z.string(),
	title: TextObjectSchema,
	close: ButtonElementSchema.optional(),
	submit: ButtonElementSchema.optional(),
	blocks: ContextualBarSurfaceLayoutSchema,
	/** Data the app wants back when the view is submitted or closed. Kept on the server, never shown to the user. */
	private_metadata: z.string().optional(),
	/** An id the app picks to recognize the view in its handlers. */
	callback_id: z.string().optional(),
	/** An id the app picks, unique among the views it opened for a user, to update the view without knowing its `id`. */
	external_id: z.string().optional(),
	/** Disables the submit button. */
	submit_disabled: z.boolean().optional(),
	/** Set by the server on every save; an update that carries a different `hash` is stale and is dropped. */
	hash: z.string().optional(),
	/** Closing the view closes every modal the app has open. */
	clearOnClose: z.boolean().optional(),
	/** Whether closing the view sends `viewClosed` to the app. Defaults to `true`. */
	notifyOnClose: z.boolean().optional(),
});

export type ContextualBarView = z.infer<typeof ContextualBarViewSchema>;

export const isContextualBarView = (input: unknown): input is ContextualBarView => ContextualBarViewSchema.safeParse(input).success;
