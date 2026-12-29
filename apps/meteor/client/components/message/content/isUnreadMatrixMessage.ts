import type { MatrixMessage } from '@rocket.chat/e2ee-matrix/MatrixFailures';

import { isMatrixEncryptedMessage } from '../../../../lib/isMatrixEncryptedMessage';

export const isUnreadMatrixMessage = (message: MatrixMessage): boolean =>
	message.t === 'e2e' && message.e2e !== 'done' && isMatrixEncryptedMessage(message);
