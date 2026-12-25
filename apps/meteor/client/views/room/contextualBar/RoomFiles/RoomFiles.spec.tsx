import { mockAppRoot } from '@rocket.chat/mock-providers';
import { composeStories } from '@storybook/react';
import { render, screen } from '@testing-library/react';
import { axe } from 'jest-axe';

import { createFakeRoom } from '../../../../../tests/mocks/data';
import { expectListKeyboard, listWrapper } from '../../../../../tests/mocks/utils/listContract';
import * as stories from './RoomFiles.stories';
import RoomFilesWithData from './RoomFilesWithData';

const fakeRoom = createFakeRoom({ t: 'c' });

jest.mock('../../../../../client/lib/getURL', () => ({
	getURL: jest.fn((url: string) => url),
}));

jest.mock('../../../../lib/e2ee/rocketchat.e2e', () => ({
	e2e: {
		getInstanceByRoomId: jest.fn(),
		decryptFileContent: jest.fn(),
	},
}));

jest.mock('../../contexts/RoomContext', () => ({
	...jest.requireActual('../../contexts/RoomContext'),
	useRoom: () => fakeRoom,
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

it('follows the keyboard model of a list of rows', async () => {
	const { Default } = composeStories(stories);
	const files = (Default.args.filesItems ?? []).map((file) => ({ ...file, path: `/file-upload/${file._id}` }));
	render(<Default filesItems={files} />, { wrapper: listWrapper() });

	await expectListKeyboard(screen.getByTestId('virtuoso-item-list'));
});

it('should display an error message when the request fails', async () => {
	render(<RoomFilesWithData />, {
		wrapper: mockAppRoot()
			.withRoom(fakeRoom)
			.withEndpoint(
				'GET',
				'/v1/channels.files',
				jest.fn().mockRejectedValue({ success: false, error: 'error-not-allowed', errorType: 'error-not-allowed' }),
			)
			.build(),
	});

	expect(await screen.findByText('Something_went_wrong')).toBeInTheDocument();
	expect(screen.getByText('error-not-allowed')).toBeInTheDocument();
});
