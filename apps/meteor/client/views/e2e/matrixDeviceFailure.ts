import { MatrixDeviceRevokedError } from '@rocket.chat/e2ee-matrix/MatrixFailures';
import { MatrixLocalKeysError } from '@rocket.chat/e2ee-matrix/MatrixLocalKeys';

export type MatrixDeviceFailure = 'local-keys-missing' | 'identity-reset' | 'revoked';

export const matrixDeviceFailure = (error: unknown): MatrixDeviceFailure | undefined => {
	if (error instanceof MatrixLocalKeysError) return 'local-keys-missing';
	if (error instanceof MatrixDeviceRevokedError) return error.identityReset ? 'identity-reset' : 'revoked';
};
