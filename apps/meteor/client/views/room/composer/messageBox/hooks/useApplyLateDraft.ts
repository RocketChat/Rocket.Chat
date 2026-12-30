import { useEffect } from 'react';

import type { ChatAPI } from '../../../../../lib/chats/ChatAPI';

// Shows a draft that arrived after the composer mounted, unless the user has already made the composer their own.
export const useApplyLateDraft = (
	chat: ChatAPI | undefined,
	initialValue: string,
	lateDraft: string | undefined,
	persistLocal: (text: string) => void,
) => {
	useEffect(() => {
		const composer = chat?.composer;
		if (!chat || !composer || lateDraft === undefined) {
			return;
		}

		const untouched =
			composer.text === initialValue &&
			!composer.editing.get() &&
			!chat.currentEditingMessage.getMID() &&
			composer.quotedMessages.get().length === 0;

		if (untouched) {
			composer.setText(lateDraft, { skipFocus: true });
			// Leaving before the debounced input event fires must not flush the previous text.
			persistLocal(lateDraft);
		}
	}, [chat, initialValue, lateDraft, persistLocal]);
};
