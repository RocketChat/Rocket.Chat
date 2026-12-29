import { useSyncExternalStore } from 'react';

import type { ComposerAPI } from '../../../lib/chats/ChatAPI';
import { useChat } from '../contexts/ChatContext';

const emptySubscribe = () => () => undefined;

export const useChatComposer = (): ComposerAPI | undefined => {
	// Compiled, it could keep reading the composer of a previous chat.
	'use no memo';

	const chat = useChat();

	return useSyncExternalStore(chat?.subscribeToComposer ?? emptySubscribe, () => chat?.composer);
};
