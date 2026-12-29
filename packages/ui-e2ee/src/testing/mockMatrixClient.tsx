import type { onMatrixIdentityAlert } from '@rocket.chat/e2ee-matrix/MatrixIdentityAlerts';
import { onMatrixWake } from '@rocket.chat/e2ee-matrix/MatrixWake';
import type { ReactNode } from 'react';

import { MatrixClientProvider, type MatrixClient } from '../client/MatrixClientContext.js';
import { createFakeLogin } from './createFakeLogin.js';

type Alert = Parameters<typeof onMatrixIdentityAlert>[0];

/** A client whose operations are jest mocks, and the wrapper that injects it. */
export const mockMatrixClient = () => {
	const alerts = new Set<Alert>();
	const { login, setLogin } = createFakeLogin();
	const client = {
		approveMatrixDevice: jest.fn(),
		backupMatrixKeys: jest.fn(),
		cancelMatrixRotation: jest.fn(),
		checkMatrixRecovery: jest.fn(),
		commitMatrixRotation: jest.fn(),
		confirmMatrixRecovery: jest.fn(),
		listMatrixDevices: jest.fn(),
		matrixGossip: jest.fn(),
		readMatrixDeviceStatus: jest.fn(),
		readMatrixLogoutStatus: jest.fn(),
		recoverMatrixDevice: jest.fn(),
		renameMatrixDevice: jest.fn(),
		resetMatrixIdentity: jest.fn(),
		restoreMatrixKeys: jest.fn(),
		revokeMatrixDevice: jest.fn(),
		rotateMatrixRecovery: jest.fn(),
		setupMatrixRecovery: jest.fn(),
		verifyMatrixIdentity: jest.fn(),
		onMatrixIdentityAlert: (alert: Alert) => {
			alerts.add(alert);
			return () => {
				alerts.delete(alert);
			};
		},
		onMatrixWake,
		login,
	} satisfies MatrixClient;
	return {
		...client,
		setLogin,
		alertMatrixIdentity: (reason: Parameters<Alert>[0]) => alerts.forEach((alert) => alert(reason)),
		withMatrixClient: (children: ReactNode) => <MatrixClientProvider value={client}>{children}</MatrixClientProvider>,
	};
};
