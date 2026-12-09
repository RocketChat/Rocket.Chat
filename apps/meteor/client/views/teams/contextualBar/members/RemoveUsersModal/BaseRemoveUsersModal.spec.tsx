import type { IRoom, Serialized } from '@rocket.chat/core-typings';
import { mockAppRoot } from '@rocket.chat/mock-providers';
import { render, screen } from '@testing-library/react';

import BaseRemoveUsersModal from './BaseRemoveUsersModal';
import { createFakeRoom } from '../../../../../../tests/mocks/data';

const room = JSON.parse(JSON.stringify(createFakeRoom({ t: 'c', name: 'team-channel' }))) as Serialized<IRoom>;

const renderModal = (permissionScope: IRoom['_id']) =>
	render(
		<BaseRemoveUsersModal
			teamRoomId='team-room'
			rooms={[room]}
			username='john'
			onClose={jest.fn()}
			onCancel={jest.fn()}
			onConfirm={jest.fn()}
		/>,
		{ wrapper: mockAppRoot().withPermissionScoped('view-all-team-channels', permissionScope).build() },
	);

it('lists the team rooms to a user who can view all team channels in the team room', () => {
	renderModal('team-room');

	expect(screen.getByRole('checkbox', { name: 'team-channel' })).toBeInTheDocument();
});

it('goes straight to the confirmation when the user can view all team channels only in another room', () => {
	renderModal('another-room');

	expect(screen.queryByRole('checkbox', { name: 'team-channel' })).not.toBeInTheDocument();
	expect(screen.getByText('Teams_removing__username__from_team')).toBeInTheDocument();
});
