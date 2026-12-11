import { mockAppRoot } from '@rocket.chat/mock-providers';
import { render, screen } from '@testing-library/react';

import RoomTitle from './RoomTitle';
import { createFakeRoom } from '../../../../tests/mocks/data';

const hint = 'Anyone who can access the parent room can still open this discussion';

const appRoot = mockAppRoot().withTranslations('en', 'core', { Discussion_private_hint: hint }).build();

describe('RoomTitle', () => {
	it('should explain parent-room access on the name of a private discussion', () => {
		render(<RoomTitle room={createFakeRoom({ t: 'p', prid: 'parent-room-id', name: 'private-discussion' })} />, { wrapper: appRoot });

		expect(screen.getByRole('button', { name: 'private-discussion' })).toHaveAccessibleDescription(hint);
	});

	it.each([
		{ scenario: 'a public discussion', room: { t: 'c', prid: 'parent-room-id' } },
		{ scenario: 'a private room that is not a discussion', room: { t: 'p' } },
	] as const)('should not add a description to the name of $scenario', ({ room }) => {
		render(<RoomTitle room={createFakeRoom({ ...room, name: 'some-room' })} />, { wrapper: appRoot });

		expect(screen.getByRole('button', { name: 'some-room' })).not.toHaveAccessibleDescription();
	});
});
