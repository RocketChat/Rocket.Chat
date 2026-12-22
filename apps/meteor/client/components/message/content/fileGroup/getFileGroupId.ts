import type { IMessage } from '@rocket.chat/core-typings';

export const getFileGroupId = (mainMessageId: IMessage['_id']): string => `${mainMessageId}-file-group`;
