import type { MatrixDeviceList, VerificationState } from '@rocket.chat/e2ee-matrix/MatrixClient';
import type { ReactNode } from 'react';

import { MatrixClientProvider, type MatrixClient } from '../client/MatrixClientContext.js';
import { createFakeLogin } from './createFakeLogin.js';
import { backedUp, idleVerification } from './fixtures.js';

const done = async () => undefined;
const silent = () => () => undefined;

type Options = {
	list?: MatrixDeviceList;
	verification?: VerificationState;
	/** Replaces single operations, for example with one that fails. */
	operations?: Partial<MatrixClient>;
};

/** A client that answers from fixed data, with no engine and no server. */
export const createFakeMatrixClient = ({ list = backedUp, verification = idleVerification, operations }: Options = {}): MatrixClient => ({
	approveMatrixDevice: done,
	backupMatrixKeys: done,
	cancelMatrixRotation: done,
	checkMatrixRecovery: done,
	commitMatrixRotation: done,
	confirmMatrixRecovery: done,
	listMatrixDevices: async () => list,
	matrixGossip: async () => ({ received: false, requests: [], hasBackupKey: Boolean(list.hasBackupKey) }),
	readMatrixDeviceStatus: async () => list,
	readMatrixLogoutStatus: async () => list,
	recoverMatrixDevice: async () => 0,
	renameMatrixDevice: done,
	resetMatrixIdentity: done,
	restoreMatrixKeys: async () => 0,
	revokeMatrixDevice: done,
	rotateMatrixRecovery: async () => ({ recoveryKey: 'EsTc ExAm pLeK ey00', version: 'next' }),
	setupMatrixRecovery: async () => 'EsTc ExAm pLeK ey00',
	verifyMatrixIdentity: async () => verification,
	onMatrixIdentityAlert: silent,
	onMatrixWake: silent,
	login: createFakeLogin(JSON.stringify([list.userId, list.currentDeviceId])).login,
	...operations,
});

type WithFakeMatrixClientProps = Options & { children: ReactNode };

export const FakeMatrixClientProvider = ({ list, verification, operations, children }: WithFakeMatrixClientProps) => (
	<MatrixClientProvider value={createFakeMatrixClient({ list, verification, operations })}>{children}</MatrixClientProvider>
);
