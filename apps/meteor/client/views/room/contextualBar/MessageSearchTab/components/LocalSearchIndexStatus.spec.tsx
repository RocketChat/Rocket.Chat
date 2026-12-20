import { mockAppRoot } from '@rocket.chat/mock-providers';
import { composeStories } from '@storybook/react';
import { render, screen } from '@testing-library/react';

import * as stories from './LocalSearchIndexStatus.stories';

const { Pending, Incomplete } = composeStories(stories);

const appRoot = mockAppRoot()
	.withTranslations('en', 'core', {
		E2E_Local_Search_Room_Indexed_Since: 'Results include messages since {{date}}. Indexing older messages.',
		E2E_Local_Search_Room_Incomplete_Since: 'Results include messages since {{date}}. Older messages of this room are not indexed.',
	})
	.build();

describe('LocalSearchIndexStatus', () => {
	it('says that older messages are being indexed while the room is indexed', () => {
		render(<Pending />, { wrapper: appRoot });

		expect(screen.getByRole('status')).toHaveTextContent('Indexing older messages.');
	});

	it('keeps the incomplete room warning when indexing ended with skipped rooms', () => {
		render(<Incomplete />, { wrapper: appRoot });

		expect(screen.getByRole('status')).toHaveTextContent('Older messages of this room are not indexed.');
	});
});
