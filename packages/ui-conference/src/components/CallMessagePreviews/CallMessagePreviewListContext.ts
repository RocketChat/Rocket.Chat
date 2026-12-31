import { createContext } from 'react';

/** A preview of the list, as the list finds the one to hand the focus to. */
export type CallMessagePreviewEntry = {
	/** Whether the keyboard's focus is inside the preview. */
	hasFocus(): boolean;
	/** Moves the focus into the preview; false when the preview has no element to focus. */
	focus(): boolean;
};

export type CallMessagePreviewListContextValue = {
	/**
	 * Adds a preview after the ones already in the list. The returned function withdraws it; a preview that has the
	 * focus then hands it to the one after it, or else to the one before.
	 */
	registerPreview: (preview: CallMessagePreviewEntry) => () => void;
};

export const CallMessagePreviewListContext = createContext<CallMessagePreviewListContextValue>({
	registerPreview: () => () => undefined,
});
