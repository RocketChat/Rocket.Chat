import { type IMessage, isMatrixEncryptedMessage } from '@rocket.chat/core-typings';

/** A message as the server sent it. Only this client can say that it was decrypted, and into what. */
export const toReceivedMessage = <TMessage extends IMessage>(message: TMessage): TMessage => {
	if (message.t !== 'e2e') return message;
	if (!isMatrixEncryptedMessage(message)) return { ...message, e2e: 'pending' };
	return { ...message, e2e: 'pending', matrixMedia: undefined, matrixText: undefined, matrixError: undefined };
};
