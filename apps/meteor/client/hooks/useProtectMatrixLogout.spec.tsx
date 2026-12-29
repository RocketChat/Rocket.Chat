import {
	backupMatrixKeys,
	checkMatrixRecovery,
	confirmMatrixRecovery,
	readMatrixLogoutStatus,
	setupMatrixRecovery,
	type MatrixDeviceList,
} from '@rocket.chat/e2ee-matrix/MatrixClient';
import { MatrixDeviceRevokedError } from '@rocket.chat/e2ee-matrix/MatrixFailures';
import { hasMatrixKeyPending, markMatrixUse, setMatrixKeyPending } from '@rocket.chat/e2ee-matrix/MatrixUse';
import { mockAppRoot } from '@rocket.chat/mock-providers';
import { useSetModal } from '@rocket.chat/ui-contexts';
import { act, renderHook, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { removeStoredItem, setStoredItem, STORAGE_KEYS } from '../lib/sdk/storage';
import { useProtectMatrixLogout } from './useProtectMatrixLogout';

jest.mock('@rocket.chat/e2ee-matrix/MatrixClient', () => ({
	backupMatrixKeys: jest.fn(),
	checkMatrixRecovery: jest.fn(),
	confirmMatrixRecovery: jest.fn(),
	readMatrixLogoutStatus: jest.fn(),
	setupMatrixRecovery: jest.fn(),
	MatrixDeviceRevokedError: class extends Error {
		constructor(readonly identityReset: boolean) {
			super();
		}
	},
}));

const backup = { total: 3, backedUp: 3, pending: false };
const account: MatrixDeviceList = {
	userId: '@john:rc.test',
	currentDeviceId: 'WEB',
	recoveryEnabled: true,
	hasBackupKey: true,
	backupVersion: '1',
	backupState: backup,
	offlineDelivery: 'ready',
	devices: [
		{ deviceId: 'WEB', status: 'active', fingerprint: 'web' },
		{ deviceId: 'HOME', status: 'active', fingerprint: 'home' },
	],
};
const device = JSON.stringify([account.userId, account.currentDeviceId]);
const trusted = { ...account, verifiedSiblingId: 'HOME' };
const pending = { ...account, backupState: { ...backup, pending: true } };
const proof = { count: 3, etag: 'a', vault: 'vault', digest: 'digest', version: '1', total: 3 };
const readStatus = jest.mocked(readMatrixLogoutStatus);

const toast = jest.fn();

const open = (reason: 'logout' | 'reset' = 'logout') => {
	const exit = jest.fn();
	const { result } = renderHook(() => useProtectMatrixLogout(exit, reason), {
		wrapper: mockAppRoot().withToastMessageDispatch(toast).build(),
	});
	act(() => result.current());
	return exit;
};

beforeEach(() => {
	setStoredItem(STORAGE_KEYS.MATRIX_DEVICE, device);
	markMatrixUse(`rc-matrix:${device}`);
});

afterEach(() => {
	setMatrixKeyPending(device, false);
	localStorage.removeItem(`rc-matrix:${device}:used`);
	removeStoredItem(STORAGE_KEYS.MATRIX_DEVICE);
	removeStoredItem(STORAGE_KEYS.LOGIN_TOKEN);
	jest.clearAllMocks();
	readStatus.mockReset();
	jest.mocked(backupMatrixKeys).mockReset();
	jest.mocked(checkMatrixRecovery).mockReset();
	jest.mocked(confirmMatrixRecovery).mockReset();
	jest.mocked(setupMatrixRecovery).mockReset();
});

it('uses normal logout without a Matrix dialog for a live verified sibling and a complete backup', async () => {
	readStatus.mockResolvedValue(trusted);
	const exit = open();
	expect(screen.queryByTestId('matrix-logout')).not.toBeInTheDocument();
	await waitFor(() => expect(exit).toHaveBeenCalledTimes(1));
	expect(screen.queryByTestId('matrix-logout')).not.toBeInTheDocument();
	expect(backupMatrixKeys).not.toHaveBeenCalled();
});

it('does not log out a replacement login while checking a trusted sibling', async () => {
	const { promise, resolve } = Promise.withResolvers<MatrixDeviceList>();
	readStatus.mockReturnValue(promise);
	const exit = open();
	act(() => setStoredItem(STORAGE_KEYS.LOGIN_TOKEN, 'replacement'));
	await act(async () => resolve(trusted));
	expect(exit).not.toHaveBeenCalled();
	expect(screen.queryByTestId('matrix-logout')).not.toBeInTheDocument();
});

it('respects cancellation of an existing confirmation while the device check is running', async () => {
	const { promise, resolve } = Promise.withResolvers<MatrixDeviceList>();
	readStatus.mockReturnValue(promise);
	const exit = jest.fn();
	const { result } = renderHook(() => ({ logout: useProtectMatrixLogout(exit), setModal: useSetModal() }), {
		wrapper: mockAppRoot().build(),
	});
	act(() => result.current.setModal('Logout_Device'));
	act(() => result.current.logout());
	act(() => result.current.setModal(null));
	await act(async () => resolve(trusted));
	expect(exit).not.toHaveBeenCalled();
	expect(screen.queryByTestId('matrix-logout')).not.toBeInTheDocument();
});

it('does not bypass the last-device reminder if the verified sibling disappears before logout', async () => {
	readStatus.mockResolvedValueOnce(trusted).mockResolvedValue(account);
	const exit = open();
	expect(await screen.findByTestId('matrix-logout-last-device')).toHaveTextContent('Federation_Matrix_Logout_key_reminder');
	expect(screen.getByText('Federation_Matrix_Logout_question')).toBeVisible();
	expect(screen.getByRole('button', { name: 'Federation_Matrix_Logout_check_my_key' })).toBeVisible();
	expect(exit).not.toHaveBeenCalled();
	expect(screen.queryByTestId('matrix-logout-warning')).not.toBeInTheDocument();
	expect(screen.queryByTestId('matrix-logout-backup')).not.toBeInTheDocument();
	expect(screen.queryByTestId('matrix-recovery-input')).not.toBeInTheDocument();
	await userEvent.click(screen.getByTestId('matrix-logout-confirm'));
	expect(checkMatrixRecovery).not.toHaveBeenCalled();
	expect(exit).toHaveBeenCalledTimes(1);
});

it('does not treat an active, approved device alone as interactive verification', async () => {
	readStatus.mockResolvedValue({ ...account, primaryDeviceId: 'HOME' });
	const exit = open();
	await userEvent.click(await screen.findByTestId('matrix-logout-cancel'));
	expect(exit).not.toHaveBeenCalled();
});

it.each<[Partial<MatrixDeviceList>, string]>([
	[{ recoveryEnabled: undefined }, 'unconfirmed'],
	[{ backupState: undefined }, 'unconfirmed'],
	[{ backupState: { ...backup, restorePending: true } }, 'restore-pending'],
	[{ backupState: { ...backup, rotation: 'ready' } }, 'rotating'],
	[{ backupStale: true }, 'stale'],
	[{ identityChanges: [account.userId] }, 'identity-changed'],
	[{ userId: '@other:rc.test' }, 'unconfirmed'],
])('keeps the risk warning despite a trusted sibling: %j', async (changes, status) => {
	readStatus.mockResolvedValue({ ...trusted, ...changes });
	const exit = open();
	expect(await screen.findByTestId('matrix-logout-warning')).toBeVisible();
	expect(screen.getByTestId('matrix-logout-status')).toHaveAttribute('data-status', status);
	expect(screen.queryByTestId('matrix-logout-confirm')).not.toBeInTheDocument();
	expect(exit).not.toHaveBeenCalled();
});

it('does not silently exit if the backup changed during the sibling check', async () => {
	readStatus.mockResolvedValueOnce(trusted).mockResolvedValue({ ...trusted, backupVersion: '2' });
	const exit = open();
	expect(await screen.findByTestId('matrix-logout-changed')).toBeVisible();
	expect(exit).not.toHaveBeenCalled();
});

it('does not trust an inventory that returns after going offline', async () => {
	const { promise, resolve } = Promise.withResolvers<MatrixDeviceList>();
	readStatus.mockReturnValue(promise);
	const exit = open();
	const online = jest.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
	try {
		await act(async () => resolve(trusted));
		expect(await screen.findByText('Federation_Matrix_Logout_offline')).toBeVisible();
		expect(exit).not.toHaveBeenCalled();
	} finally {
		online.mockRestore();
	}
});

it('keeps an unconfirmed key visible as a risk even when the last check found a trusted sibling', async () => {
	readStatus.mockResolvedValue(trusted);
	setMatrixKeyPending(device, true);
	const exit = open();
	expect(await screen.findByText('Federation_Matrix_Recovery_key_not_saved')).toBeVisible();
	expect(screen.queryByTestId('matrix-logout-confirm')).not.toBeInTheDocument();
	expect(exit).not.toHaveBeenCalled();
});

it('keeps the last device signed in when offline delivery stops before confirmation and lets the user retry', async () => {
	readStatus
		.mockResolvedValueOnce(account)
		.mockResolvedValueOnce({ ...account, offlineDelivery: 'unavailable' })
		.mockResolvedValue(account);
	const exit = open();
	await userEvent.click(await screen.findByTestId('matrix-logout-confirm'));
	expect(await screen.findByText('Federation_Matrix_Offline_delivery_unavailable')).toBeVisible();
	expect(screen.queryByTestId('matrix-logout-confirm')).not.toBeInTheDocument();
	expect(screen.queryByTestId('matrix-logout-backup')).not.toBeInTheDocument();
	expect(screen.getByTestId('matrix-logout-anyway')).toBeEnabled();
	expect(exit).not.toHaveBeenCalled();
	await userEvent.click(screen.getByTestId('matrix-logout-refresh'));
	await userEvent.click(await screen.findByTestId('matrix-logout-confirm'));
	expect(exit).toHaveBeenCalledTimes(1);
});

it('finishes a pending backup once before offering a normal sign out', async () => {
	readStatus.mockResolvedValueOnce({ ...pending, verifiedSiblingId: 'HOME' }).mockResolvedValue(trusted);
	const exit = open();
	expect(await screen.findByTestId('matrix-logout-other-device')).toBeVisible();
	expect(backupMatrixKeys).toHaveBeenCalledTimes(1);
	expect(screen.queryByTestId('matrix-logout-warning')).not.toBeInTheDocument();
	await userEvent.click(screen.getByTestId('matrix-logout-confirm'));
	expect(exit).toHaveBeenCalledTimes(1);
});

it('allows exit during a slow backup and ignores late completion after the login ends', async () => {
	const { promise: work, resolve: finish } = Promise.withResolvers<void>();
	jest.mocked(backupMatrixKeys).mockReturnValue(work);
	readStatus.mockResolvedValue(pending);
	const exit = open();
	expect(await screen.findByText('Federation_Matrix_Logout_finishing')).toBeVisible();
	expect(screen.queryByTestId('matrix-logout-warning')).not.toBeInTheDocument();
	await userEvent.click(screen.getByTestId('matrix-logout-anyway'));
	expect(exit).toHaveBeenCalledTimes(1);
	await act(async () => finish());
	expect(readStatus).toHaveBeenCalledTimes(1);
	expect(screen.queryByTestId('matrix-logout')).not.toBeInTheDocument();
});

it('does not repeat a failed upload on refresh and accepts an explicit retry', async () => {
	readStatus.mockResolvedValue(pending);
	jest.mocked(backupMatrixKeys).mockRejectedValueOnce(new Error('interrupted'));
	const exit = open();
	expect(await screen.findByText('Federation_Matrix_Backup_error')).toBeVisible();
	expect(screen.getByTestId('matrix-logout-warning')).toBeVisible();
	await userEvent.click(screen.getByTestId('matrix-logout-refresh'));
	expect(backupMatrixKeys).toHaveBeenCalledTimes(1);
	readStatus.mockResolvedValue(account);
	await userEvent.click(screen.getByTestId('matrix-logout-backup'));
	expect(await screen.findByTestId('matrix-logout-last-device')).toBeVisible();
	expect(backupMatrixKeys).toHaveBeenCalledTimes(2);
	expect(exit).not.toHaveBeenCalled();
});

it('keeps logout unavailable while entering a saved key and clears the entry on Back', async () => {
	readStatus.mockResolvedValue(account);
	const exit = open();
	await userEvent.click(await screen.findByTestId('matrix-logout-open-check'));
	await userEvent.type(screen.getByTestId('matrix-recovery-input'), 'unfinished key');
	expect(screen.queryByTestId('matrix-logout-confirm')).not.toBeInTheDocument();
	expect(screen.queryByTestId('matrix-logout-anyway')).not.toBeInTheDocument();
	await userEvent.click(screen.getByRole('button', { name: 'Back' }));
	expect(screen.getByTestId('matrix-logout-confirm')).toBeEnabled();
	await userEvent.click(screen.getByTestId('matrix-logout-open-check'));
	expect(screen.getByTestId('matrix-recovery-input')).toHaveValue('');
	expect(checkMatrixRecovery).not.toHaveBeenCalled();
	expect(exit).not.toHaveBeenCalled();
});

it('does not proceed on a changed backup even after checking the saved key', async () => {
	readStatus.mockResolvedValue(account);
	jest.mocked(checkMatrixRecovery).mockResolvedValue(proof);
	jest.mocked(confirmMatrixRecovery).mockRejectedValue(new Error('changed'));
	const exit = open();
	await userEvent.click(await screen.findByTestId('matrix-logout-open-check'));
	await userEvent.type(screen.getByTestId('matrix-recovery-input'), 'saved key{Enter}');
	expect(await screen.findByTestId('matrix-logout-verified')).toBeVisible();
	await userEvent.click(screen.getByTestId('matrix-logout-confirm'));
	expect(confirmMatrixRecovery).toHaveBeenCalledWith(proof);
	expect(await screen.findByText('Federation_Matrix_Logout_changed')).toBeVisible();
	expect(screen.queryByTestId('matrix-logout-confirm')).not.toBeInTheDocument();
	expect(exit).not.toHaveBeenCalled();
	await userEvent.click(screen.getByTestId('matrix-logout-anyway'));
	expect(exit).toHaveBeenCalledTimes(1);
});

it('does not treat a matching key without coverage proof as safe logout', async () => {
	readStatus.mockResolvedValue(account);
	jest.mocked(checkMatrixRecovery).mockResolvedValue(undefined);
	const exit = open();
	await userEvent.click(await screen.findByTestId('matrix-logout-open-check'));
	await userEvent.type(screen.getByTestId('matrix-recovery-input'), 'saved key{Enter}');
	expect(await screen.findByText('Federation_Matrix_Logout_key_only')).toBeVisible();
	expect(screen.queryByTestId('matrix-logout-confirm')).not.toBeInTheDocument();
	expect(screen.getByTestId('matrix-logout-anyway')).toBeVisible();
	expect(exit).not.toHaveBeenCalled();
});

it('does not log out after cancellation while the final inventory is being checked', async () => {
	const { promise, resolve } = Promise.withResolvers<MatrixDeviceList>();
	readStatus.mockResolvedValueOnce(account).mockReturnValueOnce(promise);
	const exit = open();
	await userEvent.click(await screen.findByTestId('matrix-logout-confirm'));
	await userEvent.click(screen.getByTestId('matrix-logout-cancel'));
	await act(async () => resolve(account));
	expect(exit).not.toHaveBeenCalled();
	expect(screen.queryByTestId('matrix-logout')).not.toBeInTheDocument();
});

it('warns when the live backup changes during direct logout even with the same counts', async () => {
	readStatus.mockResolvedValueOnce(account).mockResolvedValue({ ...account, backupVersion: '2' });
	const exit = open();
	await userEvent.click(await screen.findByTestId('matrix-logout-confirm'));
	expect(await screen.findByText('Federation_Matrix_Logout_changed')).toBeVisible();
	expect(screen.queryByTestId('matrix-logout-confirm')).not.toBeInTheDocument();
	expect(exit).not.toHaveBeenCalled();
});

it('keeps the stronger reset warning and does not apply the reset to a replacement login', async () => {
	setStoredItem(STORAGE_KEYS.LOGIN_TOKEN, 'first');
	readStatus.mockResolvedValue({ ...account, verifiedSiblingId: 'HOME' });
	const reset = open('reset');
	expect(await screen.findByText('Federation_Matrix_Logout_reset_anyway')).toBeVisible();
	expect(screen.queryByTestId('matrix-logout-confirm')).not.toBeInTheDocument();
	act(() => setStoredItem(STORAGE_KEYS.LOGIN_TOKEN, 'replacement'));
	expect(screen.queryByTestId('matrix-logout')).not.toBeInTheDocument();
	expect(reset).not.toHaveBeenCalled();
});

it('guides the last signer through recovery setup and back to the logout decision', async () => {
	readStatus
		.mockResolvedValueOnce({ ...account, devices: [account.devices[0]], canSign: true, recoveryEnabled: false, hasBackupKey: false })
		.mockResolvedValue(account);
	jest.mocked(setupMatrixRecovery).mockResolvedValue('new key');
	const exit = open();
	expect(await screen.findByText('Federation_Matrix_Logout_keep_history')).toBeVisible();
	expect(screen.getByTestId('matrix-logout-warning')).toHaveTextContent('Federation_Matrix_Logout_no_recovery');
	expect(screen.getByTestId('matrix-logout-anyway')).toBeEnabled();
	expect(screen.queryByTestId('matrix-logout-refresh')).not.toBeInTheDocument();
	await userEvent.click(screen.getByRole('button', { name: 'Federation_Matrix_Setup_recovery' }));
	expect(await screen.findByTestId('matrix-recovery-key')).toHaveTextContent('new key');
	expect(hasMatrixKeyPending(device)).toBe(true);
	expect(screen.queryByTestId('matrix-logout-anyway')).not.toBeInTheDocument();
	await userEvent.click(screen.getByRole('button', { name: 'Federation_Matrix_Recovery_saved' }));
	expect(await screen.findByTestId('matrix-logout-last-device')).toBeVisible();
	expect(hasMatrixKeyPending(device)).toBe(false);
	expect(exit).not.toHaveBeenCalled();
	expect(checkMatrixRecovery).not.toHaveBeenCalled();
	await userEvent.click(screen.getByTestId('matrix-logout-confirm'));
	expect(exit).toHaveBeenCalledTimes(1);
});

it('offers explicit logout without setup on an unprotected device that cannot sign', async () => {
	readStatus.mockResolvedValue({ ...account, canSign: false, recoveryEnabled: false, hasBackupKey: false });
	const exit = open();
	expect(await screen.findByTestId('matrix-logout-warning')).toBeVisible();
	expect(screen.queryByTestId('matrix-logout-setup')).not.toBeInTheDocument();
	await userEvent.click(screen.getByTestId('matrix-logout-anyway'));
	expect(exit).toHaveBeenCalledTimes(1);
	expect(setupMatrixRecovery).not.toHaveBeenCalled();
});

it('keeps the risk if setup was interrupted after enabling recovery', async () => {
	readStatus.mockResolvedValueOnce({ ...account, canSign: true, recoveryEnabled: false, hasBackupKey: false }).mockResolvedValue(trusted);
	jest.mocked(setupMatrixRecovery).mockRejectedValue(new Error('interrupted'));
	const exit = open();
	await userEvent.click(await screen.findByTestId('matrix-logout-setup'));
	expect(await screen.findByTestId('matrix-logout-setup-error')).toBeVisible();
	await userEvent.click(screen.getByTestId('matrix-logout-refresh'));
	expect(await screen.findByText('Federation_Matrix_Recovery_key_not_saved')).toBeVisible();
	expect(exit).not.toHaveBeenCalled();
});

it('does not suggest a safe logout when setup finished but the one-time key was deferred', async () => {
	readStatus.mockResolvedValueOnce({ ...account, canSign: true, recoveryEnabled: false, hasBackupKey: false }).mockResolvedValue(account);
	jest.mocked(setupMatrixRecovery).mockResolvedValue('unsaved key');
	const exit = open();
	await userEvent.click(await screen.findByTestId('matrix-logout-setup'));
	await userEvent.click(await screen.findByRole('button', { name: 'Do_It_Later' }));
	expect(await screen.findByText('Federation_Matrix_Recovery_key_not_saved')).toBeVisible();
	expect(screen.queryByTestId('matrix-recovery-key')).not.toBeInTheDocument();
	expect(screen.queryByTestId('matrix-logout-confirm')).not.toBeInTheDocument();
	expect(screen.getByTestId('matrix-logout-anyway')).toBeVisible();
	await userEvent.click(screen.getByTestId('matrix-logout-refresh'));
	expect(await screen.findByText('Federation_Matrix_Recovery_key_not_saved')).toBeVisible();
	expect(screen.queryByText('unsaved key')).not.toBeInTheDocument();
	await userEvent.click(screen.getByTestId('matrix-logout-cancel'));
	readStatus.mockResolvedValue(trusted);
	const retry = open();
	expect(await screen.findByText('Federation_Matrix_Recovery_key_not_saved')).toBeVisible();
	expect(retry).not.toHaveBeenCalled();
	expect(setupMatrixRecovery).toHaveBeenCalledTimes(1);
	expect(exit).not.toHaveBeenCalled();
});

it('explains revocation if the account request retires this device before returning its error', async () => {
	setStoredItem(STORAGE_KEYS.LOGIN_TOKEN, 'first');
	readStatus.mockImplementation(async () => {
		removeStoredItem(STORAGE_KEYS.MATRIX_DEVICE);
		throw new MatrixDeviceRevokedError();
	});
	const exit = open();
	await waitFor(() => expect(toast).toHaveBeenCalledWith({ type: 'error', message: 'Federation_Matrix_Device_revoked' }));
	expect(screen.queryByTestId('matrix-logout')).not.toBeInTheDocument();
	expect(exit).not.toHaveBeenCalled();
});

it.each([
	[true, 'Federation_Matrix_Own_identity_reset'],
	[false, 'Federation_Matrix_Device_revoked'],
] as const)('explains a revoked login (identity reset: %s) without attempting backup or forcing logout', async (identityReset, message) => {
	readStatus.mockRejectedValue(new MatrixDeviceRevokedError(identityReset));
	const exit = open();
	expect(await screen.findByText(message)).toBeVisible();
	expect(screen.queryByTestId('matrix-logout-confirm')).not.toBeInTheDocument();
	expect(backupMatrixKeys).not.toHaveBeenCalled();
	expect(exit).not.toHaveBeenCalled();
});
