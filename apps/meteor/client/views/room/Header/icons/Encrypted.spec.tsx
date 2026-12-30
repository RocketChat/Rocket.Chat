import { inspectMatrixRoom, readMatrixDeviceStatus, resolveMatrixRoom, verifyMatrixIdentity } from '@rocket.chat/e2ee-matrix/MatrixClient';
import { MatrixDeviceRevokedError } from '@rocket.chat/e2ee-matrix/MatrixFailures';
import { notifyPeerChange } from '@rocket.chat/e2ee-matrix/MatrixPeerChanges';
import { wakeMatrix } from '@rocket.chat/e2ee-matrix/MatrixWake';
import { mockAppRoot } from '@rocket.chat/mock-providers';
import { TooltipContext } from '@rocket.chat/ui-contexts';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { createFakeRoom } from '../../../../../tests/mocks/data';
import { withMatrixClient } from '../../../../lib/e2ee/tests/withMatrixClient';
import Encrypted from './Encrypted';

jest.mock('@rocket.chat/e2ee-matrix/MatrixClient', () => ({
	resolveMatrixRoom: jest.fn(),
	verifyMatrixIdentity: jest.fn(),
	inspectMatrixRoom: jest.fn(),
	readMatrixDeviceStatus: jest.fn(),
	MatrixDeviceRevokedError: class extends Error {},
}));
jest.mock('../../hooks/useE2EERoom', () => ({ useE2EERoom: () => undefined }));
jest.mock('../../hooks/useE2EEState', () => ({ useE2EEState: () => 'ENTER_PASSWORD' }));
jest.mock('../../hooks/useE2EERoomState', () => ({ useE2EERoomState: () => 'WAITING_KEYS' }));

const federation = { mrid: '!room:example.org', version: 1, origin: 'example.org' };
const matrix = createFakeRoom({
	t: 'd',
	federated: true,
	encrypted: false,
	uids: ['john.doe', 'alice'],
	usernames: ['john', '@alice:remote'],
	federation: { ...federation, encryption: { algorithm: 'm.megolm.v1.aes-sha2' } },
});
const account = {
	userId: '@me:example.org',
	currentDeviceId: 'HOME',
	recoveryEnabled: false,
	devices: [{ deviceId: 'HOME', status: 'active' as const, fingerprint: 'not-for-display' }],
};
const directory = {
	userId: account.userId,
	changed: [],
	devices: [
		{ userId: account.userId, deviceId: 'HOME', verified: true },
		{ userId: '@alice:remote', deviceId: 'ALICE', verified: false },
	],
};
const show = (room = matrix) =>
	render(<Encrypted room={room} />, {
		wrapper: mockAppRoot()
			.wrap(withMatrixClient)
			.withJohnDoe()
			.withSetting('E2E_Enable', true)
			.withPermission('view-d-room')
			.withPermission('create-d')
			.build(),
	});
const open = async (label = 'E2E_room_matrix_short') => userEvent.click(screen.getByRole('button', { name: label }));

beforeEach(() => {
	jest.clearAllMocks();
	jest.mocked(readMatrixDeviceStatus).mockResolvedValue(account);
	jest.mocked(inspectMatrixRoom).mockResolvedValue(directory);
	jest
		.mocked(verifyMatrixIdentity)
		.mockResolvedValue({ phase: 'idle', devices: [{ deviceId: 'ALICE', fingerprint: 'remote' }], verified: false });
});

it('separates room encryption from trust and loads participating devices only on demand', async () => {
	show();
	expect(inspectMatrixRoom).not.toHaveBeenCalled();
	await open();
	expect(await screen.findByText('People')).toBeVisible();
	expect(screen.queryByText('ALICE')).not.toBeInTheDocument();
	expect(screen.getByText('Not_verified')).toBeVisible();
	const alice = within(screen.getByRole('group', { name: '@alice:remote' }));
	await userEvent.click(alice.getByRole('button', { name: 'E2E_room_show_sessions' }));
	expect(screen.getByText('ALICE')).toBeVisible();
	expect(screen.getByText('E2E_room_recovery_off')).toBeVisible();
	expect(screen.queryByText('not-for-display')).not.toBeInTheDocument();
	await userEvent.click(screen.getByText('Close'));
	expect(screen.queryByText('ALICE')).not.toBeInTheDocument();
});

it('shows the key tooltip on keyboard focus and dismisses it on blur', async () => {
	const showTooltip = jest.fn();
	const tooltip = { open: showTooltip, close: jest.fn() };
	render(
		<TooltipContext.Provider value={tooltip}>
			<Encrypted room={matrix} />
		</TooltipContext.Provider>,
		{ wrapper: mockAppRoot().wrap(withMatrixClient).build() },
	);
	await userEvent.tab();
	expect(showTooltip).toHaveBeenCalledWith('E2E_room_matrix_short', screen.getByRole('button'));
	await userEvent.tab();
	expect(tooltip.close).toHaveBeenCalled();
});

it('keeps stable device IDs and trust visible when labels are missing or duplicated', async () => {
	const devices = [
		...directory.devices,
		{ userId: '@alice:remote', deviceId: 'PHONE1', displayName: 'Mobile', verified: true },
		{ userId: '@alice:remote', deviceId: 'PHONE2', displayName: 'Mobile', verified: false },
	];
	jest.mocked(inspectMatrixRoom).mockResolvedValue({ ...directory, devices });
	show();
	await open();
	const alice = within(await screen.findByRole('group', { name: '@alice:remote' }));
	await userEvent.click(alice.getByRole('button', { name: 'E2E_room_show_sessions' }));
	expect(alice.getAllByText('Mobile')).toHaveLength(2);
	expect(alice.getByText('ALICE')).toBeVisible();
	expect(alice.getByText('PHONE1')).toBeVisible();
	expect(alice.getByText('PHONE2')).toBeVisible();
	expect(alice.getByText('Verified')).toBeVisible();
	expect(screen.queryByText('m.megolm.v1.aes-sha2')).not.toBeInTheDocument();
	await userEvent.click(screen.getByRole('button', { name: 'E2E_room_technical_details' }));
	expect(screen.getByText('m.megolm.v1.aes-sha2')).toBeVisible();
});

it('refreshes device approval and backup state without reopening the room details', async () => {
	jest.mocked(readMatrixDeviceStatus).mockResolvedValueOnce({
		...account,
		devices: [{ ...account.devices[0], status: 'pending' }],
	});
	show();
	await open();
	expect(await screen.findByText('Federation_Matrix_Device_pending')).toBeVisible();
	wakeMatrix();
	expect(await screen.findByText('People')).toBeVisible();
	expect(screen.queryByText('Federation_Matrix_Device_pending')).not.toBeInTheDocument();
	jest.mocked(readMatrixDeviceStatus).mockResolvedValue({ ...account, backupStale: true });
	wakeMatrix();
	expect(await screen.findByText('Federation_Matrix_Backup_stale')).toBeVisible();
	expect(screen.queryByText('E2E_room_recovery_off')).not.toBeInTheDocument();
});

it('groups all sessions by Matrix ID and does not mark a mixed owner verified', async () => {
	jest.mocked(inspectMatrixRoom).mockResolvedValue({
		...directory,
		devices: [...directory.devices, { userId: '@alice:remote', deviceId: 'PHONE', verified: true }],
	});
	show({ ...matrix, t: 'p' });
	await open();
	expect(await screen.findByText('@alice:remote')).toBeVisible();
	expect(screen.getByText('Not_verified')).toBeVisible();
	expect(screen.queryByText('PHONE')).not.toBeInTheDocument();
	const alice = within(screen.getByRole('group', { name: '@alice:remote' }));
	await userEvent.click(alice.getByRole('button', { name: 'E2E_room_show_sessions' }));
	expect(screen.getByText('ALICE')).toBeVisible();
	expect(screen.getByText('PHONE')).toBeVisible();
	expect(screen.queryByText('HOME')).not.toBeInTheDocument();
	await userEvent.click(screen.getByRole('button', { name: 'E2E_room_hide_sessions' }));
	expect(screen.queryByText('PHONE')).not.toBeInTheDocument();
});

it('offers a separate DM invitation for the changed channel member without touching any timeline flow', async () => {
	jest.mocked(inspectMatrixRoom).mockResolvedValue({ ...directory, changed: ['@alice:remote'] });
	show({ ...matrix, t: 'p' });
	await open();
	await userEvent.click(await screen.findByRole('button', { name: 'Federation_Matrix_Verify_again' }));
	expect(await screen.findByRole('button', { name: 'Federation_Matrix_Verify_invite_action' })).toBeVisible();
	expect(verifyMatrixIdentity).not.toHaveBeenCalled();
});

it('does not offer peer verification while the current account identity is changing', async () => {
	jest.mocked(inspectMatrixRoom).mockResolvedValue({ ...directory, changed: [account.userId, '@alice:remote'] });
	show();
	await open();
	expect(await screen.findByText('Federation_Matrix_Own_identity_changed')).toBeVisible();
	expect(screen.queryByRole('button', { name: 'Federation_Matrix_Verify_again' })).not.toBeInTheDocument();
	expect(verifyMatrixIdentity).not.toHaveBeenCalled();
});

it('lets a DM recipient accept the other user’s request in place, without typing a Matrix ID', async () => {
	jest
		.mocked(verifyMatrixIdentity)
		.mockResolvedValueOnce({ phase: 'incoming', flowId: '$request', devices: [], deviceId: 'ALICE', verified: false });
	show();
	await open();
	jest.mocked(resolveMatrixRoom).mockResolvedValueOnce({
		userId: account.userId,
		peers: [account.userId, '@alice:remote'],
		rid: matrix._id,
		roomId: federation.mrid,
		deviceId: 'HOME',
		deviceRevision: 'version',
		audience: 'audience',
		encryption: { algorithm: 'm.megolm.v1.aes-sha2' },
	});
	const verify = await screen.findByRole('button', { name: 'Federation_Matrix_Verify_user' });
	expect(verifyMatrixIdentity).not.toHaveBeenCalled();
	await userEvent.click(verify);
	await userEvent.click(await screen.findByTestId('matrix-verify-accept'));
	expect(verifyMatrixIdentity).toHaveBeenLastCalledWith('@alice:remote', { type: 'accept', flowId: '$request' }, matrix);
	expect(screen.queryByTestId('matrix-verify-peer')).not.toBeInTheDocument();
});

it('shows a verified private channel device, but never describes a stale backup as complete', async () => {
	jest.mocked(readMatrixDeviceStatus).mockResolvedValue({ ...account, recoveryEnabled: true, backupStale: true });
	jest.mocked(inspectMatrixRoom).mockResolvedValue({ ...directory, devices: directory.devices.map((d) => ({ ...d, verified: true })) });
	show({ ...matrix, t: 'p' });
	await open();
	expect((await screen.findAllByText('Verified')).length).toBeGreaterThan(0);
	expect(screen.getByText('Federation_Matrix_Backup_stale')).toBeVisible();
	expect(screen.queryByTestId('matrix-verify')).not.toBeInTheDocument();
	expect(verifyMatrixIdentity).not.toHaveBeenCalled();
});

it('updates an open DM badge and warning when a verified peer changes their signing identity', async () => {
	const inspect = jest.mocked(inspectMatrixRoom);
	inspect.mockResolvedValue({ ...directory, devices: directory.devices.map((device) => ({ ...device, verified: true })) });
	show();
	await open();
	expect(await screen.findByRole('button', { name: 'Federation_Matrix_Verify_view' })).toBeVisible();
	expect(screen.getByText('Verified')).toBeVisible();
	expect(screen.getByText('Federation_Matrix_Current_device')).toBeVisible();
	inspect.mockResolvedValue({ ...directory, changed: ['@alice:remote'] });
	wakeMatrix();
	await waitFor(() => expect(screen.queryByRole('button', { name: 'Federation_Matrix_Verify_view' })).not.toBeInTheDocument());
	expect(await screen.findByText('E2E_room_identity_changed')).toBeVisible();
	expect(screen.getByText('Federation_Matrix_Identity_changed')).toBeVisible();
	expect(screen.queryByText('Verified')).not.toBeInTheDocument();
});

it('rechecks this login’s directory after verification here or in a different tab, without assuming trust', async () => {
	const device = JSON.stringify([account.userId, account.currentDeviceId]);
	const inspect = jest.mocked(inspectMatrixRoom);
	show();
	await open();
	expect(await screen.findByText('Not_verified')).toBeVisible();
	inspect.mockResolvedValue({ ...directory, devices: directory.devices.map((session) => ({ ...session, verified: true })) });
	act(() => window.dispatchEvent(new StorageEvent('storage', { key: `rc-matrix:${device}:trust:@alice:remote` })));
	expect(await screen.findByText('Verified')).toBeVisible();
	inspect.mockResolvedValue({ ...directory, changed: ['@alice:remote'] });
	act(() => notifyPeerChange(`rc-matrix:${device}:changed:@alice:remote`));
	expect(await screen.findByText('E2E_room_identity_changed')).toBeVisible();
	expect(screen.queryByText('Verified')).not.toBeInTheDocument();
});

it('marks a changed identity separately from an unverified device', async () => {
	jest.mocked(inspectMatrixRoom).mockResolvedValue({ ...directory, changed: ['@alice:remote'] });
	show();
	await open();
	expect(await screen.findByText('Federation_Matrix_Identity_changed')).toBeVisible();
	expect(screen.getByText('E2E_room_identity_changed')).toBeVisible();
});

it('keeps recovery visible but does not request the directory before this login is approved', async () => {
	jest.mocked(readMatrixDeviceStatus).mockResolvedValue({
		...account,
		devices: [{ ...account.devices[0], status: 'pending' }],
		recoveryEnabled: true,
	});
	show();
	await open();
	expect(await screen.findByText('Federation_Matrix_Device_pending')).toBeVisible();
	expect(screen.getByText('E2E_room_recovery_locked')).toBeVisible();
	expect(inspectMatrixRoom).not.toHaveBeenCalled();
});

it('distinguishes a revoked device from a temporary directory failure', async () => {
	jest.mocked(readMatrixDeviceStatus).mockRejectedValue(new MatrixDeviceRevokedError());
	show();
	await open();
	expect(await screen.findByText('Federation_Matrix_Device_revoked')).toBeVisible();
	expect(inspectMatrixRoom).not.toHaveBeenCalled();
});

it('keeps recovery visible during a directory failure and allows a retry', async () => {
	jest.mocked(inspectMatrixRoom).mockRejectedValueOnce(new Error('offline'));
	show();
	await open();
	expect(await screen.findByText('E2E_room_devices_unavailable')).toBeVisible();
	expect(screen.getByText('E2E_room_recovery_off')).toBeVisible();
	await userEvent.click(screen.getByRole('button', { name: 'Retry' }));
	expect(await screen.findByText('@alice:remote')).toBeVisible();
});

it('does not use Matrix account state for native encryption or ordinary rooms', async () => {
	const { rerender } = show(createFakeRoom({ t: 'p', encrypted: true, federated: false }));
	expect(screen.getByTitle('Encrypted')).toHaveAccessibleName('Encrypted');
	await open('Encrypted');
	expect(await screen.findByText('E2E_native_devices_unavailable')).toBeVisible();
	await userEvent.click(screen.getByText('Close'));
	rerender(<Encrypted room={createFakeRoom({ t: 'c', encrypted: false })} />);
	expect(screen.queryByRole('button')).not.toBeInTheDocument();
	expect(readMatrixDeviceStatus).not.toHaveBeenCalled();
});

it('checks unmarked federated rooms instead of treating federation as encryption', async () => {
	jest.mocked(resolveMatrixRoom).mockResolvedValue(undefined);
	show({ ...matrix, federation });
	await waitFor(() => expect(resolveMatrixRoom).toHaveBeenCalled());
	await waitFor(() => expect(screen.queryByRole('button')).not.toBeInTheDocument());
	expect(screen.queryByText('E2E_room_clear')).not.toBeInTheDocument();
});

it('does not present a group conversation without encryption as an unavailable one-to-one Matrix DM', async () => {
	jest.mocked(resolveMatrixRoom).mockResolvedValue(undefined);
	await act(async () => {
		show({ ...matrix, federation, usersCount: 3, uids: ['john.doe', 'alice', 'sam'] });
	});
	expect(resolveMatrixRoom).toHaveBeenCalled();
	expect(screen.queryByRole('button')).not.toBeInTheDocument();
});

it('does not show a room this browser saw encrypted as an ordinary one', () => {
	localStorage.setItem('rc-matrix:encrypted-room:known', '1');
	show({ ...matrix, _id: 'known', federated: false, federation: undefined } as unknown as typeof matrix);
	expect(screen.getByRole('button', { name: 'E2E_room_unknown' })).toBeVisible();
	localStorage.clear();
});

it('uses a compact Matrix key without a permanent text badge', () => {
	show({ ...matrix, t: 'p' });
	const key = screen.getByRole('button', { name: 'E2E_room_matrix_short' });
	expect(key).toHaveAttribute('title', 'E2E_room_matrix_short');
	expect(key).not.toHaveTextContent('E2E_room_matrix_short');
});

it('does not show clear or encrypted when the server cannot confirm an unmarked private room', async () => {
	jest.mocked(resolveMatrixRoom).mockRejectedValue(new Error('offline'));
	show({ ...matrix, federation });
	expect(await screen.findByRole('button', { name: 'E2E_room_unknown' })).toBeVisible();
	expect(screen.queryByRole('button', { name: 'E2E_room_clear' })).not.toBeInTheDocument();
});

it.each([{ encrypted: true }, { federation: { ...federation, encryption: { algorithm: 'unsupported' } } }])(
	'does not claim encryption for ambiguous state: %p',
	(override) => {
		show({ ...matrix, ...override });
		expect(screen.getByRole('button', { name: 'E2E_room_unknown' })).toBeVisible();
	},
);
