import type { IRoom, Serialized } from '@rocket.chat/core-typings';
import { mockAppRoot } from '@rocket.chat/mock-providers';
import { render, screen } from '@testing-library/react';

import { createFakeRoom } from '../../../../../../tests/mocks/data';
import LeaveTeamWithData from './LeaveTeamWithData';

it('shows the next team’s channel selection after opening a team with no channels', async () => {
	const room = JSON.parse(JSON.stringify(createFakeRoom({ t: 'c', name: 'second-team-channel' }))) as Serialized<IRoom>;
	const wrapper = mockAppRoot()
		.withJohnDoe()
		.withEndpoint('GET', '/v1/teams.listRoomsOfUser', (params) => {
			const rooms = 'teamId' in params && params.teamId === 'second-team' ? [room] : [];
			return { rooms, count: rooms.length, total: rooms.length, offset: 0 };
		})
		.build();
	const props = { onCancel: jest.fn(), onConfirm: jest.fn() };

	const { unmount } = render(<LeaveTeamWithData {...props} teamId='first-team' />, { wrapper });
	expect(await screen.findByRole('button', { name: 'Leave' })).toBeInTheDocument();
	unmount();

	render(<LeaveTeamWithData {...props} teamId='second-team' />, { wrapper });
	expect(await screen.findByRole('checkbox', { name: 'second-team-channel' })).toBeInTheDocument();
});
