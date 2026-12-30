import type * as Engine from '@rocket.chat/e2ee-matrix/MatrixClient';
import type { onMatrixIdentityAlert } from '@rocket.chat/e2ee-matrix/MatrixIdentityAlerts';
import type { onMatrixWake } from '@rocket.chat/e2ee-matrix/MatrixWake';
import { createContext, useContext } from 'react';

type Operations = Pick<
	typeof Engine,
	| 'approveMatrixDevice'
	| 'backupMatrixKeys'
	| 'cancelMatrixRotation'
	| 'checkMatrixRecovery'
	| 'commitMatrixRotation'
	| 'confirmMatrixRecovery'
	| 'listMatrixDevices'
	| 'matrixGossip'
	| 'readMatrixDeviceStatus'
	| 'readMatrixLogoutStatus'
	| 'recoverMatrixDevice'
	| 'renameMatrixDevice'
	| 'resetMatrixIdentity'
	| 'restoreMatrixKeys'
	| 'revokeMatrixDevice'
	| 'rotateMatrixRecovery'
	| 'setupMatrixRecovery'
	| 'verifyMatrixIdentity'
>;

/** Everything the screens need from the Matrix engine and from the login that owns it. */
export type MatrixClient = Operations & {
	onMatrixIdentityAlert: typeof onMatrixIdentityAlert;
	onMatrixWake: typeof onMatrixWake;
	login: {
		getDevice: () => string | null;
		getToken: () => string | null;
		subscribe: (listener: () => void) => () => void;
	};
};

const MatrixClientContext = createContext<MatrixClient | undefined>(undefined);
MatrixClientContext.displayName = 'MatrixClientContext';

export const MatrixClientProvider = MatrixClientContext.Provider;

export const useMatrixClient = (): MatrixClient => {
	const client = useContext(MatrixClientContext);
	if (!client) throw new Error('useMatrixClient must be used within <MatrixClientProvider>');
	return client;
};
