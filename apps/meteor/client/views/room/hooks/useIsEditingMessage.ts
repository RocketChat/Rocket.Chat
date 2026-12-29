import { useSyncExternalStore } from 'react';

import { useChat } from '../contexts/ChatContext';

const emptySubscribe = () => () => undefined;

export const useIsEditingMessage = (): boolean => {
	const chat = useChat();

	return useSyncExternalStore(chat?.currentEditingMessage.subscribe ?? emptySubscribe, () => Boolean(chat?.currentEditingMessage.getMID()));
};
