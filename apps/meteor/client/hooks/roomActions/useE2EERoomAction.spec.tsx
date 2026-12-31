import type { IRoom } from '@rocket.chat/core-typings';
import type { E2EEState, E2ERoomState } from '@rocket.chat/ddp-client/e2ee';
import { mockAppRoot } from '@rocket.chat/mock-providers';
import { imperativeModal } from '@rocket.chat/ui-client';
import { renderHook, waitFor } from '@testing-library/react';

import { fakeE2EERoom, fakeE2EEStore, withE2EE } from '../../../tests/mocks/client/fakeE2EE';
import FakeRoomProvider from '../../../tests/mocks/client/FakeRoomProvider';
import { useE2EERoomAction } from './useE2EERoomAction';

const openModal = jest.spyOn(imperativeModal, 'open').mockReturnValue({ close: () => undefined, cancel: () => undefined });

const setupAction = (state: E2EEState, roomState: E2ERoomState | undefined, room: Partial<IRoom>) => {
	const getRoom = jest.fn(async () => (roomState ? fakeE2EERoom(roomState) : null));
	const { result } = renderHook(() => useE2EERoomAction(), {
		wrapper: mockAppRoot()
			.withSetting('E2E_Enable', true)
			.wrap(withE2EE({ state: fakeE2EEStore(state), getRoom }))
			.wrap((children) => <FakeRoomProvider roomOverrides={{ _id: 'rid', t: 'd', ...room }}>{children}</FakeRoomProvider>)
			.build(),
	});
	return result;
};

beforeEach(() => openModal.mockClear());

const lastCanResetRoomKey = (action: ReturnType<typeof useE2EERoomAction>) => {
	action?.action?.();
	return (openModal.mock.lastCall?.[0].props as { canResetRoomKey?: boolean } | undefined)?.canResetRoomKey;
};

it.each(['NOT_STARTED', 'DISABLED', 'ERROR', 'WAITING_KEYS'] as const)('offers a new key for a room that is %s', async (roomState) => {
	const result = setupAction('READY', roomState, { encrypted: true });

	await waitFor(() => expect(lastCanResetRoomKey(result.current)).toBe(true));
});

it.each([
	['READY', 'READY'],
	['READY', 'ESTABLISHING'],
	['READY', 'CREATING_KEYS'],
	['READY', 'KEYS_RECEIVED'],
	['READY', undefined],
	['ENTER_PASSWORD', 'WAITING_KEYS'],
	['ERROR', 'WAITING_KEYS'],
] as const)('offers no new key when the session is %s and the room is %s', async (state, roomState) => {
	const result = setupAction(state, roomState, { encrypted: true });
	await new Promise((resolve) => setTimeout(resolve, 50));

	expect(lastCanResetRoomKey(result.current)).toBe(false);
});

it.each(['READY', 'SAVE_PASSWORD'] as const)('can encrypt the room when the session is %s', (state) => {
	expect(setupAction(state, undefined, { encrypted: false }).current?.title).toBe('Enable_E2E_encryption');
});

it('cannot encrypt the room while the keys of the user are missing', () => {
	expect(setupAction('ENTER_PASSWORD', undefined, { encrypted: false }).current).toBeUndefined();
});

it.each([
	['Matrix', { federated: true }],
	['XMPP', { xmppFederation: { version: 1, role: 'host-muc', muc: 'room@muc.local.test' } }],
] as const)('can turn encryption off but not on in a room federated over %s', (_name, federation) => {
	expect(setupAction('READY', undefined, { ...federation, encrypted: false } as Partial<IRoom>).current?.disabled).toBe(true);
	expect(setupAction('READY', undefined, { ...federation, encrypted: true } as Partial<IRoom>).current?.disabled).toBeFalsy();
});
