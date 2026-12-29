import { isE2EEMessage } from '@rocket.chat/core-typings';

import { isMatrixEncryptedMessage } from '../../../../lib/isMatrixEncryptedMessage';
import type { MatrixMessage } from '../../../lib/e2ee/matrix/MatrixFailures';

export const getMatrixContentKind = (message: MatrixMessage): 'pending' | 'media' | 'text' | undefined => {
	if (!isE2EEMessage(message) || !isMatrixEncryptedMessage(message)) return undefined;
	if (message.e2e !== 'done') return 'pending';
	return message.matrixMedia === undefined ? 'text' : 'media';
};
