import type { IMessage } from '@rocket.chat/core-typings';

export const MEGOLM_ALGORITHM = 'm.megolm.v1.aes-sha2';

export const isMatrixEncryptedMessage = (message: Pick<IMessage, 'content' | 'u'> | null | undefined): boolean =>
	message?.content?.algorithm === MEGOLM_ALGORITHM;
