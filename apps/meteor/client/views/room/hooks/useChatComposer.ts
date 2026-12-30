import { useSyncExternalStore } from 'react';

import type { ComposerEditor } from '../../../lib/chats/ChatAPI';
import { useChat } from '../contexts/ChatContext';

const emptySubscribe = () => () => undefined;

// Not compiled, as it could then keep reading the composer of a previous chat.
export const useChatComposer = (): ComposerEditor | undefined => {
	'use no memo';

	const chat = useChat();

	return useSyncExternalStore(chat?.subscribeToComposer ?? emptySubscribe, () => chat?.composer);
};
