import type { IMessage } from '@rocket.chat/core-typings';
import { createContext, useContext } from 'react';

export const MessageGroupContext = createContext<IMessage | undefined>(undefined);

export const useGroupParentMessage = (): IMessage | undefined => useContext(MessageGroupContext);
