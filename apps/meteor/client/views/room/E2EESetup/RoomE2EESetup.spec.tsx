import type { E2EEState, E2ERoomState } from '@rocket.chat/ddp-client/e2ee';
import { mockAppRoot } from '@rocket.chat/mock-providers';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { fakeE2EERoom, fakeE2EEStore, withE2EE } from '../../../../tests/mocks/client/fakeE2EE';
import FakeRoomProvider from '../../../../tests/mocks/client/FakeRoomProvider';
import RoomE2EESetup from './RoomE2EESetup';

jest.mock('../body/RoomBody', () => ({ __esModule: true, default: () => <div>room body</div> }));

const enterPassword = jest.fn();
const savePassword = jest.fn();

const renderSetup = async (state: E2EEState, roomState?: E2ERoomState) => {
	const e2eeRoom = roomState ? fakeE2EERoom(roomState) : null;
	const getRoom = jest.fn(async () => e2eeRoom);
	const readState = e2eeRoom ? jest.spyOn(e2eeRoom.state, 'get') : getRoom;

	render(
		<FakeRoomProvider roomOverrides={{ _id: 'rid', name: 'secrets', t: 'p', encrypted: true }}>
			<RoomE2EESetup />
		</FakeRoomProvider>,
		{
			wrapper: mockAppRoot()
				.withTranslations('en', 'core', {
					Save_E2EE_password: 'Save E2EE password',
					Enter_your_E2E_password: 'Enter E2EE password',
					Check_back_later: 'Check back later',
				})
				.wrap(
					withE2EE({
						state: fakeE2EEStore(state),
						getRoom,
						enterPassword,
						savePassword,
					}),
				)
				.build(),
		},
	);

	await waitFor(() => expect(readState).toHaveBeenCalled());
};

beforeEach(() => jest.clearAllMocks());

it.each(['WAITING_KEYS', undefined] as const)('asks to save the password when the room is %s', async (roomState) => {
	await renderSetup('SAVE_PASSWORD', roomState);

	await userEvent.click(await screen.findByRole('button', { name: 'Save E2EE password' }));
	expect(savePassword).toHaveBeenCalledTimes(1);
	expect(enterPassword).not.toHaveBeenCalled();
	expect(screen.queryByText('room body')).not.toBeInTheDocument();
});

it('asks for the password that opens the keys', async () => {
	await renderSetup('ENTER_PASSWORD');

	await userEvent.click(await screen.findByRole('button', { name: 'Enter E2EE password' }));
	expect(enterPassword).toHaveBeenCalledTimes(1);
	expect(savePassword).not.toHaveBeenCalled();
	expect(screen.queryByText('room body')).not.toBeInTheDocument();
});

it('asks to come back later while the key of the room has not arrived', async () => {
	await renderSetup('READY', 'WAITING_KEYS');

	expect(await screen.findByText('Check back later')).toBeInTheDocument();
	expect(screen.queryByText('room body')).not.toBeInTheDocument();
});

it.each([
	['READY', 'READY'],
	['READY', 'ERROR'],
	['READY', 'CREATING_KEYS'],
	['READY', undefined],
	['LOADING_KEYS', undefined],
	['ERROR', undefined],
	['DISABLED', undefined],
] as const)('shows the room when the session is %s and the room is %s', async (state, roomState) => {
	await renderSetup(state, roomState);

	expect(await screen.findByText('room body')).toBeInTheDocument();
});
