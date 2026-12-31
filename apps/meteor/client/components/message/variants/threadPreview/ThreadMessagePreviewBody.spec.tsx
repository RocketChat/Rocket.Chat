import { mockAppRoot } from '@rocket.chat/mock-providers';
import { composeStories } from '@storybook/react';
import { render, screen } from '@testing-library/react';
import { axe } from 'jest-axe';

import * as stories from './ThreadMessagePreviewBody.stories';

const { Default } = composeStories(stories);

const testCases = Object.values(composeStories(stories)).map((Story) => [Story.storyName || 'Story', Story]);

jest.mock('../../../../lib/utils/fireGlobalEvent', () => ({
	fireGlobalEvent: jest.fn(),
}));

jest.mock('../../../../views/room/hooks/useGoToRoom', () => ({
	useGoToRoom: jest.fn(),
}));

test.each(testCases)('ThreadMessagePreviewBody should have no a11y violations', async (_storyname, Story) => {
	const { container } = render(<Story />, { wrapper: mockAppRoot().build() });

	const results = await axe(container);

	expect(results).toHaveNoViolations();
});

it('should not show an empty thread preview', async () => {
	render(
		<Default
			message={{
				_id: 'message-id',
				ts: new Date(),
				msg: 'http://localhost:3000/group/ds?msg=ZoX9pDowqNb4BiWxf',
				md: [
					{
						type: 'PARAGRAPH',
						value: [
							{
								type: 'PLAIN_TEXT',
								value: 'message attachment text quote',
							},
						],
					},
				],
				attachments: [
					{
						text: 'message attachment text quote',
						md: [
							{
								type: 'PARAGRAPH',
								value: [
									{
										type: 'PLAIN_TEXT',
										value: 'message attachment text quote',
									},
								],
							},
						],
						message_link: 'http://localhost:3000/group/ds?msg=ZoX9pDowqNb4BiWxf',
						author_name: 'b',
						author_icon: '/avatar/b',
						attachments: [],
						ts: new Date('2025-07-24T18:05:45.339Z'),
					},
				],
				u: {
					_id: 'user-id',
					username: 'username',
				},
				rid: 'room-id',
				_updatedAt: new Date(),
			}}
		/>,
		{ wrapper: mockAppRoot().build() },
	);
	const text = screen.getByText('http://localhost:3000/group/ds?msg=ZoX9pDowqNb4BiWxf');

	expect(text).toBeInTheDocument();
});

it('should show the discussion name for a channel mention', async () => {
	render(
		<Default
			message={{
				_id: 'message-id',
				ts: new Date(),
				msg: '#discussion-id',
				md: [
					{
						type: 'PARAGRAPH',
						value: [{ type: 'MENTION_CHANNEL', value: { type: 'PLAIN_TEXT', value: 'discussion-id' } }],
					},
				],
				channels: [{ _id: 'discussion-rid', name: 'discussion-id', fname: 'Discussion title' }],
				u: {
					_id: 'user-id',
					username: 'username',
				},
				rid: 'room-id',
				_updatedAt: new Date(),
			}}
		/>,
		{ wrapper: mockAppRoot().build() },
	);

	expect(screen.getByText('#Discussion title')).toBeInTheDocument();
	expect(screen.queryByText('#discussion-id')).not.toBeInTheDocument();
});
