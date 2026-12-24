import type { IRoom, ISubscription } from '@rocket.chat/core-typings';
import { mockAppRoot } from '@rocket.chat/mock-providers';
import { imperativeModal, ModalProvider } from '@rocket.chat/ui-client';
import { useCurrentModal } from '@rocket.chat/ui-contexts';
import { act, renderHook, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import FakeRoomProvider from '../../../tests/mocks/client/FakeRoomProvider';
import { createFakeLicenseInfo } from '../../../tests/mocks/data';
import { useRoomEncryption } from '../../views/room/Header/icons/useRoomEncryption';
import { useE2EEState } from '../../views/room/hooks/useE2EEState';
import { useE2EERoomAction, useEncryptionDetailsRoomAction } from './useE2EERoomAction';

jest.mock('../../lib/e2ee/matrix/MatrixClient', () => ({
	readMatrixDeviceStatus: async () => ({ userId: '@me:rc1', currentDeviceId: 'HOME', devices: [{ deviceId: 'HOME', status: 'pending' }] }),
	MatrixDeviceRevokedError: class extends Error {},
}));
jest.mock('../../views/room/hooks/useE2EEResetRoomKey', () => ({ useE2EEResetRoomKey: jest.fn() }));
jest.mock('../../views/room/hooks/useE2EEState', () => ({ useE2EEState: jest.fn() }));
jest.mock('../../views/room/hooks/useE2EERoomState', () => ({ useE2EERoomState: () => 'NOT_STARTED' }));
jest.mock('../../views/room/Header/icons/useRoomEncryption', () => ({ useRoomEncryption: jest.fn() }));

const federation = { mrid: '!dm:rc1', origin: 'rc1', version: 1 };
const matrix = jest.fn();
const native = jest.fn();
const CurrentModal = () => <>{useCurrentModal()}</>;

function show(
	overrides: Partial<IRoom> = {},
	{ enabled = true, editor = false, licensed = true } = {},
	subscription?: Partial<ISubscription>,
) {
	const room = { _id: 'room', t: 'd' as const, usersCount: 2, encrypted: false, federated: true, federation, ...overrides };
	const root = mockAppRoot()
		.withJohnDoe()
		.withPermission('access-federation')
		.withSetting('Federation_Service_Enabled', true)
		.withSetting('Federation_Service_Join_Encrypted_Rooms', enabled)
		.withSetting('E2E_Enable', !enabled)
		.withEndpoint(
			'GET',
			'/v1/licenses.info',
			jest.fn().mockResolvedValue({ license: createFakeLicenseInfo({ activeModules: licensed ? ['federation'] : [] }) }),
		)
		.withEndpoint('POST', '/v1/federation.e2ee.enable', matrix)
		.withEndpoint('POST', '/v1/rooms.saveRoomSettings', native)
		.wrap((children) => (
			<ModalProvider>
				<FakeRoomProvider roomOverrides={room} subscriptionOverrides={subscription}>
					{children}
				</FakeRoomProvider>
				<CurrentModal />
			</ModalProvider>
		));
	if (editor) root.withPermission('edit-room').withPermission('toggle-room-e2e-encryption');
	const { result, rerender } = renderHook(useE2EERoomAction, { wrapper: root.build() });
	return {
		get current() {
			return result.current;
		},
		rerender,
	};
}

beforeEach(() => {
	jest.mocked(useRoomEncryption).mockReturnValue('clear');
	jest.mocked(useE2EEState).mockReturnValue('DISABLED');
	matrix.mockReset().mockResolvedValue({ success: true, result: { roomId: federation.mrid, algorithm: 'm.megolm.v1.aes-sha2' } });
	native.mockReset().mockResolvedValue({ success: true });
});

afterEach(() => act(() => imperativeModal.close()));

it.each(['p', 'd'] as const)('confirms one-way Matrix encryption of a clear %s independently of native E2EE', async (t) => {
	const action = show({ t }, { editor: t === 'p' });
	await waitFor(() => expect(action.current?.title).toBe('Enable_E2E_encryption'));
	act(() => action.current?.action?.());
	expect(screen.getByText(t === 'd' ? 'Federation_Matrix_Enable_direct' : 'Federation_Matrix_Enable_private')).toBeVisible();
	await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
	expect(matrix).not.toHaveBeenCalled();
	act(() => action.current?.action?.());
	await userEvent.click(screen.getByRole('button', { name: 'E2E_enable_encryption' }));
	await waitFor(() => expect(screen.queryByRole('button', { name: 'Cancel' })).not.toBeInTheDocument());
	expect(matrix).toHaveBeenCalledTimes(1);
	expect(matrix).toHaveBeenCalledWith({ rid: 'room', roomId: federation.mrid });
	expect(native).not.toHaveBeenCalled();
});

it('does not offer to enable encryption in blocked, archived or unjoined conversations', async () => {
	const unavailable = [
		show({}, {}, { blocked: true }),
		show({}, {}, { blocker: true }),
		show({}, {}, { archived: true }),
		show({}, {}, { status: 'INVITED' }),
		show({ uids: ['john.doe', 'alice', 'guest'] }),
	];
	const eligible = show();
	await waitFor(() => expect(eligible.current?.title).toBe('Enable_E2E_encryption'));
	for (const action of unavailable) expect(action.current).toBeUndefined();
});

it('keeps the dialog open when Matrix refuses and never tries native encryption', async () => {
	matrix.mockRejectedValueOnce(new Error('forbidden'));
	const action = show();
	await waitFor(() => expect(action.current?.title).toBe('Enable_E2E_encryption'));
	act(() => action.current?.action?.());
	await userEvent.click(screen.getByRole('button', { name: 'E2E_enable_encryption' }));
	expect(await screen.findByText('Federation_Matrix_Enable_failed')).toBeVisible();
	expect(screen.getByRole('button', { name: 'Cancel' })).toBeEnabled();
	expect(native).not.toHaveBeenCalled();
});

it('offers neither a native fallback nor a Matrix disable action for ineligible rooms', async () => {
	jest.mocked(useE2EEState).mockReturnValue('READY');
	const unavailable = [
		show({}, { enabled: false }),
		show({}, { licensed: false }),
		show({ t: 'p' }),
		show({ t: 'c' }, { editor: true }),
		show({ usersCount: 3 }),
		show({ federation: undefined }),
		show({ encrypted: true }, { enabled: false }),
	];
	const eligible = show();
	await waitFor(() => expect(eligible.current?.title).toBe('Enable_E2E_encryption'));
	for (const action of unavailable) expect(action.current).toBeUndefined();
});

it.each(['checking', 'unknown', 'matrix'] as const)('never offers an encryption toggle when resolved state is %s', async (state) => {
	const action = show();
	await waitFor(() => expect(action.current?.title).toBe('Enable_E2E_encryption'));
	jest.mocked(useRoomEncryption).mockReturnValue(state);
	action.rerender();
	expect(action.current).toBeUndefined();
});

it('opens details from More only for a confirmed encrypted room, without offering a Matrix toggle', async () => {
	const wrapper = mockAppRoot()
		.withJohnDoe()
		.wrap((children) => <FakeRoomProvider roomOverrides={{ t: 'd', federated: true, federation }}>{children}</FakeRoomProvider>)
		.build();
	const { result, rerender } = renderHook(useEncryptionDetailsRoomAction, { wrapper });
	expect(result.current).toBeUndefined();
	jest.mocked(useRoomEncryption).mockReturnValue('matrix');
	rerender();
	expect(result.current?.title).toBe('E2E_room_details');
	act(() => result.current?.action?.());
	expect(await screen.findByText('E2E_room_devices_description')).toBeVisible();
	expect(matrix).not.toHaveBeenCalled();
	expect(native).not.toHaveBeenCalled();
});

it('retains the native disable action for local encrypted DMs', () => {
	jest.mocked(useRoomEncryption).mockReturnValue('native');
	const action = show({ federated: false, federation: undefined, encrypted: true }, { enabled: false });
	expect(action.current?.title).toBe('Disable_E2E_encryption');
});
