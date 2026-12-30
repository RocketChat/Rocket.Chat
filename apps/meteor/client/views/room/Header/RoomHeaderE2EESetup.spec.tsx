import type { E2EEState, E2ERoomState } from '@rocket.chat/ddp-client/e2ee';
import { mockAppRoot } from '@rocket.chat/mock-providers';
import { render, screen, waitFor } from '@testing-library/react';

import { fakeE2EERoom, fakeE2EEStore, withE2EE } from '../../../../tests/mocks/client/fakeE2EE';
import { createFakeRoom } from '../../../../tests/mocks/data';
import type { RoomHeaderProps } from './RoomHeader';
import RoomHeaderE2EESetup from './RoomHeaderE2EESetup';

jest.mock('./RoomHeader', () => ({
	__esModule: true,
	default: ({ slots }: RoomHeaderProps) => <div>{slots?.toolbox?.content ?? 'full toolbox'}</div>,
}));
jest.mock('./RoomToolbox/RoomToolboxE2EESetup', () => ({ __esModule: true, default: () => <div>setup toolbox</div> }));

const renderHeader = async (state: E2EEState, roomState?: E2ERoomState) => {
	const e2eeRoom = roomState ? fakeE2EERoom(roomState) : null;
	const getRoom = jest.fn(async () => e2eeRoom);
	const readState = e2eeRoom ? jest.spyOn(e2eeRoom.state, 'get') : getRoom;

	render(<RoomHeaderE2EESetup room={createFakeRoom({ encrypted: true })} />, {
		wrapper: mockAppRoot()
			.wrap(
				withE2EE({
					state: fakeE2EEStore(state),
					getRoom,
				}),
			)
			.build(),
	});

	await waitFor(() => expect(readState).toHaveBeenCalled());
};

it.each([
	['SAVE_PASSWORD', undefined],
	['ENTER_PASSWORD', undefined],
	['READY', 'WAITING_KEYS'],
] as const)('keeps only the actions that work without the key when the session is %s and the room is %s', async (state, roomState) => {
	await renderHeader(state, roomState);

	expect(await screen.findByText('setup toolbox')).toBeInTheDocument();
});

it.each([
	['READY', 'READY'],
	['READY', 'ERROR'],
	['READY', undefined],
	['DISABLED', undefined],
] as const)('has every action when the session is %s and the room is %s', async (state, roomState) => {
	await renderHeader(state, roomState);

	expect(await screen.findByText('full toolbox')).toBeInTheDocument();
});
