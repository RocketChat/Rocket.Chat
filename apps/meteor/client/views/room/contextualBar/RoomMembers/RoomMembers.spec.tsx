import { mockAppRoot } from '@rocket.chat/mock-providers';
import { composeStories } from '@storybook/react';
import { render, screen } from '@testing-library/react';
import { axe } from 'jest-axe';

import { createFakeRoom } from '../../../../../tests/mocks/data';
import { expectListKeyboard, listWrapper } from '../../../../../tests/mocks/utils/listContract';
import { useUserInfoActions } from '../../hooks/useUserInfoActions';
import * as stories from './RoomMembers.stories';
import RoomMembersWithData from './RoomMembersWithData';

jest.mock('../../hooks/useUserInfoActions', () => ({
	useUserInfoActions: jest.fn(),
}));

jest.mock('../../../../../lib/i18n', () => ({
	t: (key: string) => key,
}));

const testCases = Object.values(composeStories(stories)).map((Story) => [Story.storyName || 'Story', Story]);

test.each(testCases)('%s should have no a11y violations', async (_storyname, Story) => {
	const { container } = render(<Story />);

	// Disable 'nested-interactive' rule because our `Select` component is still not a11y compliant
	const results = await axe(container, { rules: { 'nested-interactive': { enabled: false } } });
	expect(results).toHaveNoViolations();
});

test('follows the keyboard model of a list of rows', async () => {
	jest.mocked(useUserInfoActions).mockReturnValue({
		menuActions: [{ id: 'actions', items: [{ id: 'remove', content: 'Remove' }] }],
	} as unknown as ReturnType<typeof useUserInfoActions>);
	const { Default } = composeStories(stories);
	const [member] = Default.args.members ?? [];
	render(<Default members={[member, { ...member, _id: 'rocket.dog', username: 'rocket.dog', name: 'Rocket.Dog' }]} />, {
		wrapper: listWrapper(),
	});

	await expectListKeyboard(screen.getAllByTestId('virtuoso-item-list')[0]);
});

test('should display an error message when the members request fails', async () => {
	const fakeRoom = createFakeRoom({ t: 'c' });

	render(<RoomMembersWithData rid={fakeRoom._id} />, {
		wrapper: mockAppRoot()
			.withRoom(fakeRoom)
			.withEndpoint(
				'GET',
				'/v1/rooms.membersOrderedByRole',
				jest.fn().mockRejectedValue({ success: false, error: 'error-not-allowed', errorType: 'error-not-allowed' }),
			)
			.build(),
	});

	expect(await screen.findByText('Something_went_wrong')).toBeInTheDocument();
	expect(screen.getByText('error-not-allowed')).toBeInTheDocument();
});
