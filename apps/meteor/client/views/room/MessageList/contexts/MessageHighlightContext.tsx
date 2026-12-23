import type { IMessage } from '@rocket.chat/core-typings';
import { createContext, useContext } from 'react';

type MessageHighlightContextValue = {
	highlightMessageId?: IMessage['_id'];
};

const MessageHighlightContext = createContext<MessageHighlightContextValue>({});

export const useHighlightedMessageId = (): IMessage['_id'] | undefined => useContext(MessageHighlightContext).highlightMessageId;

export const useIsMessageHighlight = (_id: IMessage['_id']): boolean => useContext(MessageHighlightContext).highlightMessageId === _id;

export default MessageHighlightContext;
