import type { IMessage } from '@rocket.chat/core-typings';
import { useContext, useMemo, useSyncExternalStore } from 'react';

import { E2EESearchContext } from '../E2EESearchContext.js';

/** The author of a message that the client has already loaded, or `undefined`. It sends no request. */
export const useE2EESearchMessageAuthor = (messageId: string): IMessage['u'] | undefined => {
	const { queryLoadedMessageAuthor } = useContext(E2EESearchContext);
	const { get, subscribe } = useMemo(() => queryLoadedMessageAuthor(messageId), [queryLoadedMessageAuthor, messageId]);
	return useSyncExternalStore(subscribe, get);
};
