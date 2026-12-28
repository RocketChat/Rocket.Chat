import { mockAppRoot } from '@rocket.chat/mock-providers';
import { composeStories } from '@storybook/react';
import { render, screen } from '@testing-library/react';

import * as stories from './LocalSearchIndexStatus.stories';

const { Pending, Incomplete, IncompleteNotStarted, WaitingForLostKey } = composeStories(stories);

const appRoot = mockAppRoot()
	.withTranslations('en', 'core', {
		E2E_Local_Search_Room_Indexed_Since: 'Results include messages since {{date}}. Indexing older messages.',
		E2E_Local_Search_Room_Incomplete: 'Older messages of this room are not indexed.',
		E2E_Local_Search_Room_Incomplete_Since: 'Results include messages since {{date}}. Older messages of this room are not indexed.',
	})
	.build();

describe('LocalSearchIndexStatus', () => {
	it('says that older messages are being indexed while the room is indexed', () => {
		render(<Pending />, { wrapper: appRoot });

		expect(screen.getByRole('status')).toHaveTextContent('Indexing older messages.');
	});

	it('says that older messages are not indexed when the indexer skipped the room', () => {
		render(<Incomplete />, { wrapper: appRoot });

		expect(screen.getByRole('status')).toHaveTextContent('Older messages of this room are not indexed.');
	});

	it('does not promise more indexing when the room was skipped before its first page', () => {
		render(<IncompleteNotStarted />, { wrapper: appRoot });

		expect(screen.getByRole('status')).toHaveTextContent(/^Older messages of this room are not indexed\.$/);
	});

	it('shows no notice when the history was read and only messages with a lost key are missing', () => {
		render(<WaitingForLostKey />, { wrapper: appRoot });

		expect(screen.queryByRole('status')).not.toBeInTheDocument();
	});
});
