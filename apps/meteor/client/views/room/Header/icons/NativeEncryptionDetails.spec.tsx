import type { IRoom } from '@rocket.chat/core-typings';
import type { E2ERoomState } from '@rocket.chat/ddp-client/e2ee';
import { Emitter } from '@rocket.chat/emitter';
import { mockAppRoot } from '@rocket.chat/mock-providers';
import { act, render, screen } from '@testing-library/react';

import { useE2EEState } from '../../hooks/useE2EEState';
import NativeEncryptionDetails from './NativeEncryptionDetails';

jest.mock('../../hooks/useE2EEState', () => ({ useE2EEState: jest.fn() }));
jest.mock('../../hooks/useE2EERoom', () => ({ useE2EERoom: () => mockSession }));

const room: IRoom = {
	_id: 'private-room',
	t: 'p',
	u: { _id: 'owner', username: 'owner' },
	_updatedAt: new Date(0),
	msgs: 1,
	usersCount: 4,
	encrypted: true,
	e2eKeyId: 'current-key-id',
};

const changes = new Emitter<{ change: void }>();
const mockSession = {
	state: {
		get: jest.fn<E2ERoomState, []>(),
		subscribe: (listener: () => void) => changes.on('change', listener),
	},
	getKeyId: jest.fn<string | undefined, []>(),
	hasKey: jest.fn<boolean, []>(),
};

const renderDetails = ({ enabled = true, mixed = false } = {}) =>
	render(<NativeEncryptionDetails room={room} />, {
		wrapper: mockAppRoot().withSetting('E2E_Enable', enabled).withSetting('E2E_Allow_Unencrypted_Messages', mixed).build(),
	});

beforeEach(() => {
	jest.mocked(useE2EEState).mockReturnValue('READY');
	mockSession.state.get.mockReturnValue('READY');
	mockSession.hasKey.mockReturnValue(true);
	mockSession.getKeyId.mockReturnValue(room.e2eKeyId);
});

it('distinguishes a usable room key from device verification and password recovery', () => {
	renderDetails();

	expect(screen.getByText('E2E_room_key_ready')).toBeInTheDocument();
	expect(screen.getByText('E2E_native_verification_unavailable')).toBeInTheDocument();
	expect(screen.getByText('E2E_native_devices_unavailable')).toBeInTheDocument();
	expect(screen.getByText('E2E_recovery_password_unknown')).toBeInTheDocument();
	expect(screen.queryByText('E2E_room_mixed_warning')).not.toBeInTheDocument();
	expect(screen.queryByText('current-key-id')).not.toBeInTheDocument();
});

it('keeps the save-password reminder and plaintext warning even when the key is ready', () => {
	jest.mocked(useE2EEState).mockReturnValue('SAVE_PASSWORD');
	renderDetails({ mixed: true });

	expect(screen.getByText('E2E_room_key_ready')).toBeInTheDocument();
	expect(screen.getByText('E2E_recovery_save_password')).toBeInTheDocument();
	expect(screen.getByText('E2E_room_mixed_warning')).toBeInTheDocument();
});

it('does not trust a cached room key when the account still needs a password', () => {
	jest.mocked(useE2EEState).mockReturnValue('ENTER_PASSWORD');
	renderDetails();

	expect(screen.getByText('E2E_room_key_password_required')).toBeInTheDocument();
	expect(screen.getByText('E2E_recovery_enter_password')).toBeInTheDocument();
	expect(screen.queryByText('E2E_room_key_ready')).not.toBeInTheDocument();
});

it('updates from waiting to ready when the room receives its key', () => {
	mockSession.state.get.mockReturnValue('WAITING_KEYS');
	renderDetails();
	expect(screen.getByText('E2E_room_key_waiting')).toBeInTheDocument();

	mockSession.state.get.mockReturnValue('READY');
	act(() => changes.emit('change'));
	expect(screen.getByText('E2E_room_key_ready')).toBeInTheDocument();
	expect(screen.queryByText('E2E_room_key_waiting')).not.toBeInTheDocument();
});

it('does not report readiness after a failed key import', () => {
	mockSession.hasKey.mockReturnValue(false);
	renderDetails();
	expect(screen.getByText('E2E_room_key_unavailable')).toBeInTheDocument();
});

it('does not report readiness with a previous room key', () => {
	mockSession.getKeyId.mockReturnValue('previous-key-id');
	renderDetails();
	expect(screen.getByText('E2E_room_key_waiting')).toBeInTheDocument();
});

it('does not report readiness when the workspace has disabled encryption', () => {
	renderDetails({ enabled: false });
	expect(screen.getByText('E2E_room_key_unavailable')).toBeInTheDocument();
});

it.each(['DISABLED', 'ERROR'] as const)('does not report readiness when the client state is %s', (state) => {
	jest.mocked(useE2EEState).mockReturnValue(state);
	renderDetails();
	expect(screen.getByText('E2E_room_key_unavailable')).toBeInTheDocument();
});
