import { mockAppRoot } from '@rocket.chat/mock-providers';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import RemoteRoomRow from './RemoteRoomRow';
import type { RemoteRoom } from '../types';

const renderRow = (room: RemoteRoom, { joining = false } = {}) => {
	const onJoin = jest.fn();
	const onOpen = jest.fn();
	render(
		<table>
			<tbody>
				<RemoteRoomRow room={room} mediaQuery joining={joining} onJoin={onJoin} onOpen={onOpen} />
			</tbody>
		</table>,
		{ wrapper: mockAppRoot().build() },
	);
	return { onJoin, onOpen };
};

const room: RemoteRoom = {
	jid: 'ops@conference.remote.tld',
	name: 'Operations',
	description: 'Daily ops',
	occupants: 7,
	membersOnly: true,
	moderated: true,
};

describe('RemoteRoomRow (fmn-spiral-6 remote-rooms R4, R5, R10)', () => {
	it('R4: shows the name, address, description, occupants and admission badges of the room', () => {
		renderRow(room);

		expect(screen.getByText('Operations')).toBeInTheDocument();
		expect(screen.getByText('ops@conference.remote.tld')).toBeInTheDocument();
		expect(screen.getByText('Daily ops')).toBeInTheDocument();
		expect(screen.getByText('7')).toBeInTheDocument();
		expect(screen.getByText('Members_only')).toBeInTheDocument();
		expect(screen.getByText('Moderated')).toBeInTheDocument();
		expect(screen.queryByText('Password_protected')).not.toBeInTheDocument();
	});

	it('R4: joins a room the user is not in by its address', async () => {
		const { onJoin } = renderRow(room);

		await userEvent.click(screen.getByRole('button', { name: 'Join_room_name' }));

		expect(onJoin).toHaveBeenCalledWith(room);
	});

	it('R5: opens the local room of a room the user is already in, instead of joining it', async () => {
		const { onOpen, onJoin } = renderRow({ ...room, joined: { rid: 'mirror', name: 'ops-remote' } });

		await userEvent.click(screen.getByRole('button', { name: 'Open_room_name' }));

		expect(onOpen).toHaveBeenCalledWith({ rid: 'mirror', name: 'ops-remote' });
		expect(screen.queryByRole('button', { name: 'Join_room_name' })).not.toBeInTheDocument();
		expect(onJoin).not.toHaveBeenCalled();
	});

	it('R5, R10: marks a password-protected room and still offers to join it', async () => {
		const locked = { ...room, passwordProtected: true };
		const { onJoin } = renderRow(locked);

		expect(screen.getByText('Password_protected')).toBeInTheDocument();
		await userEvent.click(screen.getByRole('button', { name: 'Join_room_name' }));

		expect(onJoin).toHaveBeenCalledWith(locked);
	});

	it('R4: names a room without a name by its address', () => {
		renderRow({ jid: 'quiet@conference.remote.tld' });

		expect(screen.getByText('quiet@conference.remote.tld')).toBeInTheDocument();
	});
});
