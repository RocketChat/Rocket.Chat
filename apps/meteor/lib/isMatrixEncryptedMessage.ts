import type { IMessage } from '@rocket.chat/core-typings';

export const isMatrixEncryptedMessage = (message: Pick<IMessage, 'content' | 'u'> | null | undefined): boolean =>
	message?.content?.algorithm === 'm.megolm.v1.aes-sha2';
