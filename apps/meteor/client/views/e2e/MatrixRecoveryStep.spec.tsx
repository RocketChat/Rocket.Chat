import {
	backupMatrixKeys,
	commitMatrixRotation,
	listMatrixDevices,
	matrixGossip,
	recoverMatrixDevice,
	resetMatrixIdentity,
	restoreMatrixKeys,
	rotateMatrixRecovery,
	setupMatrixRecovery,
	verifyMatrixIdentity,
} from '@rocket.chat/e2ee-matrix/MatrixClient';
import { MatrixDeviceRevokedError } from '@rocket.chat/e2ee-matrix/MatrixFailures';
import { alertMatrixIdentity } from '@rocket.chat/e2ee-matrix/MatrixIdentityAlerts';
import { MatrixLocalKeysError } from '@rocket.chat/e2ee-matrix/MatrixLocalKeys';
import { wakeMatrix } from '@rocket.chat/e2ee-matrix/MatrixWake';
import { mockAppRoot } from '@rocket.chat/mock-providers';
import { onlineManager } from '@tanstack/react-query';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { StrictMode } from 'react';

import '../../lib/e2ee/matrixHost';
import MatrixDevices from '../account/security/MatrixDevices';
import { hasUnconfirmedKey } from './matrixKeyConfirmation';
import MatrixRecoveryStep, { type MatrixRecoveryStepProps } from './MatrixRecoveryStep';

jest.mock('@rocket.chat/e2ee-matrix/MatrixClient', () => ({
	listMatrixDevices: jest.fn(),
	setupMatrixRecovery: jest.fn(),
	matrixGossip: jest.fn(),
	recoverMatrixDevice: jest.fn(),
	restoreMatrixKeys: jest.fn(),
	backupMatrixKeys: jest.fn(),
	rotateMatrixRecovery: jest.fn(),
	commitMatrixRotation: jest.fn(),
	resetMatrixIdentity: jest.fn(),
	verifyMatrixIdentity: jest.fn(),
	MatrixDeviceRevokedError: class extends Error {},
}));

const current = { deviceId: 'original', fingerprint: 'one', status: 'active' } as const;
const other = { deviceId: 'sibling', fingerprint: 'two', status: 'active' } as const;
const pending = { ...current, status: 'pending' } as const;
const list = {
	userId: '@test:local',
	currentDeviceId: current.deviceId,
	primaryDeviceId: current.deviceId,
	devices: [current],
	recoveryEnabled: false,
};
const device = JSON.stringify([list.userId, current.deviceId]);
const backup = { total: 4, backedUp: 4, pending: false };
const complete = { ...list, recoveryEnabled: true, hasBackupKey: true, backupVersion: '1', backupState: backup };
const locked = { ...complete, hasBackupKey: false, devices: [current, other] };
const idle = { received: false, requests: [], hasBackupKey: true };
const onDone = jest.fn();
const onClose = jest.fn();
const navigate = jest.fn();
const wrapper = mockAppRoot()
	.withJohnDoe()
	.withSetting('E2E_Enable', false)
	.withRouter({ navigate, buildRoutePath: () => '/account/security' })
	.build();
const open = (action: MatrixRecoveryStepProps['action']) =>
	render(
		<StrictMode>
			<MatrixRecoveryStep action={action} onDone={onDone} onClose={onClose} />
		</StrictMode>,
		{ wrapper },
	);
const click = async (label: string) => userEvent.click(await screen.findByRole('button', { name: `Federation_Matrix_${label}` }));
const check = () =>
	act(async () => {
		wakeMatrix();
		await jest.advanceTimersByTimeAsync(500);
	});

beforeEach(() => {
	jest.mocked(matrixGossip).mockResolvedValue(idle);
	jest.mocked(verifyMatrixIdentity).mockResolvedValue({ phase: 'idle', devices: [], verified: false });
	jest.mocked(listMatrixDevices).mockResolvedValue(list);
	jest.mocked(setupMatrixRecovery).mockResolvedValue('synthetic display');
});

afterEach(() => {
	jest.useRealTimers();
	onlineManager.setOnline(true);
	jest.clearAllMocks();
	jest.mocked(listMatrixDevices).mockReset();
	jest.mocked(matrixGossip).mockReset();
	jest.mocked(setupMatrixRecovery).mockReset();
	jest.mocked(restoreMatrixKeys).mockReset();
	jest.mocked(recoverMatrixDevice).mockReset();
	jest.mocked(backupMatrixKeys).mockReset();
	jest.mocked(rotateMatrixRecovery).mockReset();
	jest.mocked(commitMatrixRotation).mockReset();
	localStorage.removeItem(`rc-matrix:${device}:unconfirmed-key`);
});

it('stops setup when a local key is lost after the initial inventory', async () => {
	jest.mocked(setupMatrixRecovery).mockRejectedValueOnce(new MatrixLocalKeysError());
	open('setup');
	expect(await screen.findByText('Federation_Matrix_Local_keys_missing')).toBeVisible();
	expect(screen.queryByTestId('matrix-recovery-key')).not.toBeInTheDocument();
	expect(screen.queryByTestId('matrix-setup-error')).not.toBeInTheDocument();
	expect(screen.queryByTestId('matrix-devices-offline')).not.toBeInTheDocument();
	expect(onDone).not.toHaveBeenCalled();
});

it('creates once, persists only an account-scoped reminder and completes only on explicit save', async () => {
	open('setup');
	expect(await screen.findByTestId('matrix-recovery-key')).toHaveTextContent('synthetic display');
	expect(screen.queryByText('Federation_Matrix_Recovery_distinct')).not.toBeInTheDocument();
	expect(setupMatrixRecovery).toHaveBeenCalledTimes(1);
	expect(hasUnconfirmedKey(device)).toBe(true);
	expect(hasUnconfirmedKey(JSON.stringify([list.userId, other.deviceId]))).toBe(false);
	expect(JSON.stringify([localStorage, sessionStorage])).not.toContain('synthetic display');
	expect(onDone).not.toHaveBeenCalled();
	await click('Recovery_saved');
	expect(hasUnconfirmedKey(device)).toBe(false);
	expect(onDone).toHaveBeenCalledTimes(1);
	expect(onClose).not.toHaveBeenCalled();
});

it('does not repeat setup when reopening after deferral or use rotation as an implicit retry', async () => {
	const { unmount } = open('setup');
	await userEvent.click(await screen.findByRole('button', { name: 'Do_It_Later' }));
	expect(onClose).toHaveBeenCalledTimes(1);
	unmount();
	jest.mocked(listMatrixDevices).mockResolvedValue(complete);
	open('setup');
	expect(await screen.findByText('Federation_Matrix_Recovery_key_not_saved')).toBeVisible();
	expect(screen.queryByTestId('matrix-recovery-key')).not.toBeInTheDocument();
	expect(hasUnconfirmedKey(device)).toBe(true);
	expect(setupMatrixRecovery).toHaveBeenCalledTimes(1);
	expect(rotateMatrixRecovery).not.toHaveBeenCalled();
	expect(onDone).not.toHaveBeenCalled();
});

it('records a possibly committed setup even if Account Security closes before the response', async () => {
	const operation = Promise.withResolvers<string>();
	jest.mocked(setupMatrixRecovery).mockReturnValueOnce(operation.promise);
	const { unmount } = render(<MatrixDevices />, { wrapper });
	await click('Setup_recovery');
	unmount();
	expect(hasUnconfirmedKey(device)).toBe(true);
	await act(async () => operation.resolve('synthetic late response'));
	expect(screen.queryByTestId('matrix-recovery-key')).not.toBeInTheDocument();
	expect(JSON.stringify(localStorage)).not.toContain('synthetic late response');
});

it('keeps the reminder on lost setup responses and clears it only when the replacement is committed', async () => {
	jest.mocked(listMatrixDevices).mockResolvedValueOnce(list).mockResolvedValue(complete);
	jest.mocked(setupMatrixRecovery).mockRejectedValueOnce(new Error('interrupted'));
	jest.mocked(rotateMatrixRecovery).mockResolvedValueOnce({ recoveryKey: 'synthetic replacement', version: 'next' });
	const commit = Promise.withResolvers<void>();
	jest.mocked(commitMatrixRotation).mockReturnValueOnce(commit.promise);
	render(<MatrixDevices />, { wrapper });
	await click('Setup_recovery');
	await userEvent.click(await screen.findByRole('button', { name: 'Review' }));
	await click('Rotate_recovery');
	await click('Prepare_replacement_key');
	await click('Confirm_saved_key');
	await click('Rotation_activate');
	expect(hasUnconfirmedKey(device)).toBe(true);
	await act(async () => commit.resolve());
	expect(await screen.findByTestId('matrix-rotation-complete')).toBeVisible();
	expect(hasUnconfirmedKey(device)).toBe(false);
});

it('immediately blocks acknowledgement after disconnect and discards the key on an identity alert, even while offline', async () => {
	open('setup');
	expect(await screen.findByTestId('matrix-recovery-key')).toBeVisible();
	act(() => onlineManager.setOnline(false));
	expect(screen.getByRole('button', { name: 'Federation_Matrix_Recovery_saved' })).toBeDisabled();
	act(() => alertMatrixIdentity('reset'));
	expect(screen.queryByTestId('matrix-recovery-key')).not.toBeInTheDocument();
	expect(screen.getByTestId('matrix-device-revoked')).toBeVisible();
	expect(onDone).not.toHaveBeenCalled();
});

it('prevents a second open from starting setup while the first response is pending', async () => {
	const operation = Promise.withResolvers<string>();
	jest.mocked(setupMatrixRecovery).mockReturnValueOnce(operation.promise);
	const { unmount } = open('setup');
	await waitFor(() => expect(setupMatrixRecovery).toHaveBeenCalledTimes(1));
	unmount();
	open('setup');
	expect(await screen.findByTestId('matrix-setup-error')).toBeVisible();
	expect(setupMatrixRecovery).toHaveBeenCalledTimes(1);
	await act(async () => operation.resolve('synthetic late response'));
	expect(screen.queryByTestId('matrix-recovery-key')).not.toBeInTheDocument();
	expect(hasUnconfirmedKey(device)).toBe(true);
});

it('resolves a rotation link to a warning, not an automatic replacement', async () => {
	jest.mocked(listMatrixDevices).mockResolvedValue(complete);
	render(<MatrixDevices />, {
		wrapper: mockAppRoot()
			.withJohnDoe()
			.withRouter({ getLocationHash: () => '#matrix-rotate' })
			.build(),
	});
	expect(await screen.findByText('Federation_Matrix_Rotate_warning')).toBeVisible();
	await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
	expect(rotateMatrixRecovery).not.toHaveBeenCalled();
	expect(resetMatrixIdentity).not.toHaveBeenCalled();
});

it.each(['revoked', 'changed', 'replaced', 'stale'])('blocks offline acknowledgement and withdraws a %s device key', async (reason) => {
	jest.useFakeTimers();
	open('setup');
	expect(await screen.findByTestId('matrix-recovery-key')).toBeVisible();
	jest.mocked(listMatrixDevices).mockRejectedValueOnce(new Error('unreachable'));
	await check();
	expect(screen.getByTestId('matrix-devices-offline')).toBeVisible();
	expect(screen.getByRole('button', { name: 'Federation_Matrix_Recovery_saved' })).toBeDisabled();
	if (reason === 'revoked') jest.mocked(listMatrixDevices).mockRejectedValue(new MatrixDeviceRevokedError());
	if (reason === 'changed') jest.mocked(listMatrixDevices).mockResolvedValue({ ...complete, identityChanges: [list.userId] });
	if (reason === 'replaced')
		jest.mocked(listMatrixDevices).mockResolvedValue({ ...complete, currentDeviceId: other.deviceId, devices: [other] });
	if (reason === 'stale') jest.mocked(listMatrixDevices).mockResolvedValue({ ...complete, backupStale: true });
	await check();
	expect(screen.queryByTestId('matrix-recovery-key')).not.toBeInTheDocument();
	expect(hasUnconfirmedKey(device)).toBe(true);
	expect(onDone).not.toHaveBeenCalled();
});

it('allows a pending login to verify instead, rejects a bad saved key and then restores', async () => {
	jest.mocked(listMatrixDevices).mockResolvedValue({ ...locked, devices: [pending, other] });
	jest.mocked(recoverMatrixDevice).mockRejectedValueOnce(new Error('Invalid Matrix recovery key')).mockResolvedValueOnce(0);
	open('restore');
	const verify = await screen.findByRole('link', { name: 'Federation_Matrix_Access_verify' });
	expect(verify).toHaveAttribute('href', '/account/security#matrix-verify');
	expect(screen.queryByTestId('matrix-request-secrets')).not.toBeInTheDocument();
	await userEvent.type(screen.getByTestId('matrix-recovery-input'), 'wrong{Enter}');
	expect(await screen.findByTestId('matrix-recovery-error')).toHaveTextContent('Federation_Matrix_Recovery_key_rejected_without_native');
	expect(screen.getByText('Federation_Matrix_Recovery_hint_without_native')).toBeVisible();
	expect(screen.getByTestId('matrix-recovery-input')).toHaveValue('');
	expect(onDone).not.toHaveBeenCalled();
	jest.mocked(listMatrixDevices).mockResolvedValue(complete);
	await userEvent.type(screen.getByTestId('matrix-recovery-input'), 'valid{Enter}');
	await waitFor(() => expect(onDone).toHaveBeenCalledTimes(1));
	expect(recoverMatrixDevice).toHaveBeenLastCalledWith('valid');
});

it.each(['restore', 'request'] as const)('requests from an active device and waits for receipt, not just sending (%s)', async (action) => {
	jest.useFakeTimers();
	const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
	jest.mocked(listMatrixDevices).mockResolvedValue(action === 'restore' ? locked : { ...list, canSign: false, devices: [current, other] });
	jest.mocked(matrixGossip).mockResolvedValue({ ...idle, hasBackupKey: false });
	open(action);
	if (action === 'restore') await user.click(await screen.findByTestId('matrix-request-secrets'));
	expect(await screen.findByTestId('matrix-secrets-requested')).toBeVisible();
	expect(matrixGossip).toHaveBeenCalledWith({ type: 'request' });
	expect(onDone).not.toHaveBeenCalled();
	jest
		.mocked(matrixGossip)
		.mockResolvedValueOnce({ ...idle, received: true })
		.mockResolvedValue(idle);
	jest.mocked(restoreMatrixKeys).mockResolvedValueOnce(2);
	jest.mocked(listMatrixDevices).mockResolvedValue(complete);
	await check();
	expect(restoreMatrixKeys).toHaveBeenCalledTimes(1);
	expect(onDone).toHaveBeenCalledTimes(1);
});

it('waits for confirmation before retrying an interrupted restore with the local backup key', async () => {
	jest.mocked(listMatrixDevices).mockResolvedValue({ ...complete, backupState: { ...backup, restorePending: true } });
	jest.mocked(restoreMatrixKeys).mockResolvedValueOnce(3);
	open('restore');
	expect(await screen.findByText('Federation_Matrix_Restore_explanation')).toBeVisible();
	expect(restoreMatrixKeys).not.toHaveBeenCalled();
	jest.mocked(listMatrixDevices).mockResolvedValue(complete);
	await click('Restore_confirm');
	await waitFor(() => expect(onDone).toHaveBeenCalledTimes(1));
	expect(restoreMatrixKeys).toHaveBeenCalledTimes(1);
});

it('shows a backup failure without completing and checks counts again after retry', async () => {
	jest.mocked(listMatrixDevices).mockResolvedValue({ ...complete, backupState: { ...backup, backedUp: 1 } });
	jest.mocked(backupMatrixKeys).mockRejectedValueOnce(new Error('failure')).mockResolvedValueOnce(undefined);
	open('backup');
	expect(await screen.findByTestId('matrix-backup-error')).toBeVisible();
	expect(onDone).not.toHaveBeenCalled();
	jest.mocked(listMatrixDevices).mockResolvedValue(complete);
	await click('Backup_keys');
	await waitFor(() => expect(onDone).toHaveBeenCalledTimes(1));
	expect(backupMatrixKeys).toHaveBeenCalledTimes(2);
});

it.each([
	['verify', 'verify'],
	['rotate', 'rotate'],
	['review', 'devices'],
] as const)('opens the %s panel without a mutation', async (action, hash) => {
	open(action);
	await waitFor(() => expect(navigate).toHaveBeenCalledWith(`/account/security#matrix-${hash}`));
	expect(onClose).toHaveBeenCalledTimes(1);
	expect(onDone).not.toHaveBeenCalled();
	expect(rotateMatrixRecovery).not.toHaveBeenCalled();
	expect(resetMatrixIdentity).not.toHaveBeenCalled();
	expect(listMatrixDevices).not.toHaveBeenCalled();
});
