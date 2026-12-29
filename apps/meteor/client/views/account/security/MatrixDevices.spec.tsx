import {
	approveMatrixDevice,
	backupMatrixKeys,
	cancelMatrixRotation,
	commitMatrixRotation,
	listMatrixDevices,
	matrixGossip,
	recoverMatrixDevice,
	renameMatrixDevice,
	resetMatrixIdentity,
	restoreMatrixKeys,
	revokeMatrixDevice,
	rotateMatrixRecovery,
	setupMatrixRecovery,
	verifyMatrixIdentity,
} from '@rocket.chat/e2ee-matrix/MatrixClient';
import { MatrixDeviceRevokedError } from '@rocket.chat/e2ee-matrix/MatrixFailures';
import { setMatrixKeyPending } from '@rocket.chat/e2ee-matrix/MatrixUse';
import { wakeMatrix } from '@rocket.chat/e2ee-matrix/MatrixWake';
import { mockAppRoot } from '@rocket.chat/mock-providers';
import { onlineManager } from '@tanstack/react-query';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import '../../../lib/e2ee/matrixHost';
import { matrixKeyDevice } from '../../e2e/matrixKeyConfirmation';
import AccountSecurityRoute from './AccountSecurityRoute';

jest.mock('./EndToEnd', () => () => {
	throw new Error('Native encryption is disabled');
});

jest.mock('@rocket.chat/e2ee-matrix/MatrixClient', () => ({
	listMatrixDevices: jest.fn(),
	approveMatrixDevice: jest.fn(),
	revokeMatrixDevice: jest.fn(),
	renameMatrixDevice: jest.fn(),
	setupMatrixRecovery: jest.fn(),
	recoverMatrixDevice: jest.fn(),
	backupMatrixKeys: jest.fn(),
	restoreMatrixKeys: jest.fn(),
	matrixGossip: jest.fn(),
	rotateMatrixRecovery: jest.fn(),
	commitMatrixRotation: jest.fn(),
	cancelMatrixRotation: jest.fn(),
	resetMatrixIdentity: jest.fn(),
	verifyMatrixIdentity: jest.fn(),
	MatrixDeviceRevokedError: class extends Error {},
}));

const primary = { deviceId: 'original', fingerprint: 'A'.repeat(43), status: 'active' } as const;
const other = { deviceId: 'second', fingerprint: 'B'.repeat(43), status: 'pending' } as const;
const list = {
	userId: '@user:local',
	currentDeviceId: primary.deviceId,
	primaryDeviceId: primary.deviceId,
	devices: [primary, other],
	recoveryEnabled: false,
};
const renderSecurity = (hash = '') =>
	render(<AccountSecurityRoute />, {
		wrapper: mockAppRoot()
			.withJohnDoe()
			.withRouter({ getLocationHash: () => hash })
			.withPermission('access-federation')
			.withSetting('Federation_Service_Enabled', true)
			.withSetting('Federation_Service_Join_Encrypted_Rooms', true)
			.withSetting('E2E_Enable', false)
			.withSetting('Accounts_TwoFactorAuthentication_Enabled', false)
			.withSetting('Accounts_AllowPasswordChange', false)
			.build(),
	});

const idle = { received: false, requests: [], hasBackupKey: false };
const complete = { total: 4, backedUp: 4, pending: false };
const backedUp = {
	...list,
	recoveryEnabled: true,
	hasBackupKey: true,
	backupState: complete,
	backupVersion: 'active',
	offlineDelivery: 'ready' as const,
};
const replacement = { recoveryKey: 'replacement', version: 'stage-a' };
const staged = (rotation: 'preparing' | 'ready' | 'committing', rotationVersion = replacement.version) => ({
	...backedUp,
	backupState: { ...complete, rotation, rotationVersion },
});
const hint = () =>
	act(async () => {
		wakeMatrix();
		await jest.advanceTimersByTimeAsync(500);
	});

beforeEach(() => {
	jest.mocked(matrixGossip).mockResolvedValue(idle);
	jest.mocked(verifyMatrixIdentity).mockResolvedValue({ phase: 'idle', verified: false, devices: [] });
});

afterEach(() => {
	onlineManager.setOnline(true);
	setMatrixKeyPending(matrixKeyDevice(list), false);
	jest.useRealTimers();
	jest.clearAllMocks();
	jest.mocked(listMatrixDevices).mockReset();
	jest.mocked(matrixGossip).mockReset();
	jest.mocked(verifyMatrixIdentity).mockReset();
	jest.mocked(setupMatrixRecovery).mockReset();
	jest.mocked(backupMatrixKeys).mockReset();
	jest.mocked(restoreMatrixKeys).mockReset();
	jest.mocked(recoverMatrixDevice).mockReset();
	jest.mocked(rotateMatrixRecovery).mockReset();
	jest.mocked(commitMatrixRotation).mockReset();
	jest.mocked(cancelMatrixRotation).mockReset();
});

const approved = { ...other, status: 'active' } as const;
const button = (name: string) => screen.findByRole('button', { name: `Federation_Matrix_${name}` });
const click = async (name: string) => userEvent.click(await button(name));

const deviceRow = (id: string) => screen.findByRole('group', { name: id });
const details = async (id: string, user = userEvent.setup()) =>
	user.click(within(await deviceRow(id)).getByRole('button', { name: 'Details' }));
const reviewRecovery = async (user = userEvent.setup()) => user.click(await screen.findByRole('button', { name: 'Review' }));
const manageRecovery = async () => userEvent.click(await screen.findByRole('button', { name: 'Manage' }));
const expectRecoveryAction = (name: string) => {
	const row = screen.getByRole('group', { name: 'Federation_Matrix_Message_recovery' });
	expect(within(row).getByRole('button')).toHaveAccessibleName(name);
	expect(screen.queryByTestId('matrix-reset-identity')).not.toBeInTheDocument();
	expect(screen.queryByTestId('matrix-rotate-recovery')).not.toBeInTheDocument();
	expect(screen.queryByTestId('matrix-request-secrets')).not.toBeInTheDocument();
	expect(screen.queryByTestId('matrix-resume-rotation')).not.toBeInTheDocument();
	expect(screen.queryByTestId('matrix-cancel-rotation')).not.toBeInTheDocument();
	expect(screen.queryByText('Federation_Matrix_Restore_history')).not.toBeInTheDocument();
	expect(screen.queryByText('Federation_Matrix_Backup_keys')).not.toBeInTheDocument();
};

it('distinguishes identical browser names and verifies the selected device, not its name', async () => {
	const displayName = 'Chrome on macOS';
	const trusted = { ...primary, displayName, deviceId: 'RCexamplea806' };
	const pending = { ...other, displayName, deviceId: 'RCexamplea065' };
	jest.mocked(listMatrixDevices).mockResolvedValue({
		...list,
		currentDeviceId: trusted.deviceId,
		primaryDeviceId: trusted.deviceId,
		devices: [pending, trusted],
	});
	jest.mocked(verifyMatrixIdentity).mockResolvedValue({ phase: 'idle', verified: false, devices: [pending] });
	renderSecurity();
	const self = within(await deviceRow(trusted.deviceId));
	const target = within(await deviceRow(pending.deviceId));
	expect(screen.getAllByRole('group', { name: /^RCexample/ })[0]).toHaveAccessibleName(trusted.deviceId);
	expect(self.getByText(displayName)).toBeVisible();
	expect(self.getByText(/a806/)).toBeVisible();
	expect(target.getByText(displayName)).toBeVisible();
	expect(target.getByText(/a065/)).toBeVisible();
	expect(screen.queryByText(primary.fingerprint)).not.toBeInTheDocument();
	expect(screen.queryByText('Federation_Matrix_Revoke_device')).not.toBeInTheDocument();
	expect(screen.queryByText('Federation_Matrix_Reset_identity')).not.toBeInTheDocument();
	await userEvent.click(target.getByRole('button', { name: 'Verify' }));
	expect(verifyMatrixIdentity).toHaveBeenCalledWith(list.userId, { type: 'request', deviceId: pending.deviceId });
	expect(approveMatrixDevice).not.toHaveBeenCalled();
});

it('keeps a legacy device identifiable and renames only that device after saving', async () => {
	jest
		.mocked(listMatrixDevices)
		.mockResolvedValueOnce(list)
		.mockResolvedValue({
			...list,
			devices: [primary, { ...other, displayName: 'Office' }],
		});
	jest.mocked(renameMatrixDevice).mockResolvedValueOnce(undefined);
	renderSecurity();
	const row = within(await deviceRow(other.deviceId));
	expect(row.getByText('Federation_Matrix_New_browser')).toBeVisible();
	await details(other.deviceId);
	await userEvent.click(row.getByRole('button', { name: 'Federation_Matrix_Rename_device' }));
	const input = row.getByRole('textbox', { name: 'Federation_Matrix_Device_name' });
	await userEvent.type(input, '  ');
	const save = row.getByRole('button', { name: 'Save' });
	expect(save).toBeDisabled();
	await userEvent.type(input, 'Office ');
	await userEvent.click(save);
	expect(renameMatrixDevice).toHaveBeenCalledWith(other.deviceId, 'Office');
	expect(await screen.findByText('Office')).toBeVisible();
	expect(approveMatrixDevice).not.toHaveBeenCalled();
});

it('keeps the original name and editable draft on a failed rename, without changing access', async () => {
	jest.mocked(listMatrixDevices).mockResolvedValue(list);
	jest.mocked(renameMatrixDevice).mockRejectedValueOnce(new Error('private failure'));
	renderSecurity();
	await details(primary.deviceId);
	const row = within(await deviceRow(primary.deviceId));
	await userEvent.click(row.getByRole('button', { name: 'Federation_Matrix_Rename_device' }));
	const input = row.getByRole('textbox', { name: 'Federation_Matrix_Device_name' });
	await userEvent.type(input, 'Laptop');
	await userEvent.click(row.getByRole('button', { name: 'Save' }));
	expect(await row.findByText('Federation_Matrix_Device_name_error')).toBeVisible();
	expect(input).toHaveValue('Laptop');
	expect(row.getByText('Federation_Matrix_Current_device')).toBeVisible();
	expect(row.queryByText('private failure')).not.toBeInTheDocument();
	expect(row.queryByRole('button', { name: 'Verify' })).not.toBeInTheDocument();
});

it('starts setup from the recovery row and leaves reset available in current device details', async () => {
	jest.mocked(listMatrixDevices).mockResolvedValue(list);
	jest.mocked(setupMatrixRecovery).mockResolvedValueOnce('new key');
	renderSecurity();
	const row = within(await screen.findByRole('group', { name: 'Federation_Matrix_Message_recovery' }));
	expect(row.getByText('Federation_Matrix_Recovery_not_set_up')).toBeVisible();
	expect(row.getByText('Federation_Matrix_Recovery_loss')).toBeVisible();
	expect(within(await deviceRow(primary.deviceId)).getByText('Active')).toBeVisible();
	expectRecoveryAction('Federation_Matrix_Setup_recovery');
	expect(screen.queryByRole('button', { name: 'Review' })).not.toBeInTheDocument();
	await details(primary.deviceId);
	await userEvent.click(within(await deviceRow(primary.deviceId)).getByRole('button', { name: 'Federation_Matrix_Reset_identity' }));
	expect(await screen.findByText('Federation_Matrix_Reset_warning')).toBeVisible();
	await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
	expect(resetMatrixIdentity).not.toHaveBeenCalled();
	expect(setupMatrixRecovery).not.toHaveBeenCalled();
	await click('Setup_recovery');
	expect(await screen.findByTestId('matrix-recovery-key')).toHaveTextContent('new key');
	expect(setupMatrixRecovery).toHaveBeenCalledTimes(1);
});

it.each([{ currentDeviceId: other.deviceId }, { canSign: false }, { identityChanges: [list.userId] }, { recoveryEnabled: undefined }])(
	'does not offer setup when device eligibility is missing: %j',
	async (changes) => {
		jest.mocked(listMatrixDevices).mockResolvedValue({ ...list, ...changes });
		renderSecurity();
		expect(await screen.findByRole('group', { name: 'Federation_Matrix_Message_recovery' })).toBeVisible();
		expect(screen.queryByText('Federation_Matrix_Recovery_not_set_up')).not.toBeInTheDocument();
		expect(screen.queryByText('Federation_Matrix_Setup_recovery')).not.toBeInTheDocument();
	},
);

it('withdraws a healthy status as soon as the device goes offline', async () => {
	jest.mocked(matrixGossip).mockResolvedValue({ ...idle, hasBackupKey: true });
	jest.mocked(listMatrixDevices).mockResolvedValue(backedUp);
	renderSecurity();
	expect(await screen.findByTestId('matrix-backed-up')).toBeVisible();
	act(() => onlineManager.setOnline(false));
	expect(screen.getByTestId('matrix-devices-offline')).toBeVisible();
	expect(screen.queryByTestId('matrix-backed-up')).not.toBeInTheDocument();
	expect(screen.queryByRole('button', { name: 'Manage' })).not.toBeInTheDocument();
});

it('tracks an unconfirmed key for this device and keeps replacement behind Review', async () => {
	jest.mocked(matrixGossip).mockResolvedValue({ ...idle, hasBackupKey: true });
	jest.mocked(listMatrixDevices).mockResolvedValue(backedUp);
	renderSecurity();
	expect(await screen.findByTestId('matrix-backed-up')).toBeVisible();
	act(() => setMatrixKeyPending(matrixKeyDevice(list), true));
	expect(screen.queryByTestId('matrix-backed-up')).not.toBeInTheDocument();
	expect(screen.getByText('Federation_Matrix_Recovery_key_unconfirmed')).toBeVisible();
	expectRecoveryAction('Review');
	await reviewRecovery();
	expect(await button('Rotate_recovery')).toBeEnabled();
	expect(screen.queryByTestId('matrix-backed-up')).not.toBeInTheDocument();
	expect(screen.queryByText('Federation_Matrix_Setup_recovery')).not.toBeInTheDocument();
	await userEvent.click(screen.getByRole('button', { name: 'Hide' }));
	act(() => setMatrixKeyPending(matrixKeyDevice(list), false));
	expect(screen.getByTestId('matrix-backed-up')).toBeVisible();
	expectRecoveryAction('Manage');
});

it.each([
	{ backupVersion: undefined },
	{ backupState: undefined },
	{ hasBackupKey: false },
	{ canSign: false },
	{ backupStale: true },
	{ notificationPending: true },
	{ identityChanges: [list.userId] },
	{ currentDeviceId: other.deviceId },
])('does not claim healthy recovery on counts alone: %j', async (changes) => {
	jest.mocked(matrixGossip).mockResolvedValue({ ...idle, hasBackupKey: true });
	jest.mocked(listMatrixDevices).mockResolvedValue({ ...backedUp, ...changes });
	renderSecurity();
	expect(await screen.findByRole('group', { name: 'Federation_Matrix_Message_recovery' })).toBeVisible();
	expect(screen.queryByTestId('matrix-backed-up')).not.toBeInTheDocument();
	expect(screen.queryByText('Federation_Matrix_Setup_recovery')).not.toBeInTheDocument();
});

it('keeps key management behind Manage without hiding backup state', async () => {
	jest.mocked(matrixGossip).mockResolvedValue({ ...idle, hasBackupKey: true });
	jest.mocked(listMatrixDevices).mockResolvedValue(backedUp);
	renderSecurity();
	expect(await screen.findByTestId('matrix-backed-up')).toBeVisible();
	expectRecoveryAction('Manage');
	await manageRecovery();
	expect(await button('Rotate_recovery')).toBeEnabled();
	expect(await button('Reset_identity')).toBeEnabled();
	await userEvent.click(screen.getByRole('button', { name: 'Hide', expanded: true }));
	expectRecoveryAction('Manage');
});

it('distinguishes a complete history backup from receiving messages while signed out', async () => {
	jest.mocked(listMatrixDevices).mockResolvedValue({ ...backedUp, offlineDelivery: 'unavailable' });
	renderSecurity();
	expect(await screen.findByText('Federation_Matrix_Offline_delivery_unavailable')).toBeVisible();
	expect(screen.getByTestId('matrix-backup-status')).toHaveTextContent('4 / 4');
	expect(screen.queryByTestId('matrix-backed-up')).not.toBeInTheDocument();
});

it('keeps an interrupted restore visible after local upload completes and retries only after review', async () => {
	jest.mocked(matrixGossip).mockResolvedValue({ ...idle, hasBackupKey: true });
	jest.mocked(listMatrixDevices).mockResolvedValue({ ...backedUp, backupState: { ...complete, restorePending: true } });
	jest.mocked(restoreMatrixKeys).mockResolvedValueOnce(3);
	renderSecurity();
	expect(await screen.findByTestId('matrix-restore-pending')).toHaveTextContent('Federation_Matrix_Restore_pending');
	expect(screen.getByTestId('matrix-backup-status')).toHaveTextContent('4 / 4');
	expect(screen.queryByTestId('matrix-backed-up')).not.toBeInTheDocument();
	expect(screen.queryByTestId('matrix-restored')).not.toBeInTheDocument();
	expectRecoveryAction('Federation_Matrix_Restore');
	await click('Restore');
	expect(await screen.findByRole('dialog')).toHaveAccessibleName('Federation_Matrix_Restore_history');
	expect(restoreMatrixKeys).not.toHaveBeenCalled();
	jest.mocked(listMatrixDevices).mockResolvedValue(backedUp);
	await click('Restore_confirm');
	expect(await screen.findByTestId('matrix-restored')).toHaveTextContent('3');
	expect(restoreMatrixKeys).toHaveBeenCalledTimes(1);
	expect(screen.queryByTestId('matrix-restore-pending')).not.toBeInTheDocument();
});

it('keeps backup management available while a restore is pending without starting the restore', async () => {
	jest.mocked(matrixGossip).mockResolvedValue({ ...idle, hasBackupKey: true });
	jest.mocked(listMatrixDevices).mockResolvedValue({ ...backedUp, backupState: { ...complete, restorePending: true } });
	renderSecurity();
	await click('Restore');
	await userEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Manage' }));
	expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
	expect(await button('Backup_keys')).toBeEnabled();
	expect(await button('Rotate_recovery')).toBeEnabled();
	expect(await button('Reset_identity')).toBeEnabled();
	expect(restoreMatrixKeys).not.toHaveBeenCalled();
});

it('refreshes unfinished history independently of upload and clears a failed retry when another tab finishes', async () => {
	jest.useFakeTimers();
	const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
	jest.mocked(matrixGossip).mockResolvedValue({ ...idle, hasBackupKey: true });
	jest.mocked(listMatrixDevices).mockResolvedValue({ ...backedUp, backupState: { ...complete, restorePending: true } });
	jest.mocked(restoreMatrixKeys).mockRejectedValueOnce(new Error('interrupted'));
	renderSecurity();
	await user.click(await button('Restore'));
	await user.click(await button('Restore_confirm'));
	expect(await screen.findByTestId('matrix-restore-error')).toBeVisible();
	expect(screen.getByTestId('matrix-restore-pending')).toBeVisible();
	expectRecoveryAction('Review');
	jest.mocked(listMatrixDevices).mockResolvedValue(backedUp);
	await act(async () => jest.advanceTimersByTimeAsync(5000));
	expect(screen.queryByTestId('matrix-restore-pending')).not.toBeInTheDocument();
	expect(screen.queryByTestId('matrix-restore-error')).not.toBeInTheDocument();
	expect(screen.getByTestId('matrix-backed-up')).toBeVisible();
	expectRecoveryAction('Manage');
	expect(restoreMatrixKeys).toHaveBeenCalledTimes(1);
});

it('leaves the idle account and verification panel quiet between slow safety checks', async () => {
	jest.useFakeTimers();
	jest.mocked(listMatrixDevices).mockResolvedValue(list);
	renderSecurity();
	expect(await screen.findByTestId('matrix-verify')).toBeInTheDocument();
	await act(async () => jest.advanceTimersByTimeAsync(0));
	jest.clearAllMocks();
	await act(async () => jest.advanceTimersByTimeAsync(30_000));
	expect(listMatrixDevices).not.toHaveBeenCalled();
	expect(matrixGossip).not.toHaveBeenCalled();
	expect(verifyMatrixIdentity).not.toHaveBeenCalled();
});

it('coalesces hints during a pending device check without losing a later revocation', async () => {
	jest.useFakeTimers();
	const account = { ...list, currentDeviceId: other.deviceId };
	const pending = Promise.withResolvers<typeof account>();
	jest
		.mocked(listMatrixDevices)
		.mockResolvedValueOnce(account)
		.mockReturnValueOnce(pending.promise)
		.mockRejectedValue(new MatrixDeviceRevokedError());
	renderSecurity();
	expect(await screen.findByTestId('matrix-verify')).toBeInTheDocument();
	await hint();
	await hint();
	await hint();
	expect(listMatrixDevices).toHaveBeenCalledTimes(2);
	await act(async () => pending.resolve(account));
	await act(async () => jest.advanceTimersByTimeAsync(500));
	expect(screen.getByTestId('matrix-device-revoked')).toBeInTheDocument();
	expect(listMatrixDevices).toHaveBeenCalledTimes(3);
});

it('does not lose an account change while the initial inventory is loading', async () => {
	jest.useFakeTimers();
	const pending = Promise.withResolvers<typeof list>();
	jest.mocked(listMatrixDevices).mockReturnValueOnce(pending.promise).mockRejectedValue(new MatrixDeviceRevokedError());
	renderSecurity();
	await hint();
	await act(async () => pending.resolve(list));
	await act(async () => jest.advanceTimersByTimeAsync(500));
	expect(screen.getByTestId('matrix-device-revoked')).toBeInTheDocument();
});

it('collects waiting secrets as soon as a pending login is approved', async () => {
	jest.useFakeTimers();
	const account = { ...list, currentDeviceId: other.deviceId };
	const active = { ...account, devices: [primary, approved] };
	jest.mocked(listMatrixDevices).mockResolvedValueOnce(account).mockResolvedValue(active);
	jest.mocked(matrixGossip).mockResolvedValueOnce({ ...idle, received: true });
	renderSecurity();
	expect(await screen.findByText('Federation_Matrix_Device_pending')).toBeInTheDocument();
	expect(matrixGossip).not.toHaveBeenCalled();
	await hint();
	expect(screen.getByTestId('matrix-secrets-received')).toBeInTheDocument();
});

it('backs off after failed checks and recovers without a hint', async () => {
	jest.useFakeTimers();
	jest.mocked(listMatrixDevices).mockRejectedValue(new Error('offline'));
	renderSecurity();
	expect(await screen.findByTestId('matrix-devices-offline')).toBeInTheDocument();
	await act(async () => jest.advanceTimersByTimeAsync(5000));
	expect(listMatrixDevices).toHaveBeenCalledTimes(2);
	jest.mocked(listMatrixDevices).mockResolvedValue(list);
	await act(async () => jest.advanceTimersByTimeAsync(5000));
	expect(screen.getByTestId('matrix-devices-offline')).toBeInTheDocument();
	await act(async () => jest.advanceTimersByTimeAsync(5000));
	expect(screen.getByTestId('matrix-verify')).toBeInTheDocument();
});

it('reports a committed local change until the remote notification succeeds', async () => {
	jest
		.mocked(listMatrixDevices)
		.mockResolvedValueOnce({ ...list, notificationPending: true })
		.mockResolvedValue(list);
	renderSecurity();
	expect(await screen.findByText('Federation_Matrix_Notification_pending')).toBeInTheDocument();
	await click('Refresh_devices');
	await button('Setup_recovery');
	expect(screen.queryByText('Federation_Matrix_Notification_pending')).not.toBeInTheDocument();
});

it('shows the recovery key only until dismissed and lets a key holder back up and restore', async () => {
	const user = userEvent.setup();
	jest
		.mocked(listMatrixDevices)
		.mockResolvedValueOnce({ ...list, canSign: true, recoveryEnabled: false })
		.mockResolvedValue({ ...backedUp, canSign: true });
	jest.mocked(matrixGossip).mockResolvedValue({ ...idle, hasBackupKey: true });
	jest.mocked(setupMatrixRecovery).mockResolvedValueOnce('display once');
	jest.mocked(restoreMatrixKeys).mockResolvedValueOnce(7);
	renderSecurity();
	await click('Setup_recovery');
	expect(await screen.findByTestId('matrix-recovery-key')).toHaveTextContent('display once');
	await user.click(await button('Copy_recovery_key'));
	expect(await navigator.clipboard.readText()).toBe('display once');
	expect(JSON.stringify(localStorage)).not.toContain('display once');
	await click('Recovery_saved');
	expect(await screen.findByText('Federation_Matrix_Recovery_setup_complete')).toBeVisible();
	await manageRecovery();
	await click('Backup_keys');
	expect(await screen.findByTestId('matrix-backed-up')).toBeInTheDocument();
	expect(backupMatrixKeys).toHaveBeenCalledTimes(1);
	expect(screen.queryByText('display once')).not.toBeInTheDocument();
	expect(screen.queryByText('Federation_Matrix_Setup_recovery')).not.toBeInTheDocument();
	await click('Restore_history');
	expect(restoreMatrixKeys).not.toHaveBeenCalled();
	expect(await screen.findByText('Federation_Matrix_Restore_explanation')).toBeVisible();
	await click('Restore_confirm');
	expect(await screen.findByTestId('matrix-restored')).toHaveTextContent('7');
	await click('Restore_history');
	await user.click(screen.getByRole('button', { name: 'Cancel' }));
	expect(restoreMatrixKeys).toHaveBeenCalledTimes(1);
});

it('keeps the only copy of a recovery key available for manual saving when clipboard access fails', async () => {
	const user = userEvent.setup();
	jest.mocked(listMatrixDevices).mockResolvedValue(list);
	jest.mocked(setupMatrixRecovery).mockResolvedValueOnce('save this key');
	const write = jest.spyOn(navigator.clipboard, 'writeText').mockRejectedValueOnce(new Error('unavailable'));
	try {
		renderSecurity();
		await user.click(await button('Setup_recovery'));
		await user.click(await button('Copy_recovery_key'));
		expect(await screen.findByText('Federation_Matrix_Recovery_copy_failed')).toBeVisible();
		expect(screen.getByTestId('matrix-recovery-key')).toHaveTextContent('save this key');
		expect(screen.queryByText('Copied')).not.toBeInTheDocument();
		await user.click(await button('Copy_recovery_key'));
		expect(await screen.findByText('Copied')).toBeVisible();
		expect(screen.queryByText('Federation_Matrix_Recovery_copy_failed')).not.toBeInTheDocument();
	} finally {
		write.mockRestore();
	}
});

it('preserves a restore link through an unavailable inventory without offering actions until access is known', async () => {
	jest
		.mocked(listMatrixDevices)
		.mockRejectedValueOnce(new Error('offline'))
		.mockResolvedValue({
			...list,
			currentDeviceId: other.deviceId,
			recoveryEnabled: true,
			canSign: false,
		});
	renderSecurity('#matrix-restore');
	expect(await screen.findByTestId('matrix-devices-offline')).toBeVisible();
	expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
	await click('Refresh_devices');
	expect(await screen.findByTestId('matrix-recovery-input')).toBeVisible();
	expect(recoverMatrixDevice).not.toHaveBeenCalled();
});

it('discards an unsaved setup key on defer and explains how to replace it, without claiming it was saved', async () => {
	jest.mocked(listMatrixDevices).mockResolvedValueOnce(list).mockResolvedValue(backedUp);
	jest.mocked(setupMatrixRecovery).mockResolvedValueOnce('display once');
	jest.mocked(matrixGossip).mockResolvedValue({ ...idle, hasBackupKey: true });
	renderSecurity();
	await click('Setup_recovery');
	await userEvent.click(await screen.findByRole('button', { name: 'Do_It_Later' }));
	expect(await screen.findByText('Federation_Matrix_Recovery_key_not_saved')).toBeVisible();
	expect(screen.queryByTestId('matrix-recovery-key')).not.toBeInTheDocument();
	expect(screen.queryByTestId('matrix-recovery-saved')).not.toBeInTheDocument();
	expect(screen.queryByTestId('matrix-backed-up')).not.toBeInTheDocument();
	expect(setupMatrixRecovery).toHaveBeenCalledTimes(1);
	expect(rotateMatrixRecovery).not.toHaveBeenCalled();
});

it('offers rotation without redisplaying a key or repeating setup when the signing device resumes a committed setup', async () => {
	jest.mocked(listMatrixDevices).mockResolvedValue({ ...backedUp, canSign: true });
	jest.mocked(matrixGossip).mockResolvedValue({ ...idle, hasBackupKey: true });
	renderSecurity();
	await manageRecovery();
	expect(await screen.findByTestId('matrix-rotate-recovery')).toBeEnabled();
	expect(screen.getByText('Federation_Matrix_Recovery_key_not_saved')).toBeInTheDocument();
	expect(screen.queryByTestId('matrix-recovery-input')).not.toBeInTheDocument();
	expect(screen.queryByTestId('matrix-recovery-key')).not.toBeInTheDocument();
	expect(screen.queryByText('Federation_Matrix_Setup_recovery')).not.toBeInTheDocument();
	expect(setupMatrixRecovery).not.toHaveBeenCalled();
	expect(rotateMatrixRecovery).not.toHaveBeenCalled();
});

it('asks the user to check an interrupted setup before retrying instead of asking for a key', async () => {
	jest.mocked(listMatrixDevices).mockResolvedValue(list);
	jest.mocked(setupMatrixRecovery).mockRejectedValueOnce(new Error('private failure'));
	renderSecurity();
	await click('Setup_recovery');
	expect(await screen.findByTestId('matrix-setup-error')).toHaveTextContent('Federation_Matrix_Setup_interrupted');
	expect(screen.queryByText('private failure')).not.toBeInTheDocument();
	expect(screen.queryByText('Federation_Matrix_Recovery_key_not_saved')).not.toBeInTheDocument();
	expectRecoveryAction('Review');
	expect(screen.queryByText('Federation_Matrix_Setup_recovery')).not.toBeInTheDocument();
	await reviewRecovery();
	expect(screen.getByText('Federation_Matrix_Recovery_description')).toBeVisible();
	expect(await button('Setup_recovery')).toBeEnabled();
	expect(setupMatrixRecovery).toHaveBeenCalledTimes(1);
});

it('does not ask for a missing key after the setup response is lost and the backup becomes available', async () => {
	jest.mocked(listMatrixDevices).mockResolvedValueOnce(list).mockResolvedValue(backedUp);
	jest.mocked(matrixGossip).mockResolvedValue({ ...idle, hasBackupKey: true });
	jest.mocked(setupMatrixRecovery).mockRejectedValueOnce(new Error('response lost'));
	renderSecurity();
	await click('Setup_recovery');
	expect(await screen.findByText('Federation_Matrix_Review_replacement')).toBeVisible();
	expectRecoveryAction('Review');
	await reviewRecovery();
	expect(screen.queryByText('Federation_Matrix_Review_replacement')).not.toBeInTheDocument();
	expect(await screen.findByTestId('matrix-rotate-recovery')).toBeEnabled();
	expect(screen.getByText('Federation_Matrix_Recovery_key_not_saved')).toBeInTheDocument();
	expect(screen.queryByText('Federation_Matrix_Recovery_error')).not.toBeInTheDocument();
	expect(screen.queryByText('response lost')).not.toBeInTheDocument();
	expect(screen.queryByTestId('matrix-setup-error')).not.toBeInTheDocument();
	expect(screen.queryByTestId('matrix-recovery-key')).not.toBeInTheDocument();
	expect(rotateMatrixRecovery).not.toHaveBeenCalled();
});

it.each(['Invalid Matrix recovery key', 'Incorrect Matrix recovery key or damaged secret storage'])(
	'gives a saved-key action, not a network retry, for %s',
	async (reason) => {
		jest.mocked(listMatrixDevices).mockResolvedValue({ ...list, currentDeviceId: other.deviceId, recoveryEnabled: true, canSign: false });
		jest.mocked(recoverMatrixDevice).mockRejectedValueOnce(new Error(reason));
		renderSecurity('#matrix-restore');
		await userEvent.type(await screen.findByTestId('matrix-recovery-input'), 'old key');
		await click('Recover_device');
		expect(await screen.findByTestId('matrix-recovery-error')).toHaveTextContent('Federation_Matrix_Recovery_key_rejected_without_native');
		expect(screen.getByTestId('matrix-recovery-input')).toHaveValue('');
		expect(screen.queryByText(reason)).not.toBeInTheDocument();
	},
);

it('clears a rejected key without exposing errors and lets a pending login recover and approve without its primary', async () => {
	const pending = {
		...list,
		currentDeviceId: other.deviceId,
		primaryDeviceId: undefined,
		recoveryEnabled: true,
		canSign: false,
		devices: [other],
	};
	jest
		.mocked(listMatrixDevices)
		.mockResolvedValueOnce(pending)
		.mockResolvedValueOnce(pending)
		.mockResolvedValue({ ...pending, canSign: true, hasBackupKey: true, devices: [approved, { ...other, deviceId: 'third' }] });
	jest.mocked(recoverMatrixDevice).mockRejectedValueOnce(new Error('private failure')).mockResolvedValueOnce(0);
	renderSecurity();
	await click('Restore');
	const input = await screen.findByLabelText('Federation_Matrix_Recovery_key');
	expect(input).toBe(screen.getByTestId('matrix-recovery-input'));
	expect(input).toHaveAttribute('type', 'password');
	expect(await button('Recover_device')).toBeDisabled();
	expect(screen.queryByTestId('matrix-request-secrets')).not.toBeInTheDocument();
	expect(matrixGossip).not.toHaveBeenCalled();
	await userEvent.type(input, 'invalid');
	await click('Recover_device');
	expect(await screen.findByTestId('matrix-recovery-error')).toBeInTheDocument();
	expect(screen.queryByText('private failure')).not.toBeInTheDocument();
	const retry = screen.getByLabelText('Federation_Matrix_Recovery_key');
	expect(retry).toHaveValue('');
	await userEvent.type(retry, '   {Enter}');
	expect(recoverMatrixDevice).toHaveBeenCalledTimes(1);
	await userEvent.type(retry, 'test key  {Enter}');
	expect(recoverMatrixDevice).toHaveBeenLastCalledWith('test key');
	expect(await screen.findByTestId('matrix-restored')).toHaveTextContent('0');
	expect(screen.queryByTestId('matrix-recovery-input')).not.toBeInTheDocument();
	await details('third');
	expect(await button('Approve_device')).toBeInTheDocument();
	expect(screen.queryByText('Federation_Matrix_Signing_device_missing')).not.toBeInTheDocument();
});

it('offers the saved key, not verification with a missing device, after the last device signs out', async () => {
	jest.mocked(listMatrixDevices).mockResolvedValue({
		...list,
		currentDeviceId: other.deviceId,
		primaryDeviceId: undefined,
		recoveryEnabled: true,
		canSign: false,
		devices: [other],
	});
	renderSecurity();
	expect(await screen.findByText('Federation_Matrix_Recovery_last_device')).toBeVisible();
	expectRecoveryAction('Federation_Matrix_Restore');
	await click('Restore');
	expect(await screen.findByTestId('matrix-recovery-input')).toBeVisible();
	expect(screen.queryByText('Federation_Matrix_Device_pending')).not.toBeInTheDocument();
	expect(screen.queryByText('Federation_Matrix_Signing_device_missing')).not.toBeInTheDocument();
});

it('refreshes a pending login after verification without closing the verification panel', async () => {
	const account = { ...list, currentDeviceId: other.deviceId };
	jest
		.mocked(listMatrixDevices)
		.mockResolvedValueOnce(account)
		.mockResolvedValue({ ...account, devices: [primary, approved] });
	jest
		.mocked(verifyMatrixIdentity)
		.mockResolvedValueOnce({ phase: 'scanned', flowId: 'pending', verified: false, deviceId: primary.deviceId, devices: [] })
		.mockResolvedValue({ phase: 'done', verified: true, deviceId: primary.deviceId, devices: [] });
	renderSecurity();
	const panel = await screen.findByTestId('matrix-verify');
	expect(screen.getByTestId('matrix-verify-peer')).toHaveValue(list.userId);
	expect(screen.queryByTestId('matrix-signing-incomplete')).not.toBeInTheDocument();
	expect(matrixGossip).not.toHaveBeenCalled();
	await userEvent.click(await screen.findByTestId('matrix-verify-confirm'));
	expect(await screen.findByTestId('matrix-retry-signing')).toBeEnabled();
	expect(screen.getByTestId('matrix-verify')).toBe(panel);
	expect(screen.getByTestId('matrix-verify-done')).toBeInTheDocument();
	expect(screen.queryByText('Federation_Matrix_Device_pending')).not.toBeInTheDocument();
});

it('requires signing rights for approval, setup and answering requests even on the original device', async () => {
	jest.mocked(listMatrixDevices).mockResolvedValue({
		...list,
		devices: [primary, approved, { ...other, deviceId: 'third' }],
		canSign: false,
		recoveryEnabled: false,
	});
	jest.mocked(matrixGossip).mockResolvedValue({ ...idle, requests: [approved.deviceId] });
	renderSecurity();
	expect(await screen.findByText('Federation_Matrix_Backup_off')).toBeVisible();
	expectRecoveryAction('Review');
	expect(await button('Retry_signing')).toBeEnabled();
	expect(matrixGossip).not.toHaveBeenCalledWith({ type: 'request' });
	for (const action of ['Approve_device', 'Provide_secrets', 'Setup_recovery', 'Rotate_recovery']) {
		expect(screen.queryByText(`Federation_Matrix_${action}`)).not.toBeInTheDocument();
	}
});

const unsigned = { ...list, currentDeviceId: approved.deviceId, devices: [primary, approved], canSign: false };

it('updates signing readiness without a wake or another request when the transfer finishes elsewhere', async () => {
	jest.useFakeTimers();
	const waiting = { ...unsigned, signingTransferPending: true };
	jest
		.mocked(listMatrixDevices)
		.mockResolvedValueOnce(waiting)
		.mockResolvedValue({ ...unsigned, canSign: true });
	renderSecurity();
	expect(await screen.findByText('Federation_Matrix_Signing_pending')).toBeVisible();
	expect(screen.queryByTestId('matrix-retry-signing')).not.toBeInTheDocument();
	expect(screen.queryByText('Federation_Matrix_Setup_recovery')).not.toBeInTheDocument();
	await act(async () => jest.advanceTimersByTimeAsync(5000));
	expect(screen.queryByTestId('matrix-signing-incomplete')).not.toBeInTheDocument();
	expect(await button('Setup_recovery')).toBeEnabled();
	expect(matrixGossip).not.toHaveBeenCalledWith({ type: 'request' });
	expect(restoreMatrixKeys).not.toHaveBeenCalled();
});

it('offers a manual transfer after the automatic window closes and discloses a missing backup key', async () => {
	jest.useFakeTimers();
	const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
	const missing = { ...unsigned, recoveryEnabled: true, hasBackupKey: false };
	const waiting = { ...missing, signingTransferPending: true };
	jest.mocked(listMatrixDevices).mockResolvedValueOnce(waiting).mockResolvedValue(missing);
	renderSecurity();
	expect(await screen.findByText('Federation_Matrix_Signing_pending')).toBeVisible();
	await act(async () => jest.advanceTimersByTimeAsync(5000));
	expect(screen.getByText('Federation_Matrix_Signing_incomplete')).toBeVisible();
	expect(screen.getByText('Federation_Matrix_Retry_signing_backup')).toBeVisible();
	expect(matrixGossip).not.toHaveBeenCalledWith({ type: 'request' });
	await user.click(await button('Retry_signing'));
	expect(await screen.findByTestId('matrix-secrets-requested')).toBeVisible();
	expect(matrixGossip).toHaveBeenCalledWith({ type: 'request' });
	expect(matrixGossip).not.toHaveBeenCalledWith(expect.objectContaining({ type: 'provide' }));
	expect(restoreMatrixKeys).not.toHaveBeenCalled();
});

it('clears manual request instructions when a different tab finishes collecting the keys', async () => {
	jest.useFakeTimers();
	const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
	jest.mocked(listMatrixDevices).mockResolvedValue(unsigned);
	renderSecurity();
	await user.click(await button('Retry_signing'));
	expect(await screen.findByTestId('matrix-secrets-requested')).toBeVisible();
	jest.mocked(listMatrixDevices).mockResolvedValue({ ...unsigned, canSign: true });
	await hint();
	expect(screen.getByTestId('matrix-recovery-not-set-up')).toBeVisible();
	expect(screen.queryByTestId('matrix-signing-incomplete')).not.toBeInTheDocument();
	expect(screen.queryByTestId('matrix-secrets-requested')).not.toBeInTheDocument();
});

it('withdraws a signing retry as soon as the browser goes offline', async () => {
	jest.mocked(listMatrixDevices).mockResolvedValue(unsigned);
	renderSecurity();
	expect(await button('Retry_signing')).toBeEnabled();
	act(() => onlineManager.setOnline(false));
	expect(screen.getByTestId('matrix-devices-offline')).toBeVisible();
	expect(screen.queryByTestId('matrix-retry-signing')).not.toBeInTheDocument();
});

it('does not restore history when a signing-only transfer completes on a browser that already has the backup key', async () => {
	const account = { ...unsigned, recoveryEnabled: true, hasBackupKey: true };
	jest
		.mocked(listMatrixDevices)
		.mockResolvedValueOnce(account)
		.mockResolvedValue({ ...account, canSign: true });
	jest.mocked(matrixGossip).mockResolvedValueOnce({ ...idle, received: true, hasBackupKey: true });
	renderSecurity();
	expect(await screen.findByTestId('matrix-secrets-received')).toBeVisible();
	expect(screen.queryByTestId('matrix-signing-incomplete')).not.toBeInTheDocument();
	expect(restoreMatrixKeys).not.toHaveBeenCalled();
});

it.each([
	{ devices: [approved] },
	{ devices: [other, primary] },
	{ identityChanges: [list.userId] },
	{ canSign: true, recoveryEnabled: true, hasBackupKey: false },
])('does not offer a signing retry without a valid transfer opportunity: %j', async (changes) => {
	jest.mocked(listMatrixDevices).mockResolvedValue({ ...unsigned, ...changes });
	renderSecurity();
	expect(await deviceRow(approved.deviceId)).toBeVisible();
	expect(screen.queryByTestId('matrix-retry-signing')).not.toBeInTheDocument();
});

it('lets a verified sibling set up recovery, but requires an active request and confirmation to send secrets', async () => {
	const pending = { ...other, deviceId: 'third' };
	const silent = { ...approved, deviceId: 'fourth' };
	jest.mocked(listMatrixDevices).mockResolvedValue({
		...list,
		currentDeviceId: approved.deviceId,
		devices: [primary, approved, pending, silent],
		canSign: true,
		recoveryEnabled: false,
	});
	jest.mocked(matrixGossip).mockResolvedValueOnce({ ...idle, requests: [pending.deviceId, approved.deviceId, primary.deviceId] });
	renderSecurity();
	expect(await button('Setup_recovery')).toBeEnabled();
	const provide = await screen.findByTestId('matrix-provide-secrets');
	expect(provide).toHaveAccessibleName('Federation_Matrix_Provide_secrets');
	await userEvent.click(provide);
	await userEvent.click(await screen.findByRole('button', { name: 'Cancel' }));
	expect(matrixGossip).not.toHaveBeenCalledWith(expect.objectContaining({ type: 'provide' }));
	await userEvent.click(provide);
	await click('Send_secrets');
	expect(await screen.findByTestId('matrix-secrets-sent')).toBeInTheDocument();
	expect(matrixGossip).toHaveBeenCalledWith({ type: 'provide', deviceId: primary.deviceId });
	expect(screen.queryByTestId('matrix-provide-secrets')).not.toBeInTheDocument();
});

it('withdraws transfer review when the other login no longer has a live key request', async () => {
	jest.useFakeTimers();
	const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
	jest.mocked(listMatrixDevices).mockResolvedValue({ ...list, devices: [primary, approved] });
	jest
		.mocked(matrixGossip)
		.mockResolvedValueOnce({ ...idle, requests: [approved.deviceId] })
		.mockResolvedValue(idle);
	renderSecurity();
	await user.click(await screen.findByTestId('matrix-provide-secrets'));
	const review = await screen.findByRole('dialog');
	expect(within(review).getByText(approved.fingerprint)).toBeVisible();
	expect(within(review).getByText('Federation_Matrix_Provide_signing')).toBeVisible();
	await hint();
	expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
	expect(screen.queryByTestId('matrix-provide-secrets')).not.toBeInTheDocument();
	expect(matrixGossip).not.toHaveBeenCalledWith(expect.objectContaining({ type: 'provide' }));
});

it('requires a new review if the target device fingerprint changes before confirming revocation', async () => {
	jest.useFakeTimers();
	const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
	jest
		.mocked(listMatrixDevices)
		.mockResolvedValueOnce({ ...list, devices: [primary, approved] })
		.mockResolvedValue({ ...list, devices: [primary, { ...approved, fingerprint: 'C'.repeat(43) }] });
	renderSecurity();
	await details(approved.deviceId, user);
	await user.click(await button('Revoke_device'));
	expect(await screen.findByRole('dialog')).toBeVisible();
	await hint();
	expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
	expect(revokeMatrixDevice).not.toHaveBeenCalled();
	await details(approved.deviceId, user);
	expect(await button('Revoke_device')).toBeEnabled();
});

it('keeps the send receipt when the verification panel reopens an already completed QR flow', async () => {
	jest.mocked(listMatrixDevices).mockResolvedValue({ ...backedUp, devices: [primary, approved], canSign: true });
	jest
		.mocked(matrixGossip)
		.mockResolvedValueOnce({ ...idle, hasBackupKey: true, requests: [approved.deviceId] })
		.mockResolvedValue({ ...idle, hasBackupKey: true });
	renderSecurity();
	await userEvent.click(await screen.findByTestId('matrix-provide-secrets'));
	jest.mocked(verifyMatrixIdentity).mockResolvedValue({ phase: 'done', verified: true, deviceId: approved.deviceId, devices: [approved] });
	await click('Send_secrets');
	expect(await screen.findByTestId('matrix-verify-done')).toBeInTheDocument();
	expect(screen.getByTestId('matrix-secrets-sent')).toBeInTheDocument();
});

it.each([false, true])('requests a missing backup key, polls and restores on receipt (canSign: %s)', async (canSign) => {
	jest.useFakeTimers();
	const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
	const account = { ...list, currentDeviceId: approved.deviceId, devices: [primary, approved], recoveryEnabled: true };
	const missing = { ...account, canSign, hasBackupKey: false };
	jest
		.mocked(listMatrixDevices)
		.mockResolvedValueOnce(missing)
		.mockResolvedValueOnce(missing)
		.mockResolvedValue({ ...account, canSign: true, hasBackupKey: true });
	let requested = false;
	let sent = false;
	jest.mocked(matrixGossip).mockImplementation(async (action) => {
		if (action?.type === 'request') {
			requested = true;
		}
		if (requested && sent) {
			jest.mocked(matrixGossip).mockResolvedValue({ ...idle, hasBackupKey: true });
			return { ...idle, hasBackupKey: true, received: true };
		}
		return idle;
	});
	jest.mocked(restoreMatrixKeys).mockResolvedValueOnce(4);
	renderSecurity();
	expect(await screen.findByText('Federation_Matrix_Recovery_approved')).toBeVisible();
	expect(Boolean(screen.queryByTestId('matrix-signing-incomplete'))).toBe(!canSign);
	expectRecoveryAction('Federation_Matrix_Restore');
	expect(screen.queryByTestId('matrix-recovery-input')).not.toBeInTheDocument();
	await user.click(await button('Restore'));
	expect(await screen.findByTestId('matrix-recovery-input')).toBeVisible();
	expect(screen.queryByText('Federation_Matrix_Backup_keys')).not.toBeInTheDocument();
	expect(screen.queryByText('Federation_Matrix_Restore_confirm')).not.toBeInTheDocument();
	await user.click(await button('Request_secrets'));
	expect(await screen.findByTestId('matrix-secrets-requested')).toBeInTheDocument();
	expect(matrixGossip).toHaveBeenCalledWith({ type: 'request' });
	expect(restoreMatrixKeys).not.toHaveBeenCalled();
	sent = true;
	await hint();
	expect(await screen.findByTestId('matrix-restored')).toHaveTextContent('4');
	expect(restoreMatrixKeys).toHaveBeenCalledTimes(1);
	await user.click(await screen.findByRole('button', { name: 'Manage' }));
	expect(await button('Restore_history')).toBeEnabled();
});

it('retries signing without a backup and does not attempt to restore history', async () => {
	jest
		.mocked(listMatrixDevices)
		.mockResolvedValueOnce(unsigned)
		.mockResolvedValue({ ...unsigned, canSign: true });
	jest
		.mocked(matrixGossip)
		.mockResolvedValueOnce(idle)
		.mockResolvedValueOnce({ ...idle, received: true });
	renderSecurity();
	expect(await screen.findByText('Federation_Matrix_Signing_incomplete')).toBeVisible();
	expect(screen.getByText('Federation_Matrix_Retry_signing_hint')).toBeVisible();
	expect(screen.queryByText('Federation_Matrix_Retry_signing_backup')).not.toBeInTheDocument();
	expect(matrixGossip).not.toHaveBeenCalledWith({ type: 'request' });
	await click('Retry_signing');
	expect(matrixGossip).toHaveBeenCalledWith({ type: 'request' });
	expect(await screen.findByTestId('matrix-secrets-received')).toBeInTheDocument();
	expect(screen.queryByTestId('matrix-signing-incomplete')).not.toBeInTheDocument();
	expect(restoreMatrixKeys).not.toHaveBeenCalled();
	expect(await button('Setup_recovery')).toBeEnabled();
});

it('disables operations on a superseded backup and accepts a replacement via entry or request', async () => {
	const stale = { ...list, devices: [primary, approved], recoveryEnabled: true, hasBackupKey: true, backupStale: true };
	jest
		.mocked(listMatrixDevices)
		.mockResolvedValueOnce(stale)
		.mockResolvedValue({ ...stale, backupStale: false });
	jest
		.mocked(matrixGossip)
		.mockResolvedValueOnce({ ...idle, requests: [approved.deviceId] })
		.mockResolvedValue({ ...idle, hasBackupKey: true });
	jest.mocked(recoverMatrixDevice).mockResolvedValueOnce(2);
	renderSecurity();
	expect(await screen.findByTestId('matrix-backup-stale')).toBeInTheDocument();
	expectRecoveryAction('Review');
	await reviewRecovery();
	await click('Restore_history');
	expect(await button('Request_secrets')).toBeEnabled();
	for (const action of ['Backup_keys', 'Restore_confirm', 'Rotate_recovery', 'Provide_secrets', 'Setup_recovery']) {
		expect(screen.queryByText(`Federation_Matrix_${action}`)).not.toBeInTheDocument();
	}
	await userEvent.type(screen.getByTestId('matrix-recovery-input'), 'replacement');
	await click('Recover_device');
	expect(await screen.findByTestId('matrix-restored')).toHaveTextContent('2');
	expect(screen.queryByTestId('matrix-backup-stale')).not.toBeInTheDocument();
	expect(await button('Rotate_recovery')).toBeEnabled();
});

it('detects a changed backup while the account page is open', async () => {
	const account = { ...list, devices: [primary, approved], recoveryEnabled: true, hasBackupKey: true };
	jest
		.mocked(listMatrixDevices)
		.mockResolvedValueOnce(account)
		.mockResolvedValue({ ...account, hasBackupKey: false, backupStale: true });
	renderSecurity();
	expect(await screen.findByTestId('matrix-backup-stale')).toBeInTheDocument();
	expect(screen.queryByTestId('matrix-rotate-recovery')).not.toBeInTheDocument();
	await reviewRecovery();
	await click('Restore_history');
	expect(await screen.findByTestId('matrix-request-secrets')).toBeEnabled();
});

it('offers a manual restore if automatic restore fails after receiving keys', async () => {
	const account = { ...list, currentDeviceId: approved.deviceId, devices: [primary, approved], recoveryEnabled: true };
	jest
		.mocked(listMatrixDevices)
		.mockResolvedValueOnce(account)
		.mockResolvedValue({ ...account, canSign: true, hasBackupKey: true });
	jest
		.mocked(matrixGossip)
		.mockResolvedValueOnce({ ...idle, received: true, hasBackupKey: true })
		.mockResolvedValue({ ...idle, hasBackupKey: true });
	jest.mocked(restoreMatrixKeys).mockRejectedValueOnce(new Error('private failure')).mockResolvedValueOnce(3);
	renderSecurity();
	expect(await screen.findByTestId('matrix-restore-error')).toHaveTextContent('Federation_Matrix_Restore_error');
	expect(screen.queryByText('private failure')).not.toBeInTheDocument();
	expect(screen.queryByTestId('matrix-restored')).not.toBeInTheDocument();
	await reviewRecovery();
	await click('Restore_history');
	await click('Restore_confirm');
	expect(await screen.findByTestId('matrix-restored')).toHaveTextContent('3');
});

it('requires a separate saved-key confirmation to activate a replacement', async () => {
	jest.mocked(listMatrixDevices).mockResolvedValue(backedUp);
	jest.mocked(matrixGossip).mockResolvedValue({ ...idle, hasBackupKey: true });
	jest.mocked(rotateMatrixRecovery).mockResolvedValueOnce(replacement);
	renderSecurity();
	await manageRecovery();
	await click('Rotate_recovery');
	expect(await screen.findByText('Federation_Matrix_Rotate_warning')).toBeInTheDocument();
	await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
	expect(rotateMatrixRecovery).not.toHaveBeenCalled();
	await click('Rotate_recovery');
	await click('Prepare_replacement_key');
	expect(await screen.findByTestId('matrix-recovery-key')).toHaveTextContent('replacement');
	expect(rotateMatrixRecovery).toHaveBeenCalledTimes(1);
	expect(screen.queryByText('Do_It_Later')).not.toBeInTheDocument();
	expect(commitMatrixRotation).not.toHaveBeenCalled();
	await click('Confirm_saved_key');
	expect(commitMatrixRotation).not.toHaveBeenCalled();
	expect(screen.queryByTestId('matrix-recovery-key')).not.toBeInTheDocument();
	await userEvent.click(screen.getByRole('button', { name: 'Back' }));
	expect(screen.getByTestId('matrix-recovery-key')).toHaveTextContent(replacement.recoveryKey);
	await click('Confirm_saved_key');
	await click('Rotation_activate');
	expect(commitMatrixRotation).toHaveBeenCalledTimes(1);
	expect(commitMatrixRotation).toHaveBeenCalledWith(replacement.version);
	expect(await button('Backup_keys')).toBeEnabled();
	expect(screen.queryByTestId('matrix-recovery-key')).not.toBeInTheDocument();
});

it.each(['preparing', 'ready'] as const)(
	'resumes a %s replacement after reload and lets the user discard the unsaved key',
	async (rotation) => {
		jest.mocked(listMatrixDevices).mockResolvedValue(staged(rotation));
		jest.mocked(matrixGossip).mockResolvedValue({ ...idle, hasBackupKey: true });
		jest.mocked(rotateMatrixRecovery).mockResolvedValueOnce(replacement);
		renderSecurity();
		expect(await screen.findByTestId('matrix-rotation-status')).toHaveAttribute('data-rotation', rotation);
		expect(screen.queryByTestId('matrix-backed-up')).not.toBeInTheDocument();
		expect(screen.queryByTestId('matrix-rotate-recovery')).not.toBeInTheDocument();
		expect(screen.queryByTestId('matrix-commit-rotation')).not.toBeInTheDocument();
		expectRecoveryAction('Review');
		await reviewRecovery();
		await userEvent.click(screen.getByTestId('matrix-resume-rotation'));
		expect(await screen.findByTestId('matrix-recovery-key')).toHaveTextContent('replacement');
		jest.mocked(listMatrixDevices).mockResolvedValue(backedUp);
		await userEvent.click(screen.getByTestId('matrix-cancel-rotation'));
		expect(await screen.findByTestId('matrix-rotate-recovery')).toBeEnabled();
		expect(cancelMatrixRotation).toHaveBeenCalledTimes(1);
		expect(cancelMatrixRotation).toHaveBeenCalledWith(replacement.version);
		expect(commitMatrixRotation).not.toHaveBeenCalled();
		expect(screen.queryByTestId('matrix-recovery-key')).not.toBeInTheDocument();
	},
);

it.each([
	['previous', 'Federation_Matrix_Recovery_replacement_cancelled'],
	[replacement.version, 'Federation_Matrix_Rotation_complete'],
])('reports which key is active after cancelling an in-flight activation (live version %s)', async (backupVersion, expected) => {
	jest
		.mocked(listMatrixDevices)
		.mockResolvedValueOnce(staged('committing'))
		.mockResolvedValue({ ...backedUp, backupVersion });
	jest.mocked(matrixGossip).mockResolvedValue({ ...idle, hasBackupKey: true });
	renderSecurity();
	await reviewRecovery();
	await userEvent.click(await screen.findByTestId('matrix-cancel-rotation'));
	expect(await screen.findByText(expected)).toBeVisible();
	expect(screen.queryByText('Federation_Matrix_Recovery_key_not_saved')).not.toBeInTheDocument();
	expect(commitMatrixRotation).not.toHaveBeenCalled();
});

it.each([
	['matrix-commit-rotation', commitMatrixRotation],
	['matrix-cancel-rotation', cancelMatrixRotation],
] as const)('rejects %s if another tab replaces the displayed stage before the next refresh', async (action, operation) => {
	jest.mocked(listMatrixDevices).mockResolvedValue(staged('ready'));
	jest.mocked(matrixGossip).mockResolvedValue({ ...idle, hasBackupKey: true });
	jest.mocked(rotateMatrixRecovery).mockResolvedValueOnce(replacement);
	jest.mocked(operation).mockRejectedValueOnce(new Error('Matrix rotation changed'));
	renderSecurity();
	await reviewRecovery();
	await userEvent.click(await screen.findByTestId('matrix-resume-rotation'));
	expect(await screen.findByTestId('matrix-recovery-key')).toHaveTextContent(replacement.recoveryKey);
	jest.mocked(listMatrixDevices).mockResolvedValue(staged('ready', 'stage-b'));
	if (action === 'matrix-commit-rotation') await click('Confirm_saved_key');
	await userEvent.click(screen.getByTestId(action));
	expect(operation).toHaveBeenCalledWith(replacement.version);
	expect(await screen.findByTestId('matrix-rotation-error')).toHaveTextContent('Federation_Matrix_Rotation_changed');
	expect(screen.queryByText('Matrix rotation changed')).not.toBeInTheDocument();
	expect(screen.queryByTestId('matrix-recovery-key')).not.toBeInTheDocument();
	expect(screen.queryByTestId('matrix-rotation-complete')).not.toBeInTheDocument();
	await userEvent.click(screen.getByTestId('matrix-cancel-rotation'));
	expect(cancelMatrixRotation).toHaveBeenLastCalledWith('stage-b');
});

it('withdraws a displayed replacement when a different stage is also ready', async () => {
	jest.useFakeTimers();
	const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
	jest.mocked(listMatrixDevices).mockResolvedValue(staged('ready'));
	jest.mocked(matrixGossip).mockResolvedValue({ ...idle, hasBackupKey: true });
	jest.mocked(rotateMatrixRecovery).mockResolvedValueOnce(replacement);
	renderSecurity();
	await reviewRecovery(user);
	await user.click(await screen.findByTestId('matrix-resume-rotation'));
	expect(await screen.findByTestId('matrix-recovery-key')).toBeInTheDocument();
	jest.mocked(listMatrixDevices).mockResolvedValue(staged('ready', 'stage-b'));
	await hint();
	expect(screen.queryByTestId('matrix-recovery-key')).not.toBeInTheDocument();
	expect(screen.queryByTestId('matrix-commit-rotation')).not.toBeInTheDocument();
	expect(screen.getByTestId('matrix-rotation-error')).toHaveTextContent('Federation_Matrix_Rotation_changed');
	expect(commitMatrixRotation).not.toHaveBeenCalled();
	expect(cancelMatrixRotation).not.toHaveBeenCalled();
});

it('refreshes without creating a replacement when another tab cancelled the listed stage before resume', async () => {
	jest.mocked(listMatrixDevices).mockResolvedValue(staged('preparing'));
	jest.mocked(matrixGossip).mockResolvedValue({ ...idle, hasBackupKey: true });
	jest.mocked(rotateMatrixRecovery).mockRejectedValueOnce(new Error('Matrix rotation changed'));
	renderSecurity();
	await reviewRecovery();
	const resume = await screen.findByTestId('matrix-resume-rotation');
	jest.mocked(listMatrixDevices).mockResolvedValue(backedUp);
	await userEvent.click(resume);
	expect(await screen.findByTestId('matrix-rotation-error')).toHaveTextContent('Federation_Matrix_Rotation_changed');
	expect(rotateMatrixRecovery).toHaveBeenCalledWith(replacement.version);
	expect(screen.getByTestId('matrix-rotate-recovery')).toBeEnabled();
	expect(screen.queryByTestId('matrix-recovery-key')).not.toBeInTheDocument();
	expect(screen.queryByTestId('matrix-resume-rotation')).not.toBeInTheDocument();
});

it('does not display another stage that replaced the listed one while resuming', async () => {
	jest.mocked(listMatrixDevices).mockResolvedValue(staged('preparing'));
	jest.mocked(matrixGossip).mockResolvedValue({ ...idle, hasBackupKey: true });
	jest.mocked(rotateMatrixRecovery).mockResolvedValueOnce({ recoveryKey: 'different replacement', version: 'stage-b' });
	renderSecurity();
	await reviewRecovery();
	const resume = await screen.findByTestId('matrix-resume-rotation');
	jest.mocked(listMatrixDevices).mockResolvedValue(staged('ready', 'stage-b'));
	await userEvent.click(resume);
	expect(await screen.findByTestId('matrix-rotation-error')).toHaveTextContent('Federation_Matrix_Rotation_changed');
	expect(screen.queryByTestId('matrix-recovery-key')).not.toBeInTheDocument();
	expect(screen.getByTestId('matrix-resume-rotation')).toBeEnabled();
	expect(commitMatrixRotation).not.toHaveBeenCalled();
});

it('keeps an interrupted rotation resumable and never displays an unverified replacement', async () => {
	jest.mocked(listMatrixDevices).mockResolvedValue(backedUp);
	jest.mocked(matrixGossip).mockResolvedValue({ ...idle, hasBackupKey: true });
	jest.mocked(rotateMatrixRecovery).mockRejectedValueOnce(new Error('private failure'));
	renderSecurity();
	await manageRecovery();
	await click('Rotate_recovery');
	jest.mocked(listMatrixDevices).mockResolvedValue(staged('preparing'));
	await click('Prepare_replacement_key');
	expect(await screen.findByTestId('matrix-rotation-error')).toBeInTheDocument();
	expect(screen.getByTestId('matrix-resume-rotation')).toBeEnabled();
	expect(screen.getByTestId('matrix-cancel-rotation')).toBeEnabled();
	expect(screen.queryByText('private failure')).not.toBeInTheDocument();
	expect(screen.queryByTestId('matrix-recovery-key')).not.toBeInTheDocument();
	expect(screen.queryByTestId('matrix-backed-up')).not.toBeInTheDocument();
});

it('retries a confirmed commit without generating another key and offers cancellation if another device won', async () => {
	const committing = staged('committing');
	jest.mocked(listMatrixDevices).mockResolvedValue(committing);
	jest.mocked(matrixGossip).mockResolvedValue({ ...idle, hasBackupKey: true });
	jest.mocked(commitMatrixRotation).mockRejectedValueOnce(new Error('private failure'));
	renderSecurity();
	expect(await screen.findByTestId('matrix-rotation-status')).toHaveAttribute('data-rotation', 'committing');
	expect(screen.queryByTestId('matrix-backed-up')).not.toBeInTheDocument();
	await reviewRecovery();
	jest.mocked(listMatrixDevices).mockResolvedValue({ ...committing, backupStale: true });
	await userEvent.click(screen.getByTestId('matrix-resume-rotation'));
	expect(await screen.findByTestId('matrix-rotation-error')).toBeInTheDocument();
	expect(screen.getByTestId('matrix-backup-stale')).toBeInTheDocument();
	expect(screen.getByTestId('matrix-cancel-rotation')).toBeEnabled();
	expect(screen.queryByTestId('matrix-resume-rotation')).not.toBeInTheDocument();
	expect(screen.queryByTestId('matrix-backed-up')).not.toBeInTheDocument();
	expect(commitMatrixRotation).toHaveBeenCalledTimes(1);
	expect(commitMatrixRotation).toHaveBeenCalledWith(replacement.version);
	expect(rotateMatrixRecovery).not.toHaveBeenCalled();
	await userEvent.click(screen.getByTestId('matrix-cancel-rotation'));
	expect(cancelMatrixRotation).toHaveBeenCalledWith(replacement.version);
});

it('keeps a failed backup under Review until a retry succeeds', async () => {
	jest.mocked(matrixGossip).mockResolvedValue({ ...idle, hasBackupKey: true });
	jest.mocked(listMatrixDevices).mockResolvedValue(backedUp);
	jest.mocked(backupMatrixKeys).mockRejectedValueOnce(new Error('interrupted'));
	renderSecurity();
	await manageRecovery();
	await click('Backup_keys');
	expect(await screen.findByTestId('matrix-backup-error')).toBeVisible();
	await userEvent.click(screen.getByRole('button', { name: 'Hide' }));
	expectRecoveryAction('Review');
	await reviewRecovery();
	await click('Backup_keys');
	expect(await screen.findByTestId('matrix-backed-up')).toBeVisible();
	expect(backupMatrixKeys).toHaveBeenCalledTimes(2);
});

it('reports only local progress, waits out pending work and shows the retry time after a failed backup', async () => {
	jest.useFakeTimers();
	const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
	jest.mocked(matrixGossip).mockResolvedValue({ ...idle, hasBackupKey: true });
	jest.mocked(listMatrixDevices).mockResolvedValue({ ...backedUp, backupState: { ...complete, backedUp: 2 } });
	renderSecurity();
	const progress = await screen.findByTestId('matrix-backup-status');
	expect(progress).toHaveAttribute('data-status', 'incomplete');
	expect(progress).toHaveTextContent('2 / 4');
	await user.click(screen.getByRole('button', { name: 'Review' }));
	await user.click(await button('Backup_keys'));
	expect(await screen.findByTestId('matrix-backup-status')).toHaveAttribute('data-status', 'incomplete');
	expect(screen.queryByTestId('matrix-backed-up')).not.toBeInTheDocument();
	jest.mocked(listMatrixDevices).mockResolvedValue({ ...backedUp, backupState: { ...complete, pending: true } });
	await hint();
	expect(screen.getByTestId('matrix-backup-status')).toHaveAttribute('data-status', 'pending');
	expect(screen.queryByTestId('matrix-backed-up')).not.toBeInTheDocument();
	const retryAt = Date.now() + 30000;
	jest.mocked(listMatrixDevices).mockResolvedValue({ ...backedUp, backupState: { ...complete, pending: true, retryAt } });
	await hint();
	expect(screen.getByTestId('matrix-backup-status')).toHaveAttribute('data-status', 'retry');
	expect(screen.getByTestId('matrix-backup-status')).toHaveTextContent(new Date(retryAt).toLocaleTimeString());
	expect(screen.queryByTestId('matrix-backed-up')).not.toBeInTheDocument();
	await user.click(screen.getByRole('button', { name: 'Hide' }));
	expectRecoveryAction('Review');
	jest.mocked(listMatrixDevices).mockResolvedValue(backedUp);
	await hint();
	expect(screen.getByTestId('matrix-backed-up')).toBeInTheDocument();
});

it('preserves key entry through a failed poll and drops all controls if the device was revoked offline', async () => {
	jest.useFakeTimers();
	const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
	jest.mocked(listMatrixDevices).mockResolvedValue({ ...backedUp, backupStale: true });
	renderSecurity('#matrix-restore');
	const input = await screen.findByTestId('matrix-recovery-input');
	await user.type(input, 'partial');
	jest.mocked(matrixGossip).mockRejectedValue(new Error('unreachable'));
	jest.mocked(listMatrixDevices).mockRejectedValueOnce(new Error('unreachable')).mockRejectedValue(new MatrixDeviceRevokedError());
	await hint();
	expect(screen.getByTestId('matrix-devices-offline')).toBeInTheDocument();
	expect(screen.queryByTestId('matrix-reset-identity')).not.toBeInTheDocument();
	expect(screen.getByTestId('matrix-recovery-input')).toBe(input);
	expect(input).toHaveValue('partial');
	expect(screen.queryByTestId('matrix-backed-up')).not.toBeInTheDocument();
	await act(async () => {
		window.dispatchEvent(new Event('online'));
	});
	expect(screen.getByTestId('matrix-device-revoked')).toBeInTheDocument();
	expect(screen.queryByTestId('matrix-verify')).not.toBeInTheDocument();
	expect(screen.queryByTestId('matrix-recovery-input')).not.toBeInTheDocument();
	expect(screen.queryByTestId('matrix-reset-identity')).not.toBeInTheDocument();
});

it('keeps offline rotation controls disabled in Review', async () => {
	jest.useFakeTimers();
	const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
	jest.mocked(matrixGossip).mockResolvedValue({ ...idle, hasBackupKey: true });
	jest.mocked(listMatrixDevices).mockResolvedValue(staged('ready'));
	renderSecurity();
	expect(await screen.findByTestId('matrix-rotation-status')).toBeVisible();
	jest.mocked(listMatrixDevices).mockRejectedValue(new Error('offline'));
	await hint();
	expect(screen.getByTestId('matrix-devices-offline')).toBeVisible();
	expectRecoveryAction('Review');
	await reviewRecovery(user);
	expect(screen.getByTestId('matrix-resume-rotation')).toBeDisabled();
	expect(screen.getByTestId('matrix-cancel-rotation')).toBeDisabled();
	expect(screen.queryByTestId('matrix-reset-identity')).not.toBeInTheDocument();
});

it('recovers after repeated offline checks and shows a staged backup becoming ready without activating it', async () => {
	jest.useFakeTimers();
	jest.mocked(matrixGossip).mockResolvedValue({ ...idle, hasBackupKey: true });
	jest.mocked(listMatrixDevices).mockRejectedValue(new Error('unreachable'));
	renderSecurity();
	expect(await screen.findByTestId('matrix-devices-offline')).toBeInTheDocument();
	await hint();
	jest.mocked(listMatrixDevices).mockResolvedValue(staged('preparing'));
	await hint();
	expect(screen.getByTestId('matrix-rotation-status')).toHaveAttribute('data-rotation', 'preparing');
	jest.mocked(listMatrixDevices).mockResolvedValue(staged('ready'));
	await hint();
	expect(screen.getByTestId('matrix-rotation-status')).toHaveAttribute('data-rotation', 'ready');
	expect(screen.queryByTestId('matrix-recovery-key')).not.toBeInTheDocument();
	expect(screen.queryByTestId('matrix-backed-up')).not.toBeInTheDocument();
	expect(commitMatrixRotation).not.toHaveBeenCalled();
});

it('withdraws a replacement prompt if another device supersedes the backup during review', async () => {
	jest.useFakeTimers();
	const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
	const ready = staged('ready');
	jest.mocked(matrixGossip).mockResolvedValue({ ...idle, hasBackupKey: true });
	jest.mocked(listMatrixDevices).mockResolvedValue(ready);
	jest.mocked(rotateMatrixRecovery).mockResolvedValueOnce(replacement);
	renderSecurity();
	await reviewRecovery(user);
	await user.click(await screen.findByTestId('matrix-resume-rotation'));
	const key = await screen.findByTestId('matrix-recovery-key');
	await hint();
	expect(screen.getByTestId('matrix-recovery-key')).toBe(key);
	jest.mocked(listMatrixDevices).mockResolvedValue({ ...ready, backupStale: true });
	await hint();
	expect(screen.getByTestId('matrix-backup-stale')).toBeInTheDocument();
	expect(screen.queryByTestId('matrix-recovery-key')).not.toBeInTheDocument();
	expect(screen.queryByTestId('matrix-commit-rotation')).not.toBeInTheDocument();
	expect(commitMatrixRotation).not.toHaveBeenCalled();
});

it('routes each changed identity into the live verification panel and clears only a verified warning', async () => {
	jest.useFakeTimers();
	const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
	const peer = '@other:remote';
	const second = '@next:remote';
	jest.mocked(listMatrixDevices).mockResolvedValue(list);
	renderSecurity();
	const panel = await screen.findByTestId('matrix-verify');
	jest.mocked(listMatrixDevices).mockResolvedValue({ ...list, identityChanges: [peer, second] });
	await hint();
	expect(screen.getByTestId('matrix-identity-changed')).toHaveTextContent(peer);
	jest
		.mocked(verifyMatrixIdentity)
		.mockResolvedValue({ phase: 'scanned', flowId: 'replacement', verified: false, devices: [], deviceId: approved.deviceId });
	await user.click(screen.getAllByTestId('matrix-verify-changed')[0]);
	expect(screen.getByTestId('matrix-verify-peer')).toHaveValue(peer);
	expect(verifyMatrixIdentity).toHaveBeenLastCalledWith(peer, { type: 'poll' });
	await hint();
	expect(screen.getByTestId('matrix-verify')).toBe(panel);
	expect(screen.getAllByTestId('matrix-verify-changed')[1]).toBeDisabled();
	expect(screen.getByTestId('matrix-identity-changed')).toHaveTextContent(peer);
	jest.mocked(listMatrixDevices).mockResolvedValue({ ...list, identityChanges: [second] });
	jest.mocked(verifyMatrixIdentity).mockResolvedValue({ phase: 'done', verified: true, devices: [], deviceId: approved.deviceId });
	await user.click(screen.getByTestId('matrix-verify-confirm'));
	expect(await screen.findByTestId('matrix-verify-done')).toBeInTheDocument();
	expect(screen.getByTestId('matrix-identity-changed')).not.toHaveTextContent(peer);
	expect(screen.getByTestId('matrix-identity-changed')).toHaveTextContent(second);
	expect(screen.getByTestId('matrix-verify')).toBe(panel);
});

it.each([primary, other])('warns about global loss and requires confirmation before resetting from $status', async ({ deviceId }) => {
	const account = {
		...list,
		currentDeviceId: deviceId,
		recoveryEnabled: true,
		...(deviceId === other.deviceId && { primaryDeviceId: undefined, devices: [other] }),
	};
	jest
		.mocked(listMatrixDevices)
		.mockResolvedValueOnce(account)
		.mockResolvedValue({
			...list,
			currentDeviceId: deviceId,
			primaryDeviceId: deviceId,
			devices: [{ ...approved, deviceId }],
		});
	renderSecurity();
	await click('Restore');
	await click('Reset_identity');
	expect(await screen.findByText('Federation_Matrix_Reset_warning')).toBeInTheDocument();
	await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
	expect(resetMatrixIdentity).not.toHaveBeenCalled();
	await click('Restore');
	await click('Reset_identity');
	await click('Reset_identity_confirm');
	expect(resetMatrixIdentity).toHaveBeenCalledTimes(1);
	expect(await screen.findByTestId('matrix-identity-reset')).toBeInTheDocument();
	expect(await button('Setup_recovery')).toBeEnabled();
	expect(screen.queryByText('Federation_Matrix_Revoke_device')).not.toBeInTheDocument();
});

it('keeps recovery available and does not claim a reset when reauthentication fails', async () => {
	jest.mocked(listMatrixDevices).mockResolvedValue({ ...list, currentDeviceId: other.deviceId, recoveryEnabled: true });
	jest.mocked(resetMatrixIdentity).mockRejectedValueOnce(new Error('private failure'));
	renderSecurity();
	await click('Restore');
	await click('Reset_identity');
	await click('Reset_identity_confirm');
	expect(await screen.findByTestId('matrix-reset-error')).toBeInTheDocument();
	expect(screen.queryByText('private failure')).not.toBeInTheDocument();
	expect(screen.queryByTestId('matrix-identity-reset')).not.toBeInTheDocument();
	await reviewRecovery();
	await click('Restore_history');
	expect(await button('Recover_device')).toBeInTheDocument();
});

it('offers a non-destructive path from reset to recovery without authenticating a reset', async () => {
	jest.mocked(listMatrixDevices).mockResolvedValue({ ...list, currentDeviceId: other.deviceId, recoveryEnabled: true });
	renderSecurity();
	await click('Restore');
	await click('Reset_identity');
	await userEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Federation_Matrix_Restore_history' }));
	expect(await screen.findByTestId('matrix-recovery-input')).toBeVisible();
	expect(resetMatrixIdentity).not.toHaveBeenCalled();
	expect(recoverMatrixDevice).not.toHaveBeenCalled();
});

it('requires the exact fingerprint from the other browser before signing, without a native password', async () => {
	jest.mocked(verifyMatrixIdentity).mockResolvedValue({ phase: 'idle', verified: false, devices: [other] });
	jest
		.mocked(listMatrixDevices)
		.mockResolvedValueOnce(list)
		.mockResolvedValue({ ...list, devices: [primary, { ...other, status: 'active' }] });
	renderSecurity();
	await details(other.deviceId);
	const input = await screen.findByRole('textbox', { name: 'Federation_Matrix_Device_fingerprint' });
	const approve = screen.getByRole('button', { name: 'Federation_Matrix_Approve_device' });
	expect(screen.queryByText(other.fingerprint)).not.toBeInTheDocument();
	expect(approve).toBeDisabled();
	await userEvent.type(input, `${other.fingerprint} `);
	expect(approve).toBeDisabled();
	await userEvent.type(input, '{Backspace}');
	await userEvent.click(approve);
	expect(approveMatrixDevice).toHaveBeenCalledWith(other.deviceId, other.fingerprint);
	await waitFor(() => expect(screen.queryByRole('textbox', { name: 'Federation_Matrix_Device_fingerprint' })).not.toBeInTheDocument());
});

it('shows a pending login its own fingerprint and removes controls when access is revoked', async () => {
	jest
		.mocked(listMatrixDevices)
		.mockResolvedValueOnce({ ...list, currentDeviceId: other.deviceId })
		.mockRejectedValue(new MatrixDeviceRevokedError());
	renderSecurity();
	await details(other.deviceId);
	expect(await screen.findByText(other.fingerprint)).toBeInTheDocument();
	expect(screen.queryByRole('textbox', { name: 'Federation_Matrix_Device_fingerprint' })).not.toBeInTheDocument();
	expect(screen.queryByRole('button', { name: 'Federation_Matrix_Revoke_device' })).not.toBeInTheDocument();
	await userEvent.click(screen.getByRole('button', { name: 'Federation_Matrix_Refresh_devices' }));
	expect(await screen.findByText('Federation_Matrix_Device_revoked')).toBeInTheDocument();
	expect(screen.queryByText(other.fingerprint)).not.toBeInTheDocument();
	expect(screen.queryByTestId('matrix-reset-identity')).not.toBeInTheDocument();
	expect(screen.queryByTestId('matrix-verify')).not.toBeInTheDocument();
});

it('marks only the interrupted other active login and keeps its warning until the user confirms revocation', async () => {
	const current = { ...primary, interruptedRecovery: true };
	const pending = { ...other, deviceId: 'pending', interruptedRecovery: true };
	const unaffected = { ...approved, deviceId: 'unaffected' };
	const interrupted = { ...approved, interruptedRecovery: true };
	jest.mocked(listMatrixDevices).mockResolvedValue({ ...list, devices: [current, pending, unaffected, interrupted] });
	renderSecurity();
	const warning = await screen.findByTestId('matrix-interrupted-device');
	const row = screen.getByRole('group', { name: interrupted.deviceId });
	expect(row).toContainElement(warning);
	await details(interrupted.deviceId);
	const revoke = within(row).getByRole('button', { name: 'Federation_Matrix_Revoke_device' });
	await userEvent.click(revoke);
	await userEvent.click(await screen.findByRole('button', { name: 'Cancel' }));
	expect(warning).toBeVisible();
	expect(revokeMatrixDevice).not.toHaveBeenCalled();
	await userEvent.click(revoke);
	jest.mocked(listMatrixDevices).mockResolvedValue({ ...list, devices: [current, pending, unaffected] });
	await click('Revoke_access');
	expect(await screen.findByTestId('matrix-revoke-success')).toHaveTextContent(interrupted.deviceId);
	expect(revokeMatrixDevice).toHaveBeenCalledTimes(1);
	expect(revokeMatrixDevice).toHaveBeenCalledWith(interrupted.deviceId);
	expect(screen.queryByTestId('matrix-interrupted-device')).not.toBeInTheDocument();
});

it.each([primary.deviceId, undefined])('warns but allows revoking the last possible signer (original: %s)', async (primaryDeviceId) => {
	const pending = { ...other, deviceId: 'third' };
	jest.mocked(listMatrixDevices).mockResolvedValue({ ...unsigned, primaryDeviceId, devices: [approved, pending, primary] });
	renderSecurity();
	await details(primary.deviceId);
	const revoke = await screen.findByRole('button', { name: 'Federation_Matrix_Revoke_device' });
	await userEvent.click(revoke);
	expect(await screen.findByTestId('matrix-revoke-last-signer')).toHaveTextContent('Federation_Matrix_Revoke_last_signer_warning');
	expect(screen.queryByText('Federation_Matrix_Revoke_primary_warning')).not.toBeInTheDocument();
	await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
	expect(revokeMatrixDevice).not.toHaveBeenCalled();
	await userEvent.click(revoke);
	await userEvent.click(screen.getByRole('button', { name: 'Federation_Matrix_Revoke_access' }));
	expect(revokeMatrixDevice).toHaveBeenCalledWith(primary.deviceId);
	expect(await screen.findByTestId('matrix-revoke-success')).toHaveTextContent(primary.deviceId);
});

it.each([
	{ canSign: true },
	{ recoveryEnabled: true },
	{ recoveryEnabled: undefined },
	{ devices: [primary, approved, { ...approved, deviceId: 'third' }] },
])('keeps only the original device warning when the last-signer risk is not established: %j', async (changes) => {
	jest.mocked(listMatrixDevices).mockResolvedValue({ ...unsigned, ...changes });
	renderSecurity();
	await details(primary.deviceId);
	await click('Revoke_device');
	expect(await screen.findByText('Federation_Matrix_Revoke_primary_warning')).toBeVisible();
	expect(screen.queryByTestId('matrix-revoke-last-signer')).not.toBeInTheDocument();
});

it('does not treat a pending device as a possible signer', async () => {
	jest.mocked(listMatrixDevices).mockResolvedValue({ ...list, canSign: false });
	renderSecurity();
	await details(other.deviceId);
	await click('Revoke_device');
	expect(await button('Revoke_access')).toBeEnabled();
	expect(screen.queryByTestId('matrix-revoke-last-signer')).not.toBeInTheDocument();
});

it('warns that revocation may be incomplete on other servers when confirmation fails and refreshes the local list', async () => {
	jest
		.mocked(listMatrixDevices)
		.mockResolvedValueOnce(list)
		.mockResolvedValue({ ...list, devices: [primary] });
	jest.mocked(revokeMatrixDevice).mockRejectedValueOnce(new Error('delivery failed'));
	renderSecurity();
	await details(other.deviceId);
	await userEvent.click(await screen.findByRole('button', { name: 'Federation_Matrix_Revoke_device' }));
	await userEvent.click(screen.getByRole('button', { name: 'Federation_Matrix_Revoke_access' }));
	expect(await screen.findByText('Federation_Matrix_Revoke_unconfirmed')).toBeInTheDocument();
	await userEvent.click(screen.getByRole('button', { name: 'Federation_Matrix_Refresh_devices' }));
	await details(primary.deviceId);
	expect(await screen.findByText(primary.fingerprint)).toBeInTheDocument();
	expect(screen.queryByText(other.deviceId)).not.toBeInTheDocument();
});
