import type { E2EEState } from '@rocket.chat/ddp-client/e2ee';
import type { MatrixDeviceList } from '@rocket.chat/e2ee-matrix/MatrixClient';

import type { MatrixDeviceFailure } from '../devices/matrixDeviceFailure.js';

export type MatrixRecoveryAction = 'setup' | 'restore' | 'request' | 'backup' | 'verify' | 'rotate' | 'review';
export type RecoveryAction = 'save' | 'enter' | MatrixRecoveryAction;
export type RecoveryStatus = MatrixDeviceList | MatrixDeviceFailure | undefined;

export const isNativeAction = (action: RecoveryAction): action is 'save' | 'enter' => action === 'save' || action === 'enter';

export const matrixTask = (status: RecoveryStatus, unconfirmed = false): MatrixRecoveryAction | undefined => {
	if (!status) return;
	if (typeof status === 'string' || status.identityChanges?.includes(status.userId)) return 'review';

	const { currentDeviceId, devices, primaryDeviceId, recoveryEnabled, backupState, backupStale, hasBackupKey } = status;
	const current = devices.find(({ deviceId }) => deviceId === currentDeviceId);
	if (!current || recoveryEnabled === undefined) return;
	const canSign = status.canSign ?? currentDeviceId === primaryDeviceId;
	if (current.status === 'pending' || !canSign) {
		if (recoveryEnabled) return 'restore';
		if (!devices.some(({ deviceId, status }) => deviceId !== currentDeviceId && status === 'active')) return 'review';
		return current.status === 'pending' ? 'verify' : 'request';
	}

	if (!recoveryEnabled) return 'setup';
	if (backupState?.rotation) return 'rotate';
	if (backupStale || !hasBackupKey) return 'restore';
	// A generated key cannot be shown twice. An interrupted save needs an explicit replacement, not another setup.
	if (unconfirmed) return 'rotate';
	if (backupState?.restorePending) return 'restore';
	if (backupState && (backupState.retryAt !== undefined || (!backupState.pending && backupState.backedUp < backupState.total)))
		return 'backup';
};

export const isBackupComplete = (status: RecoveryStatus): boolean => {
	if (
		!status ||
		typeof status === 'string' ||
		!status.backupState ||
		!status.backupVersion ||
		!status.hasBackupKey ||
		!status.recoveryEnabled
	)
		return false;
	const { pending, backedUp, total } = status.backupState;
	return (
		!pending && backedUp === total && !matrixTask(status) && status.devices.some(({ deviceId }) => deviceId === status.currentDeviceId)
	);
};

const nativeActions: Partial<Record<E2EEState, 'save' | 'enter'>> = { SAVE_PASSWORD: 'save', ENTER_PASSWORD: 'enter' };

export const recoveryTasks = (state: E2EEState, status: RecoveryStatus, unconfirmed = false): RecoveryAction[] => {
	const native = nativeActions[state];
	const matrix = matrixTask(status, unconfirmed);
	if (!native) return matrix ? [matrix] : [];
	if (!matrix) return [native];
	if (matrix === 'review' || (native === 'save' && (matrix === 'restore' || matrix === 'verify' || matrix === 'request')))
		return [matrix, native];
	return [native, matrix];
};
