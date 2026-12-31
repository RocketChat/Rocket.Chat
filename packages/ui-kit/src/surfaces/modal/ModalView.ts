import * as z from 'zod';

import { ButtonElementSchema } from '../../blocks/elements/ButtonElement.js';
import { TextObjectSchema } from '../../blocks/TextObject.js';
import { ModalSurfaceLayoutSchema } from './UiKitParserModal.js';

/**
 * A view that is displayed as a modal dialog.
 */
export const ModalViewSchema = z.object({
	appId: z.string(),
	showIcon: z.boolean().optional(),
	id: z.string(),
	title: TextObjectSchema,
	close: ButtonElementSchema.optional(),
	submit: ButtonElementSchema.optional(),
	blocks: ModalSurfaceLayoutSchema,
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

export type ModalView = z.infer<typeof ModalViewSchema>;

export const isModalView = (input: unknown): input is ModalView => ModalViewSchema.safeParse(input).success;
