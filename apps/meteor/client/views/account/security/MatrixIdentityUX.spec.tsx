import {
	inspectMatrixRoom,
	listMatrixDevices,
	readMatrixDeviceStatus,
	readMatrixLogoutStatus,
	verifyMatrixIdentity,
} from '@rocket.chat/e2ee-matrix/MatrixClient';
import { MatrixDeviceRevokedError } from '@rocket.chat/e2ee-matrix/MatrixFailures';
import { MatrixLocalKeysError } from '@rocket.chat/e2ee-matrix/MatrixLocalKeys';
import { mockAppRoot } from '@rocket.chat/mock-providers';

import '../../../lib/e2ee/matrixHost';
import MatrixDevices from '@rocket.chat/ui-e2ee/devices/MatrixDevices';
import MatrixLogoutModal from '@rocket.chat/ui-e2ee/logout/MatrixLogoutModal';
import { render, renderHook, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { createFakeRoom } from '../../../../tests/mocks/data';
import { withMatrixClient } from '../../../lib/e2ee/tests/withMatrixClient';
import { removeStoredItem, setStoredItem, STORAGE_KEYS } from '../../../lib/sdk/storage';
import MatrixEncryptionDetails from '../../room/Header/icons/MatrixEncryptionDetails';
import { useMatrixIdentityAlert } from '../../root/hooks/loggedIn/useMatrixIdentityAlert';

const mockLogout = jest.fn();
const mockToast = jest.fn();
jest.mock('@rocket.chat/ui-contexts', () => ({
	...jest.requireActual('@rocket.chat/ui-contexts'),
	useLogout: () => mockLogout,
	useToastMessageDispatch: () => mockToast,
}));
jest.mock('@rocket.chat/e2ee-matrix/MatrixClient', () => ({
	listMatrixDevices: jest.fn(),
	readMatrixDeviceStatus: jest.fn(),
	readMatrixLogoutStatus: jest.fn(),
	inspectMatrixRoom: jest.fn(),
	verifyMatrixIdentity: jest.fn(),
	MatrixDeviceRevokedError: class extends Error {},
}));

const userId = '@me:local';
const current = { deviceId: 'NEW', status: 'pending', fingerprint: 'A'.repeat(43) } as const;
const sibling = { deviceId: 'HOME', status: 'active', fingerprint: 'B'.repeat(43) } as const;
const list = { userId, primaryDeviceId: sibling.deviceId, currentDeviceId: current.deviceId, devices: [current, sibling] };
const wrapper = mockAppRoot().wrap(withMatrixClient).withJohnDoe().build();

afterEach(() => {
	removeStoredItem(STORAGE_KEYS.MATRIX_DEVICE);
	jest.clearAllMocks();
});

it('alerts a signed-in tab when the crypto owner detects my changed keys but not for a peer or a different login', () => {
	const account = JSON.stringify([userId, current.deviceId]);
	setStoredItem(STORAGE_KEYS.MATRIX_DEVICE, account);
	const { unmount } = renderHook(useMatrixIdentityAlert, { wrapper });
	const announce = (device: string, user: string, newValue = '1') =>
		window.dispatchEvent(
			new StorageEvent('storage', {
				key: `rc-matrix:${device}:changed:${user}`,
				newValue,
			}),
		);
	announce(account, '@other:remote');
	announce(JSON.stringify([userId, sibling.deviceId]), userId);
	expect(mockToast).not.toHaveBeenCalled();
	announce(account, userId);
	expect(mockToast).toHaveBeenCalledWith({ type: 'error', message: 'Federation_Matrix_Own_identity_changed' });
	removeStoredItem(STORAGE_KEYS.MATRIX_DEVICE);
	announce(account, userId, 'reset');
	expect(mockToast).toHaveBeenLastCalledWith({ type: 'error', message: 'Federation_Matrix_Own_identity_reset' });
	unmount();
	announce(account, userId);
	expect(mockToast).toHaveBeenCalledTimes(2);
});

it('offers a new login for missing local device keys without claiming revocation or forcing sign-out', async () => {
	jest.mocked(listMatrixDevices).mockRejectedValueOnce(new MatrixLocalKeysError());
	render(<MatrixDevices />, { wrapper });
	expect(await screen.findByText('Federation_Matrix_Local_keys_missing')).toBeVisible();
	expect(screen.queryByTestId('matrix-device-revoked')).not.toBeInTheDocument();
	expect(screen.queryByTestId('matrix-devices-offline')).not.toBeInTheDocument();
	expect(screen.queryByTestId('matrix-reset-identity')).not.toBeInTheDocument();
	expect(verifyMatrixIdentity).not.toHaveBeenCalled();
	expect(mockLogout).not.toHaveBeenCalled();
	await userEvent.click(screen.getByRole('button', { name: 'Federation_Matrix_Sign_out_to_verify' }));
	expect(mockLogout).toHaveBeenCalledTimes(1);
});

it('warns about missing local keys and waits for explicit sign-out instead of offering recovery on the damaged device', async () => {
	const device = JSON.stringify([userId, current.deviceId]);
	setStoredItem(STORAGE_KEYS.MATRIX_DEVICE, device);
	jest.mocked(readMatrixLogoutStatus).mockRejectedValueOnce(new MatrixLocalKeysError());
	const onExit = jest.fn();
	render(<MatrixLogoutModal device={device} reset={false} onCancel={jest.fn()} onExit={onExit} />, { wrapper });
	expect(await screen.findByText('Federation_Matrix_Local_keys_missing')).toBeVisible();
	expect(screen.getByTestId('matrix-logout-warning')).toBeVisible();
	expect(screen.queryByText('Federation_Matrix_Device_revoked')).not.toBeInTheDocument();
	expect(screen.queryByTestId('matrix-logout-open-check')).not.toBeInTheDocument();
	expect(screen.queryByTestId('matrix-logout-refresh')).not.toBeInTheDocument();
	expect(screen.queryByTestId('matrix-logout-confirm')).not.toBeInTheDocument();
	expect(onExit).not.toHaveBeenCalled();
	await userEvent.click(screen.getByTestId('matrix-logout-anyway'));
	expect(onExit).toHaveBeenCalledTimes(1);
});

it('directs logout to Matrix devices instead of offering a key check while my signing identity is changing', async () => {
	const device = JSON.stringify([userId, sibling.deviceId]);
	setStoredItem(STORAGE_KEYS.MATRIX_DEVICE, device);
	jest.mocked(readMatrixLogoutStatus).mockResolvedValue({
		...list,
		currentDeviceId: sibling.deviceId,
		identityChanges: [userId],
		recoveryEnabled: true,
		hasBackupKey: true,
		backupState: { backedUp: 4, total: 4, pending: false },
	});
	const onCancel = jest.fn();
	const onExit = jest.fn();
	render(<MatrixLogoutModal device={device} reset={false} onCancel={onCancel} onExit={onExit} />, {
		wrapper: mockAppRoot().wrap(withMatrixClient).build(),
	});
	expect(await screen.findByText('Federation_Matrix_Own_identity_changed')).toBeVisible();
	expect(screen.queryByTestId('matrix-logout-check')).not.toBeInTheDocument();
	expect(screen.queryByTestId('matrix-logout-backup')).not.toBeInTheDocument();
	expect(screen.queryByText('Federation_Matrix_Logout_ready')).not.toBeInTheDocument();
	const manage = screen.getByRole('link', { name: 'Federation_Matrix_Devices' });
	expect(manage).toHaveAttribute('href', '/account/security#matrix-devices');
	manage.addEventListener('click', (event) => event.preventDefault());
	await userEvent.click(manage);
	expect(onCancel).toHaveBeenCalledTimes(1);
	expect(onExit).not.toHaveBeenCalled();
});

it('offers the correct re-login action in room details after an identity reset', async () => {
	jest.mocked(readMatrixDeviceStatus).mockRejectedValue(Object.assign(new MatrixDeviceRevokedError(), { identityReset: true }));
	render(<MatrixEncryptionDetails room={createFakeRoom({ t: 'd', federated: true })} />, { wrapper });
	expect(await screen.findByRole('button', { name: 'Federation_Matrix_Sign_out_to_verify' })).toBeVisible();
	expect(inspectMatrixRoom).not.toHaveBeenCalled();
});

it('separates my changed keys from a peer warning and starts verification with my trusted device', async () => {
	const user = userEvent.setup();
	jest.mocked(listMatrixDevices).mockResolvedValue({ ...list, identityChanges: [userId, '@other:remote'] });
	jest.mocked(verifyMatrixIdentity).mockResolvedValue({ phase: 'idle', devices: [sibling], verified: false });
	render(<MatrixDevices />, { wrapper });
	const own = await screen.findByTestId('matrix-own-identity-changed');
	expect(own).toHaveTextContent('Federation_Matrix_Own_identity_changed');
	expect(screen.getByTestId('matrix-identity-changed')).not.toHaveTextContent(userId);
	await user.click(screen.getByTestId('matrix-verify-changed'));
	expect(screen.getByTestId('matrix-verify-peer')).toHaveValue('@other:remote');
	expect(screen.getByTestId('matrix-verify-peer')).toBeDisabled();
	expect(verifyMatrixIdentity).toHaveBeenLastCalledWith('@other:remote', { type: 'poll' });
	await user.click(within(own).getByRole('button', { name: 'Federation_Matrix_Verify_again' }));
	expect(screen.getByTestId('matrix-verify-peer')).toHaveValue(userId);
	expect(screen.getByTestId('matrix-verify-peer')).toBeDisabled();
	expect(verifyMatrixIdentity).toHaveBeenLastCalledWith(userId, { type: 'poll' });
	expect(own).toBeVisible();
	await user.click(await screen.findByTestId('matrix-verify-request'));
	expect(verifyMatrixIdentity).toHaveBeenLastCalledWith(userId, { type: 'request', deviceId: sibling.deviceId });
});

it('guides a reset-revoked login to sign in again without trying to verify a retired device or forcing logout', async () => {
	jest.mocked(listMatrixDevices).mockRejectedValue(Object.assign(new MatrixDeviceRevokedError(), { identityReset: true }));
	render(<MatrixDevices />, { wrapper });
	expect(await screen.findByTestId('matrix-device-revoked')).toHaveTextContent('Federation_Matrix_Own_identity_reset');
	expect(verifyMatrixIdentity).not.toHaveBeenCalled();
	expect(mockLogout).not.toHaveBeenCalled();
	await userEvent.click(screen.getByRole('button', { name: 'Federation_Matrix_Sign_out_to_verify' }));
	expect(mockLogout).toHaveBeenCalledTimes(1);
});

it('shows why an unsigned device blocks key sharing', async () => {
	jest.mocked(readMatrixDeviceStatus).mockResolvedValue({ ...list, currentDeviceId: sibling.deviceId });
	const unsigned = { userId: '@legacy:remote', deviceId: 'ONLY', verified: false, unsigned: true } as const;
	jest.mocked(inspectMatrixRoom).mockResolvedValue({ userId, devices: [unsigned], changed: [] });
	render(<MatrixEncryptionDetails room={createFakeRoom({ t: 'd', federated: true })} />, { wrapper });
	expect(await screen.findByText('ONLY')).toBeVisible();
	expect(screen.getByText('Federation_Matrix_Unsigned_device')).toBeVisible();
	expect(screen.queryByText('Verified')).not.toBeInTheDocument();
});
